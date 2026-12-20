import {
	createEmptyInputFrame,
	type InputFrame,
	type TouchInputOverride
} from '#lib/platform/input/types.js';

export interface InputControllerHandle {
	poll: (frameDt: number) => InputFrame;
	setTouchOverride: (touch: TouchInputOverride | null) => void;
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
 * Polls Keyboard, Gamepad API, and optional Touch UI inputs into a unified InputFrame.
 * Smooths digital steering taps and emits edge-triggered reset/pause/camera/mute flags.
 */
export function createInputController(targetWindow: Window = window): InputControllerHandle {
	const heldKeys = new Set<string>();
	let resetQueued = false;
	let pauseQueued = false;
	let cameraQueued = false;
	let muteQueued = false;
	let shiftUpQueued = false;
	let shiftDownQueued = false;
	let keyboardSteer = 0;
	let prevGamepadReset = false;
	let prevGamepadPause = false;
	let prevGamepadCamera = false;
	let prevGamepadShiftUp = false;
	let prevGamepadShiftDown = false;
	let touchOverride: TouchInputOverride | null = null;

	const output = createEmptyInputFrame();

	const onKeyDown = (event: KeyboardEvent): void => {
		if (
			event.code === 'ArrowUp' ||
			event.code === 'ArrowDown' ||
			event.code === 'ArrowLeft' ||
			event.code === 'ArrowRight' ||
			event.code === 'Space' ||
			event.code === 'Backspace'
		) {
			const tag = (event.target as HTMLElement | null)?.tagName;
			if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
				event.preventDefault();
			}
		}

		if (!event.repeat) {
			if (event.code === 'KeyR') resetQueued = true;
			if (event.code === 'KeyP') pauseQueued = true;
			if (event.code === 'KeyC') cameraQueued = true;
			if (event.code === 'KeyM') muteQueued = true;
			if (event.code === 'KeyE') shiftUpQueued = true;
			if (event.code === 'KeyQ') shiftDownQueued = true;
		}
		heldKeys.add(event.code);
	};

	const onKeyUp = (event: KeyboardEvent): void => {
		heldKeys.delete(event.code);
	};

	const onBlur = (): void => {
		heldKeys.clear();
		keyboardSteer = 0;
		resetQueued = false;
		pauseQueued = false;
		cameraQueued = false;
		muteQueued = false;
		shiftUpQueued = false;
		shiftDownQueued = false;
		prevGamepadReset = false;
		prevGamepadPause = false;
		prevGamepadCamera = false;
		prevGamepadShiftUp = false;
		prevGamepadShiftDown = false;
		touchOverride = null;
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
		shiftUpPressed: boolean;
		shiftDownPressed: boolean;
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
			const lbBtn = pad.buttons[4]?.pressed ?? false;
			const rbBtn = pad.buttons[5]?.pressed ?? false;
			const startBtn = pad.buttons[9]?.pressed ?? false;

			const resetPressed = yBtn && !prevGamepadReset;
			const pausePressed = startBtn && !prevGamepadPause;
			const cameraPressed = xBtn && !prevGamepadCamera;
			const shiftUpPressed = rbBtn && !prevGamepadShiftUp;
			const shiftDownPressed = lbBtn && !prevGamepadShiftDown;
			prevGamepadReset = yBtn;
			prevGamepadPause = startBtn;
			prevGamepadCamera = xBtn;
			prevGamepadShiftUp = rbBtn;
			prevGamepadShiftDown = lbBtn;

			return {
				throttle: Math.max(rt, aBtn ? 1 : 0),
				brake: lt,
				steer,
				handbrake: bBtn,
				resetPressed,
				pausePressed,
				cameraPressed,
				shiftUpPressed,
				shiftDownPressed
			};
		}
		prevGamepadReset = false;
		prevGamepadPause = false;
		prevGamepadCamera = false;
		prevGamepadShiftUp = false;
		prevGamepadShiftDown = false;
		return null;
	};

	const setTouchOverride = (nextTouch: TouchInputOverride | null): void => {
		touchOverride = nextTouch;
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
		const touch = touchOverride;

		output.throttle = clamp(
			Math.max(keyThrottle, gamepad?.throttle ?? 0, touch?.throttle ?? 0),
			0,
			1
		);
		output.brake = clamp(Math.max(keyBrake, gamepad?.brake ?? 0, touch?.brake ?? 0), 0, 1);

		let combinedSteer = keyboardSteer;
		if (gamepad && Math.abs(gamepad.steer) > Math.abs(combinedSteer)) {
			combinedSteer = gamepad.steer;
		}
		if (touch && Math.abs(touch.steer) > Math.abs(combinedSteer)) {
			combinedSteer = touch.steer;
		}
		output.steer = clamp(combinedSteer, -1, 1);
		output.handbrake =
			heldKeys.has('Space') || (gamepad?.handbrake ?? false) || (touch?.handbrake ?? false);
		output.rewindHeld = heldKeys.has('Backspace');

		output.resetPressed = resetQueued || (gamepad?.resetPressed ?? false);
		output.pausePressed = pauseQueued || (gamepad?.pausePressed ?? false);
		output.cameraPressed = cameraQueued || (gamepad?.cameraPressed ?? false);
		output.mutePressed = muteQueued;
		output.shiftUpPressed = shiftUpQueued || (gamepad?.shiftUpPressed ?? false);
		output.shiftDownPressed = shiftDownQueued || (gamepad?.shiftDownPressed ?? false);

		resetQueued = false;
		pauseQueued = false;
		cameraQueued = false;
		muteQueued = false;
		shiftUpQueued = false;
		shiftDownQueued = false;
		return output;
	};

	const dispose = (): void => {
		targetWindow.removeEventListener('keydown', onKeyDown);
		targetWindow.removeEventListener('keyup', onKeyUp);
		targetWindow.removeEventListener('blur', onBlur);
		heldKeys.clear();
		touchOverride = null;
	};

	return { poll, setTouchOverride, dispose };
}
