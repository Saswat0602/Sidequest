import type { ShooterTouchInputState } from '#lib/games/shooter/renderer/shooter-input.js';
import { trySetPointerCapture } from '#lib/platform/input/surface-guards.js';
import { touchPointerState } from '#lib/platform/input/touch-presence.svelte.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';

const STICK_RADIUS = 44;

export const EMPTY_SHOOTER_TOUCH_STATE: ShooterTouchInputState = {
	moveX: 0,
	moveY: 0,
	aimAngleX: 1,
	aimAngleY: 0,
	aimActive: false,
	firing: false,
	firePressed: false,
	dodgePressed: false,
	reloadPressed: false,
	grenadePressed: false,
	cycleWeaponDelta: 0
};

export class ShooterTouchControls {
	private readonly container: HTMLDivElement;
	private readonly movePad: HTMLDivElement;
	private readonly moveKnob: HTMLDivElement;
	private readonly aimPad: HTMLDivElement;
	private readonly aimKnob: HTMLDivElement;
	private movePointerId: number | null = null;
	private aimPointerId: number | null = null;
	private moveCenterX = 0;
	private moveCenterY = 0;
	private aimCenterX = 0;
	private aimCenterY = 0;

	private readonly state: ShooterTouchInputState = {
		moveX: 0,
		moveY: 0,
		aimAngleX: 1,
		aimAngleY: 0,
		aimActive: false,
		firing: false,
		firePressed: false,
		dodgePressed: false,
		reloadPressed: false,
		grenadePressed: false,
		cycleWeaponDelta: 0
	};

	constructor(parent: HTMLElement) {
		this.container = document.createElement('div');
		this.container.setAttribute('data-testid', 'shooter-touch-controls');
		this.container.className =
			'pointer-events-none absolute inset-x-3 bottom-4 z-15 hidden items-end justify-between select-none';
		this.container.style.touchAction = 'none';

		const leftStick = this.buildStick('shooter-touch-move', 'MOVE');
		this.movePad = leftStick.pad;
		this.moveKnob = leftStick.knob;

		const rightGroup = document.createElement('div');
		rightGroup.className = 'flex items-end gap-2';

		const actions = document.createElement('div');
		actions.className =
			'pointer-events-auto absolute inset-x-0 bottom-[106px] flex flex-row justify-center gap-1.5 sm:inset-x-auto sm:right-2 sm:bottom-[106px] sm:flex-row sm:gap-1';
		this.container.className =
			'pointer-events-none absolute inset-x-3 bottom-3 z-15 hidden items-end justify-between select-none';
		actions.append(
			this.makeActionButton('Grenade', 'shooter-touch-grenade', () => {
				this.state.grenadePressed = true;
			}),
			this.makeActionButton('Roll', 'shooter-touch-roll', () => {
				this.state.dodgePressed = true;
			}),
			this.makeActionButton('Reload', 'shooter-touch-reload', () => {
				this.state.reloadPressed = true;
			}),
			this.makeActionButton('Swap', 'shooter-touch-swap', () => {
				this.state.cycleWeaponDelta = 1;
			})
		);

		const rightStick = this.buildStick('shooter-touch-aim', 'AIM');
		this.aimPad = rightStick.pad;
		this.aimKnob = rightStick.knob;
		rightGroup.append(actions, rightStick.pad);

		this.container.append(leftStick.pad, rightGroup);
		parent.appendChild(this.container);
		this.bindListeners();
	}

	syncVisibility(inGameplay: boolean): void {
		const mode = platformPrefs.touchControls;
		const show =
			inGameplay && (mode === 'always' || (mode === 'auto' && touchPointerState.detected));
		this.container.classList.toggle('hidden', !show);
		this.container.classList.toggle('flex', show);
		if (!show) this.resetAxes();
	}

	consumeState(): ShooterTouchInputState {
		const snapshot: ShooterTouchInputState = { ...this.state };
		this.state.firePressed = false;
		this.state.dodgePressed = false;
		this.state.reloadPressed = false;
		this.state.grenadePressed = false;
		this.state.cycleWeaponDelta = 0;
		return snapshot;
	}

	private resetAxes(): void {
		this.movePointerId = null;
		this.aimPointerId = null;
		this.state.moveX = 0;
		this.state.moveY = 0;
		this.state.aimActive = false;
		this.state.firing = false;
		this.moveKnob.style.transform = 'translate(0px, 0px)';
		this.aimKnob.style.transform = 'translate(0px, 0px)';
	}

