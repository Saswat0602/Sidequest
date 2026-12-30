import {
	NEBULA_PLAYER_MAX_Y,
	NEBULA_PLAYER_MIN_Y,
	type NebulaInputFrame,
	type ShipClassId
} from '#lib/games/nebula-dash/game/types.js';
import {
	attachPlaySurfaceGuards,
	trySetPointerCapture
} from '#lib/platform/input/surface-guards.js';

export const TOUCH_DRAG_OFFSET_Y = 64;

export interface NebulaInputOptions {
	readonly surface: HTMLElement;
	readonly screenToWorld: (clientX: number, clientY: number) => { x: number; y: number } | null;
	readonly isGameplayActive: () => boolean;
	readonly onEscapePause?: () => void;
}

const KEY_TO_BAY: Readonly<Record<string, 0 | 1 | 2>> = {
	Digit1: 0,
	Digit2: 1,
	Digit3: 2
};

interface MutableNebulaInputFrame {
	moveX: number;
	moveY: number;
	pointerActive: boolean;
	pointerTargetX: number;
	pointerTargetY: number;
	firing: boolean;
	autoFireTogglePressed: boolean;
	dashPressed: boolean;
	empPressed: boolean;
	bombPressed: boolean;
	ultimatePressed: boolean;
	swapShip: ShipClassId | null;
	swapBayIndex: number | null;
	cycleShipDelta: number;
}

export class NebulaInputController {
	private readonly surface: HTMLElement;
	private readonly screenToWorld: NebulaInputOptions['screenToWorld'];
	private readonly isGameplayActive: () => boolean;
	private readonly onEscapePause?: () => void;
	private readonly keys = new Set<string>();
	private readonly detachSurfaceGuards: () => void;

	private pointerId: number | null = null;
	private mouseFollow = false;
	private hoverActive = false;
	private pointerTargetX = 380;
	private pointerTargetY = 760;

	private queuedDash = false;
	private queuedEmp = false;
	private queuedBomb = false;
	private queuedUltimate = false;
	private queuedAutoFireToggle = false;
	private queuedSwapShip: ShipClassId | null = null;
	private queuedSwapBayIndex: number | null = null;
	private queuedCycleDelta = 0;

	private prevPadDash = false;
	private prevPadEmp = false;
	private prevPadCycle = false;
	private prevPadBomb = false;
	private prevPadUlt = false;

	private readonly frame: MutableNebulaInputFrame = {
		moveX: 0,
		moveY: 0,
		pointerActive: false,
		pointerTargetX: 380,
		pointerTargetY: 760,
		firing: false,
		autoFireTogglePressed: false,
		dashPressed: false,
		empPressed: false,
		bombPressed: false,
		ultimatePressed: false,
		swapShip: null,
		swapBayIndex: null,
		cycleShipDelta: 0
	};

