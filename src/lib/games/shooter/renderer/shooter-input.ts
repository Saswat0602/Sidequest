import { observeGameTheme } from '#lib/platform/engine/runtime-resources.js';
import type { ShooterInputFrame, WeaponId } from '#lib/games/shooter/game/types.js';
import { attachPlaySurfaceGuards } from '#lib/platform/input/surface-guards.js';

export interface ShooterTouchInputState {
	moveX: number;
	moveY: number;
	aimAngleX: number;
	aimAngleY: number;
	aimActive: boolean;
	firing: boolean;
	firePressed: boolean;
	dodgePressed: boolean;
	reloadPressed: boolean;
	grenadePressed: boolean;
	cycleWeaponDelta: -1 | 0 | 1;
}

export interface ShooterInputCallbacks {
	readonly choosePerk: (slot: number) => boolean;
	readonly weaponForSlot: (slotIndex: number) => WeaponId | null;
	readonly isPlaying: () => boolean;
	readonly onAutoPause: () => void;
	readonly onThemeToggle: () => void;
	readonly onToggleFireMode: () => void;
}

const DEADZONE = 0.16;

function deadzone(v: number): number {
	const a = Math.abs(v);
	if (a <= DEADZONE) return 0;
	return ((a - DEADZONE) / (1 - DEADZONE)) * (v < 0 ? -1 : 1);
}

function slotIndexFromCode(code: string): number {
	if (code === 'Digit1') return 0;
	if (code === 'Digit2') return 1;
	if (code === 'Digit3') return 2;
	if (code === 'Digit4') return 3;
	return -1;
}

export class ShooterInputController {
	private readonly heldKeys = new Set<string>();
	private readonly worldAimScratch = { x: 600, y: 400 };
	private mouseClientX = 0;
	private mouseClientY = 0;
	private hasMousePos = false;
	private mouseFiring = false;
	private firePressedQueued = false;
	private reloadQueued = false;
	private dodgeQueued = false;
	private grenadeQueued = false;
	private switchWeaponQueued: WeaponId | null = null;
	private cycleDeltaQueued: -1 | 0 | 1 = 0;
	private prevPadDodge = false;
	private prevPadReload = false;
	private prevPadGrenade = false;
	private prevPadSwap = false;
	private prevPadFire = false;

	private touchProvider: (() => ShooterTouchInputState) | null = null;

	setTouchProvider(provider: (() => ShooterTouchInputState) | null): void {
		this.touchProvider = provider;
	}

	queueSwitchWeapon(id: WeaponId): void {
		this.switchWeaponQueued = id;
	}

	queueCycleWeapon(delta: -1 | 1): void {
		this.cycleDeltaQueued = delta;
	}

	queueReload(): void {
		this.reloadQueued = true;
	}

	queueGrenade(): void {
		this.grenadeQueued = true;
	}

	resetAll(): void {
		this.heldKeys.clear();
		this.mouseFiring = false;
		this.firePressedQueued = false;
		this.reloadQueued = false;
		this.dodgeQueued = false;
		this.grenadeQueued = false;
		this.switchWeaponQueued = null;
		this.cycleDeltaQueued = 0;
		this.prevPadDodge = false;
		this.prevPadReload = false;
		this.prevPadGrenade = false;
		this.prevPadSwap = false;
		this.prevPadFire = false;
	}

	attach(surface: HTMLElement, cb: ShooterInputCallbacks): () => void {
		const detachGuards = attachPlaySurfaceGuards(surface);

		const onKeyDown = (e: KeyboardEvent): void => {
			if (
				cb.isPlaying() &&
				(e.code === 'Space' ||
					e.code === 'ArrowUp' ||
					e.code === 'ArrowDown' ||
					e.code === 'ArrowLeft' ||
					e.code === 'ArrowRight')
			) {
				e.preventDefault();
			}
			if (!e.repeat && cb.isPlaying()) {
				const slotIdx = slotIndexFromCode(e.code);
				if (slotIdx >= 0 && cb.choosePerk(slotIdx)) {
					e.preventDefault();
					return;
				}
				if (slotIdx >= 0) {
					const mapped = cb.weaponForSlot(slotIdx);
					if (mapped) this.switchWeaponQueued = mapped;
				} else if (e.code === 'KeyQ') this.cycleDeltaQueued = 1;
				else if (e.code === 'KeyE') this.reloadQueued = true;
				else if (e.code === 'KeyG') this.grenadeQueued = true;
				else if (e.code === 'KeyT') cb.onToggleFireMode();
				else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
					this.dodgeQueued = true;
				}
			}
			this.heldKeys.add(e.code);
		};

		const onKeyUp = (e: KeyboardEvent): void => {
			this.heldKeys.delete(e.code);
		};

		const onPointerMove = (e: PointerEvent): void => {
			if (e.pointerType === 'touch') return;
			this.mouseClientX = e.clientX;
			this.mouseClientY = e.clientY;
			this.hasMousePos = true;
		};

		const onPointerDown = (e: PointerEvent): void => {
			if (e.pointerType === 'touch' || !cb.isPlaying()) return;
			this.mouseClientX = e.clientX;
			this.mouseClientY = e.clientY;
			this.hasMousePos = true;
			if (e.button === 0) {
				this.mouseFiring = true;
				this.firePressedQueued = true;
			} else if (e.button === 2) {
				this.grenadeQueued = true;
			}
		};

		const onPointerUp = (e: PointerEvent): void => {
			if (e.pointerType === 'touch') return;
			if (e.button === 0) this.mouseFiring = false;
		};

		const onWheel = (e: WheelEvent): void => {
			if (!cb.isPlaying() || Math.abs(e.deltaY) < 4) return;
			this.cycleDeltaQueued = e.deltaY > 0 ? 1 : -1;
		};