	private buildStick(testId: string, label: string): { pad: HTMLDivElement; knob: HTMLDivElement } {
		const pad = document.createElement('div');
		pad.setAttribute('data-testid', testId);
		pad.className =
			'pointer-events-auto relative flex h-24 w-24 items-center justify-center rounded-full border border-(--ka-border-strong) bg-(--ka-surface)/88';
		pad.style.touchAction = 'none';

		const text = document.createElement('span');
		text.className =
			'pointer-events-none text-[10px] font-bold tracking-widest text-(--ka-ink-muted) uppercase';
		text.textContent = label;

		const knob = document.createElement('div');
		knob.className =
			'pointer-events-none absolute h-10 w-10 rounded-full border border-(--ka-ink) bg-[#3b4d5e]/85';

		pad.append(text, knob);
		return { pad, knob };
	}

	private makeActionButton(
		label: string,
		testId: string,
		onTrigger: () => void
	): HTMLButtonElement {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.textContent = label;
		btn.setAttribute('data-testid', testId);
		btn.className =
			'min-h-9 min-w-14 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-surface)/94 px-2.5 py-1 text-[11px] font-semibold text-(--ka-ink) active:bg-(--ka-subtle)';
		btn.addEventListener('pointerdown', (e) => {
			e.stopPropagation();
			btn.blur();
			onTrigger();
		});
		return btn;
	}

	private bindListeners(): void {
		this.movePad.addEventListener('pointerdown', (e) => {
			e.stopPropagation();
			trySetPointerCapture(this.movePad, e.pointerId);
			const rect = this.movePad.getBoundingClientRect();
			this.movePointerId = e.pointerId;
			this.moveCenterX = rect.left + rect.width * 0.5;
			this.moveCenterY = rect.top + rect.height * 0.5;
			this.updateStick(e.clientX, e.clientY, true);
		});
		this.movePad.addEventListener('pointermove', (e) => {
			if (e.pointerId !== this.movePointerId) return;
			this.updateStick(e.clientX, e.clientY, true);
		});
		const clearMove = (e: PointerEvent): void => {
			if (e.pointerId !== this.movePointerId) return;
			this.movePointerId = null;
			this.state.moveX = 0;
			this.state.moveY = 0;
			this.moveKnob.style.transform = 'translate(0px, 0px)';
		};
		this.movePad.addEventListener('pointerup', clearMove);
		this.movePad.addEventListener('pointercancel', clearMove);

		this.aimPad.addEventListener('pointerdown', (e) => {
			e.stopPropagation();
			trySetPointerCapture(this.aimPad, e.pointerId);
			const rect = this.aimPad.getBoundingClientRect();
			this.aimPointerId = e.pointerId;
			this.aimCenterX = rect.left + rect.width * 0.5;
			this.aimCenterY = rect.top + rect.height * 0.5;
			this.state.firing = true;
			this.state.firePressed = true;
			this.state.aimActive = true;
			this.updateStick(e.clientX, e.clientY, false);
		});
		this.aimPad.addEventListener('pointermove', (e) => {
			if (e.pointerId !== this.aimPointerId) return;
			this.updateStick(e.clientX, e.clientY, false);
		});
		const clearAim = (e: PointerEvent): void => {
			if (e.pointerId !== this.aimPointerId) return;
			this.aimPointerId = null;
			this.state.firing = false;
			this.state.aimActive = false;
			this.aimKnob.style.transform = 'translate(0px, 0px)';
		};
		this.aimPad.addEventListener('pointerup', clearAim);
		this.aimPad.addEventListener('pointercancel', clearAim);
	}

	private updateStick(clientX: number, clientY: number, isMove: boolean): void {
		const cx = isMove ? this.moveCenterX : this.aimCenterX;
		const cy = isMove ? this.moveCenterY : this.aimCenterY;
		const dx = clientX - cx;
		const dy = clientY - cy;
		const dist = Math.hypot(dx, dy);
		const clamped = Math.min(STICK_RADIUS, dist);
		const angle = dist > 0.01 ? Math.atan2(dy, dx) : 0;
		const kx = Math.cos(angle) * clamped;
		const ky = Math.sin(angle) * clamped;
		const norm = clamped / STICK_RADIUS;

		if (isMove) {
			this.state.moveX = Math.cos(angle) * norm;
			this.state.moveY = Math.sin(angle) * norm;
			this.moveKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
		} else {
			if (dist > 6) {
				this.state.aimAngleX = Math.cos(angle);
				this.state.aimAngleY = Math.sin(angle);
			}
			this.aimKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
		}
	}

	destroy(): void {
		this.container.remove();
	}
}
