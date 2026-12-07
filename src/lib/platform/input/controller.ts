import { createEmptyInputFrame, type InputFrame } from '#lib/platform/input/types.js';

export interface InputControllerHandle {
	poll: (frameDt: number) => InputFrame;
	dispose: () => void;
}

const GAMEPAD_DEADZONE = 0.12;

function applyDeadzone(value: number, deadzone: number): number {
	const abs = Math.abs(value);
	if (abs <= deadzone) return 0;
	const normalized = (abs - deadzone) / (1 - deadzone);
	return value < 0 ? -normalized : normalized;
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

/**
 * Polls Keyboard and Gamepad API inputs into a unified InputFrame.
 * Smooths digital steering taps and emits edge-triggered reset/pause/camera flags.
 */
export function createInputController(targetWindow: Window = window): InputControllerHandle {
	const heldKeys = new Set<string>();
	let resetQueued = false;
	let pauseQueued = false;
	let cameraQueued = false;
	let muteQueued = false;
	let keyboardSteer = 0;
	let prevGamepadReset = false;
	let prevGamepadPause = false;
	let prevGamepadCamera = false;

	const output = createEmptyInputFrame();

	const onKeyDown = (event: KeyboardEvent): void => {
		if (
			event.code === 'ArrowUp' ||
			event.code === 'ArrowDown' ||
			event.code === 'ArrowLeft' ||
			event.code === 'ArrowRight' ||
			event.code === 'Space'
		) {
			event.preventDefault();
		}

		if (!event.repeat) {
			if (event.code === 'KeyR') resetQueued = true;
			if (event.code === 'Escape' || event.code === 'KeyP') pauseQueued = true;
			if (event.code === 'KeyC') cameraQueued = true;
			if (event.code === 'KeyM') muteQueued = true;
		}
		heldKeys.add(event.code);
	};

	const onKeyUp = (event: KeyboardEvent): void => {
		heldKeys.delete(event.code);
	};

	const onBlur = (): void => {
		heldKeys.clear();
		keyboardSteer = 0;
	};

	targetWindow.addEventListener('keydown', onKeyDown);
	targetWindow.addEventListener('keyup', onKeyUp);
	targetWindow.addEventListener('blur', onBlur);

	const pollGamepad = (): {
		throttle: number;
		brake: number;
		steer: number;
		handbrake: boolean;
		resetPressed: boolean;
		pausePressed: boolean;
		cameraPressed: boolean;
	} | null => {
		const nav = targetWindow.navigator;
		if (!nav || typeof nav.getGamepads !== 'function') return null;
		const pads = nav.getGamepads();
		for (const pad of pads) {
			if (!pad || !pad.connected) continue;
			const rawSteer = pad.axes[0] ?? 0;
			const steer = applyDeadzone(rawSteer, GAMEPAD_DEADZONE);
			const rt = pad.buttons[7]?.value ?? 0;
			const lt = pad.buttons[6]?.value ?? 0;
			const aBtn = pad.buttons[0]?.pressed ?? false;
			const bBtn = pad.buttons[1]?.pressed ?? false;
			const yBtn = pad.buttons[3]?.pressed ?? false;
			const xBtn = pad.buttons[2]?.pressed ?? false;
			const startBtn = pad.buttons[9]?.pressed ?? false;

			const resetPressed = yBtn && !prevGamepadReset;
			const pausePressed = startBtn && !prevGamepadPause;
			const cameraPressed = xBtn && !prevGamepadCamera;
			prevGamepadReset = yBtn;
			prevGamepadPause = startBtn;
			prevGamepadCamera = xBtn;

			return {
				throttle: Math.max(rt, aBtn ? 1 : 0),
				brake: lt,
				steer,
				handbrake: bBtn,
				resetPressed,
				pausePressed,
				cameraPressed
			};
		}
		prevGamepadReset = false;
		prevGamepadPause = false;
		prevGamepadCamera = false;
		return null;
	};

	const poll = (frameDt: number): InputFrame => {
		const dt = clamp(frameDt, 0, 0.1);
		const keyThrottle = heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0;
		const keyBrake = heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0;
		const leftHeld = heldKeys.has('KeyA') || heldKeys.has('ArrowLeft');
		const rightHeld = heldKeys.has('KeyD') || heldKeys.has('ArrowRight');
		const rawSteerTarget = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);

		const rampRate = rawSteerTarget === 0 ? 11.5 : 8.5;
		const delta = rawSteerTarget - keyboardSteer;
		const maxChange = rampRate * dt;
		if (Math.abs(delta) <= maxChange) {
			keyboardSteer = rawSteerTarget;
		} else {
			keyboardSteer += Math.sign(delta) * maxChange;
		}

		const gamepad = pollGamepad();
		output.throttle = clamp(Math.max(keyThrottle, gamepad?.throttle ?? 0), 0, 1);
		output.brake = clamp(Math.max(keyBrake, gamepad?.brake ?? 0), 0, 1);
		output.steer =
			gamepad && Math.abs(gamepad.steer) > Math.abs(keyboardSteer)
				? gamepad.steer
				: clamp(keyboardSteer, -1, 1);
		output.handbrake = heldKeys.has('Space') || (gamepad?.handbrake ?? false);

		output.resetPressed = resetQueued || (gamepad?.resetPressed ?? false);
		output.pausePressed = pauseQueued || (gamepad?.pausePressed ?? false);
		output.cameraPressed = cameraQueued || (gamepad?.cameraPressed ?? false);
		output.mutePressed = muteQueued;

		resetQueued = false;
		pauseQueued = false;
		cameraQueued = false;
		muteQueued = false;
		return output;
	};

	const dispose = (): void => {
		targetWindow.removeEventListener('keydown', onKeyDown);
		targetWindow.removeEventListener('keyup', onKeyUp);
		targetWindow.removeEventListener('blur', onBlur);
		heldKeys.clear();
	};

	return { poll, dispose };
}