		const onVisibility = (): void => {
			if (document.hidden && cb.isPlaying()) {
				this.resetAll();
				cb.onAutoPause();
			}
		};

		const onBlur = (): void => {
			this.resetAll();
			if (cb.isPlaying()) cb.onAutoPause();
		};

		const stopThemeObserver = observeGameTheme(() => cb.onThemeToggle());

		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		surface.addEventListener('pointermove', onPointerMove);
		surface.addEventListener('pointerdown', onPointerDown);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
		surface.addEventListener('wheel', onWheel, { passive: true });
		window.addEventListener('blur', onBlur);
		document.addEventListener('visibilitychange', onVisibility);

		return () => {
			detachGuards();
			stopThemeObserver?.();
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			surface.removeEventListener('pointermove', onPointerMove);
			surface.removeEventListener('pointerdown', onPointerDown);
			window.removeEventListener('pointerup', onPointerUp);
			window.removeEventListener('pointercancel', onPointerUp);
			surface.removeEventListener('wheel', onWheel);
			window.removeEventListener('blur', onBlur);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	}

	poll(
		playerX: number,
		playerY: number,
		screenToWorld: (clientX: number, clientY: number, out: { x: number; y: number }) => void,
		out: ShooterInputFrame
	): void {
		let moveX = 0;
		let moveY = 0;
		if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
		if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;
		if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
		if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;

		let aimX = playerX + 120;
		let aimY = playerY;
		if (this.hasMousePos) {
			screenToWorld(this.mouseClientX, this.mouseClientY, this.worldAimScratch);
			aimX = this.worldAimScratch.x;
			aimY = this.worldAimScratch.y;
		}

		let firing = this.mouseFiring;
		let firePressed = this.firePressedQueued;
		let reloadPressed = this.reloadQueued;
		let dodgePressed = this.dodgeQueued;
		let grenadePressed = this.grenadeQueued;
		let cycleDelta = this.cycleDeltaQueued;
		const switchWeapon = this.switchWeaponQueued;

		this.firePressedQueued = false;
		this.reloadQueued = false;
		this.dodgeQueued = false;
		this.grenadeQueued = false;
		this.cycleDeltaQueued = 0;
		this.switchWeaponQueued = null;

		const pad = this.readActiveGamepad();
		if (pad) {
			const lx = deadzone(pad.axes[0] ?? 0);
			const ly = deadzone(pad.axes[1] ?? 0);
			if (Math.hypot(lx, ly) > 0.05) {
				moveX = lx;
				moveY = ly;
			}
			const rx = deadzone(pad.axes[2] ?? 0);
			const ry = deadzone(pad.axes[3] ?? 0);
			if (Math.hypot(rx, ry) > 0.15) {
				aimX = playerX + rx * 200;
				aimY = playerY + ry * 200;
			}
			const rtPressed = (pad.buttons[7]?.value ?? 0) > 0.35;
			if (rtPressed) firing = true;
			if (rtPressed && !this.prevPadFire) firePressed = true;
			this.prevPadFire = rtPressed;

			const dodgeBtn = Boolean(pad.buttons[6]?.pressed || pad.buttons[0]?.pressed);
			if (dodgeBtn && !this.prevPadDodge) dodgePressed = true;
			this.prevPadDodge = dodgeBtn;

			const reloadBtn = Boolean(pad.buttons[2]?.pressed);
			if (reloadBtn && !this.prevPadReload) reloadPressed = true;
			this.prevPadReload = reloadBtn;

			const grenadeBtn = Boolean(pad.buttons[4]?.pressed);
			if (grenadeBtn && !this.prevPadGrenade) grenadePressed = true;
			this.prevPadGrenade = grenadeBtn;

			const swapBtn = Boolean(pad.buttons[5]?.pressed);
			if (swapBtn && !this.prevPadSwap) cycleDelta = 1;
			this.prevPadSwap = swapBtn;
		}

		if (this.touchProvider) {
			const touch = this.touchProvider();
			if (Math.hypot(touch.moveX, touch.moveY) > 0.05) {
				moveX = touch.moveX;
				moveY = touch.moveY;
			}
			if (touch.aimActive) {
				aimX = playerX + touch.aimAngleX * 190;
				aimY = playerY + touch.aimAngleY * 190;
			}
			if (touch.firing) firing = true;
			if (touch.firePressed) firePressed = true;
			if (touch.dodgePressed) dodgePressed = true;
			if (touch.reloadPressed) reloadPressed = true;
			if (touch.grenadePressed) grenadePressed = true;
			if (touch.cycleWeaponDelta !== 0) cycleDelta = touch.cycleWeaponDelta;
		}

		out.moveX = moveX;
		out.moveY = moveY;
		out.aimX = aimX;
		out.aimY = aimY;
		out.firing = firing;
		out.firePressed = firePressed;
		out.reloadPressed = reloadPressed;
		out.dodgePressed = dodgePressed;
		out.grenadePressed = grenadePressed;
		out.switchWeapon = switchWeapon;
		out.cycleWeaponDelta = cycleDelta;
	}

	private readActiveGamepad(): Gamepad | null {
		if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function')
			return null;
		const pads = navigator.getGamepads();
		for (let i = 0; i < pads.length; i++) {
			const p = pads[i];
			if (p && p.connected) return p;
		}
		return null;
	}
}

export function createInputFrame(): ShooterInputFrame {
	return {
		moveX: 0,
		moveY: 0,
		aimX: 600,
		aimY: 400,
		firing: false,
		firePressed: false,
		reloadPressed: false,
		dodgePressed: false,
		grenadePressed: false,
		switchWeapon: null,
		cycleWeaponDelta: 0
	};
}
