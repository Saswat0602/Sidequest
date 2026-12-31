import type { TorqueInputState, TorquePhase } from '#lib/games/torque-trials/game/types.js';

export interface TorqueInputCallbacks {
	readonly getPhase: () => TorquePhase;
	readonly onFirstGesture: () => void;
	readonly onTouchDetected: () => void;
	readonly onPauseToggle: () => void;
	readonly onRestart: () => void;
	readonly onBlurOrHide: () => void;
}

/**
 * Multi-input controller adhering to Side Quest Rule 08:
 * - Pause strictly on `P` / shell pause (leaves `Escape` free for browser fullscreen exit).
 * - Non-passive `wheel` & `contextmenu` suppression strictly on `stageEl`.
 * - Auto-touch detection strictly from real `pointerType === 'touch'` events.
 */
export class TorqueInputController {
	public readonly state: TorqueInputState = { gas: false, brake: false };
	private keyGas = false;
	private keyBrake = false;
	private touchGas = false;
	private touchBrake = false;
	private bound = false;
	private stageEl: HTMLElement | null = null;
	private readonly cb: TorqueInputCallbacks;

	constructor(cb: TorqueInputCallbacks) {
		this.cb = cb;
	}

	public attach(stageEl: HTMLElement): void {
		if (this.bound) return;
		this.bound = true;
		this.stageEl = stageEl;
		window.addEventListener('keydown', this.onKeyDown, { passive: false });
		window.addEventListener('keyup', this.onKeyUp);
		window.addEventListener('blur', this.onBlur);
		document.addEventListener('visibilitychange', this.onVisibilityChange);
		stageEl.addEventListener('pointerdown', this.onPointerDown, { passive: true });
		stageEl.addEventListener('wheel', this.onWheel, { passive: false });
		stageEl.addEventListener('contextmenu', this.onContextMenu);
	}

	public setTouchPedal(pedal: 'gas' | 'brake', pressed: boolean): void {
		if (pedal === 'gas') this.touchGas = pressed;
		else this.touchBrake = pressed;
	}

	public clear(): void {
		this.keyGas = false;
		this.keyBrake = false;
		this.touchGas = false;
		this.touchBrake = false;
		this.state.gas = false;
		this.state.brake = false;
	}

	public poll(): void {
		let gpGas = false;
		let gpBrake = false;
		if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
			const pads = navigator.getGamepads();
			for (let i = 0; i < pads.length; i += 1) {
				const p = pads[i];
				if (!p) continue;
				if ((p.buttons[7]?.value ?? 0) > 0.25 || (p.axes[0] ?? 0) > 0.4) gpGas = true;
				if ((p.buttons[6]?.value ?? 0) > 0.25 || (p.axes[0] ?? 0) < -0.4) gpBrake = true;
			}
		}
		this.state.gas = this.keyGas || this.touchGas || gpGas;
		this.state.brake = this.keyBrake || this.touchBrake || gpBrake;
	}

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		const phase = this.cb.getPhase();
		if (e.code === 'ArrowRight' || e.code === 'KeyD') {
			if (phase === 'playing') {
				e.preventDefault();
				this.cb.onFirstGesture();
				this.keyGas = true;
			}
			return;
		}
		if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
			if (phase === 'playing') {
				e.preventDefault();
				this.cb.onFirstGesture();
				this.keyBrake = true;
			}
			return;
		}
		if (e.code === 'Space' && phase === 'playing') {
			e.preventDefault();
			return;
		}
		if (e.repeat) return;
		if (e.code === 'KeyP' && (phase === 'playing' || phase === 'paused')) {
			e.preventDefault();
			this.cb.onPauseToggle();
			return;
		}
		if (e.code === 'KeyR' && phase !== 'menu') {
			e.preventDefault();
			this.cb.onRestart();
		}
	};

	private readonly onKeyUp = (e: KeyboardEvent): void => {
		if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyGas = false;
		if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyBrake = false;
	};

	private readonly onPointerDown = (e: PointerEvent): void => {
		this.cb.onFirstGesture();
		if (e.pointerType === 'touch') this.cb.onTouchDetected();
	};

	private readonly onWheel = (e: WheelEvent): void => {
		if (this.cb.getPhase() === 'playing') e.preventDefault();
	};

	private readonly onContextMenu = (e: MouseEvent): void => {
		if (this.cb.getPhase() === 'playing') e.preventDefault();
	};

	private readonly onBlur = (): void => {
		this.clear();
		this.cb.onBlurOrHide();
	};

	private readonly onVisibilityChange = (): void => {
		if (document.hidden) {
			this.clear();
			this.cb.onBlurOrHide();
		}
	};

	public detach(): void {
		if (!this.bound) return;
		this.bound = false;
		window.removeEventListener('keydown', this.onKeyDown);
		window.removeEventListener('keyup', this.onKeyUp);
		window.removeEventListener('blur', this.onBlur);
		document.removeEventListener('visibilitychange', this.onVisibilityChange);
		if (this.stageEl) {
			this.stageEl.removeEventListener('pointerdown', this.onPointerDown);
			this.stageEl.removeEventListener('wheel', this.onWheel);
			this.stageEl.removeEventListener('contextmenu', this.onContextMenu);
			this.stageEl = null;
		}
		this.clear();
	}
}