	private readonly handleKeyDown = (e: KeyboardEvent): void => {
		const code = e.code;
		if (
			code === 'ArrowUp' ||
			code === 'ArrowDown' ||
			code === 'ArrowLeft' ||
			code === 'ArrowRight' ||
			code === 'Space'
		) {
			if (this.isGameplayActive()) e.preventDefault();
		}
		if (e.repeat) return;
		if (code === 'Escape') {
			if (!document.querySelector('[role="dialog"]')) {
				this.onEscapePause?.();
			}
			return;
		}
		this.keys.add(code);
		if (!this.isGameplayActive()) return;

		if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
			this.queuedDash = true;
		} else if (code === 'KeyE') {
			this.queuedEmp = true;
		} else if (code === 'KeyB') {
			this.queuedBomb = true;
		} else if (code === 'KeyX') {
			this.queuedUltimate = true;
		} else if (code === 'KeyT') {
			this.queuedAutoFireToggle = true;
		} else if (code === 'KeyQ') {
			this.queuedCycleDelta = 1;
		} else if (code in KEY_TO_BAY) {
			this.queuedSwapBayIndex = KEY_TO_BAY[code];
		}
	};

	private readonly handleKeyUp = (e: KeyboardEvent): void => {
		this.keys.delete(e.code);
	};

	private readonly handlePointerDown = (e: PointerEvent): void => {
		if (!this.isGameplayActive()) return;
		if (e.button === 2) {
			this.queuedEmp = true;
			return;
		}
		if (e.button !== 0 && e.pointerType !== 'touch') return;
		if (this.pointerId !== null) return;
		this.pointerId = e.pointerId;
		trySetPointerCapture(this.surface, e.pointerId);
		const world = this.screenToWorld(e.clientX, e.clientY);
		if (world) {
			this.pointerTargetX = world.x;
			this.pointerTargetY =
				e.pointerType === 'touch'
					? Math.max(
							NEBULA_PLAYER_MIN_Y,
							Math.min(NEBULA_PLAYER_MAX_Y, world.y - TOUCH_DRAG_OFFSET_Y)
						)
					: world.y;
		}
	};

	private readonly handlePointerMove = (e: PointerEvent): void => {
		if (e.pointerId === this.pointerId) {
			const world = this.screenToWorld(e.clientX, e.clientY);
			if (world) {
				this.pointerTargetX = world.x;
				this.pointerTargetY =
					e.pointerType === 'touch'
						? Math.max(
								NEBULA_PLAYER_MIN_Y,
								Math.min(NEBULA_PLAYER_MAX_Y, world.y - TOUCH_DRAG_OFFSET_Y)
							)
						: world.y;
			}
			return;
		}
		if (this.mouseFollow && this.isGameplayActive() && e.pointerType === 'mouse') {
			const world = this.screenToWorld(e.clientX, e.clientY);
			if (world) {
				this.hoverActive = true;
				this.pointerTargetX = world.x;
				this.pointerTargetY = world.y;
			}
		}
	};

	private readonly handlePointerLeave = (): void => {
		this.hoverActive = false;
	};

	private readonly handlePointerUp = (e: PointerEvent): void => {
		if (e.pointerId === this.pointerId) {
			this.pointerId = null;
		}
	};

	private readonly handleWheel = (e: WheelEvent): void => {
		if (!this.isGameplayActive() || Math.abs(e.deltaY) < 4) return;
		this.queuedCycleDelta = e.deltaY > 0 ? 1 : -1;
	};

	constructor(options: NebulaInputOptions) {
		this.surface = options.surface;
		this.screenToWorld = options.screenToWorld;
		this.isGameplayActive = options.isGameplayActive;
		this.onEscapePause = options.onEscapePause;
		this.detachSurfaceGuards = attachPlaySurfaceGuards(this.surface);

		window.addEventListener('keydown', this.handleKeyDown);
		window.addEventListener('keyup', this.handleKeyUp);
		this.surface.addEventListener('pointerdown', this.handlePointerDown);
		this.surface.addEventListener('pointermove', this.handlePointerMove);
		this.surface.addEventListener('pointerleave', this.handlePointerLeave);
		window.addEventListener('pointerup', this.handlePointerUp);
		window.addEventListener('pointercancel', this.handlePointerUp);
		this.surface.addEventListener('lostpointercapture', this.handlePointerUp);
		this.surface.addEventListener('wheel', this.handleWheel, { passive: true });
	}

	triggerDash(): void {
		this.queuedDash = true;
	}

	triggerEmp(): void {
		this.queuedEmp = true;
	}

	triggerBomb(): void {
		this.queuedBomb = true;
	}

	triggerUltimate(): void {
		this.queuedUltimate = true;
	}

	requestBaySwap(bayIndex: number): void {
		if (bayIndex >= 0 && bayIndex <= 2) {
			this.queuedSwapBayIndex = bayIndex;
		}
	}

	requestShipSwap(shipId: ShipClassId): void {
		this.queuedSwapShip = shipId;
	}

	requestCycleShip(delta = 1): void {
		this.queuedCycleDelta = delta;
	}

	requestAutoFireToggle(): void {
		this.queuedAutoFireToggle = true;
	}

	setMouseFollow(enabled: boolean): void {
		this.mouseFollow = enabled;
		if (!enabled) this.hoverActive = false;
	}

	resetPressedKeys(): void {
		this.keys.clear();
		this.pointerId = null;
		this.hoverActive = false;
		this.queuedDash = false;
		this.queuedEmp = false;
		this.queuedBomb = false;
		this.queuedUltimate = false;
		this.queuedAutoFireToggle = false;
		this.queuedSwapShip = null;
		this.queuedSwapBayIndex = null;
		this.queuedCycleDelta = 0;
	}

	pollFrame(): NebulaInputFrame {
		let mx = 0;
		let my = 0;
		if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
		if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
		if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
		if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;

		let padFire = false;
		const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
		for (let i = 0; i < pads.length; i += 1) {
			const pad = pads[i];
			if (!pad || !pad.connected) continue;
			const ax = Math.abs(pad.axes[0] ?? 0) > 0.18 ? pad.axes[0] : 0;
			const ay = Math.abs(pad.axes[1] ?? 0) > 0.18 ? pad.axes[1] : 0;
			if (ax !== 0 || ay !== 0) {
				mx += ax;
				my += ay;
			}
			padFire = Boolean(pad.buttons[0]?.pressed || pad.buttons[7]?.pressed);
			const pDash = Boolean(pad.buttons[1]?.pressed || pad.buttons[4]?.pressed);
			const pEmp = Boolean(pad.buttons[3]?.pressed || pad.buttons[5]?.pressed);
			const pCycle = Boolean(pad.buttons[2]?.pressed);
			const pBomb = Boolean(pad.buttons[6]?.pressed);
			const pUlt = Boolean(pad.buttons[8]?.pressed || pad.buttons[9]?.pressed);
			if (pDash && !this.prevPadDash) this.queuedDash = true;
			if (pEmp && !this.prevPadEmp) this.queuedEmp = true;
			if (pCycle && !this.prevPadCycle) this.queuedCycleDelta = 1;
			if (pBomb && !this.prevPadBomb) this.queuedBomb = true;
			if (pUlt && !this.prevPadUlt) this.queuedUltimate = true;
			this.prevPadDash = pDash;
			this.prevPadEmp = pEmp;
			this.prevPadCycle = pCycle;
			this.prevPadBomb = pBomb;
			this.prevPadUlt = pUlt;
			break;
		}

		const mag = Math.hypot(mx, my);
		if (mag > 1) {
			mx /= mag;
			my /= mag;
		}

		const f = this.frame;
		f.moveX = mx;
		f.moveY = my;
		f.pointerActive = this.pointerId !== null || (this.mouseFollow && this.hoverActive);
		f.pointerTargetX = this.pointerTargetX;
		f.pointerTargetY = this.pointerTargetY;
		f.firing =
			this.pointerId !== null || this.keys.has('KeyJ') || this.keys.has('Enter') || padFire;
		f.autoFireTogglePressed = this.queuedAutoFireToggle;
		f.dashPressed = this.queuedDash;
		f.empPressed = this.queuedEmp;
		f.bombPressed = this.queuedBomb;
		f.ultimatePressed = this.queuedUltimate;
		f.swapShip = this.queuedSwapShip;
		f.swapBayIndex = this.queuedSwapBayIndex;
		f.cycleShipDelta = this.queuedCycleDelta;

		this.queuedAutoFireToggle = false;
		this.queuedDash = false;
		this.queuedEmp = false;
		this.queuedBomb = false;
		this.queuedUltimate = false;
		this.queuedSwapShip = null;
		this.queuedSwapBayIndex = null;
		this.queuedCycleDelta = 0;
		return f;
	}

	destroy(): void {
		this.resetPressedKeys();
		this.detachSurfaceGuards();
		window.removeEventListener('keydown', this.handleKeyDown);
		window.removeEventListener('keyup', this.handleKeyUp);
		this.surface.removeEventListener('pointerdown', this.handlePointerDown);
		this.surface.removeEventListener('pointermove', this.handlePointerMove);
		this.surface.removeEventListener('pointerleave', this.handlePointerLeave);
		window.removeEventListener('pointerup', this.handlePointerUp);
		window.removeEventListener('pointercancel', this.handlePointerUp);
		this.surface.removeEventListener('lostpointercapture', this.handlePointerUp);
		this.surface.removeEventListener('wheel', this.handleWheel);
	}
}
