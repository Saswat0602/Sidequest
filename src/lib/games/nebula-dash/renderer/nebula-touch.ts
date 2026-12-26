import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPhase } from '#lib/games/nebula-dash/game/types.js';
import { NebulaInputController } from '#lib/games/nebula-dash/renderer/nebula-input.js';
import { touchPointerState } from '#lib/platform/input/touch-presence.svelte.js';

export interface NebulaTouchCallbacks {
	readonly onDash: () => void;
	readonly onEmp: () => void;
	readonly onBomb: () => void;
	readonly onUltimate: () => void;
}

function makeActionBtn(
	testId: string,
	label: string,
	borderClass: string,
	onPress: () => void
): HTMLButtonElement {
	const btn = document.createElement('button');
	btn.type = 'button';
	btn.dataset.testid = testId;
	btn.textContent = label;
	btn.className = `pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border ${borderClass} bg-(--ka-hud-panel) text-[10px] font-semibold tracking-wider text-(--ka-hud-ink) transition active:scale-95`;
	btn.addEventListener('pointerdown', (e) => {
		e.preventDefault();
		e.stopPropagation();
		onPress();
		btn.blur();
	});
	return btn;
}

export class NebulaTouchControls {
	private readonly root: HTMLDivElement;
	private readonly bombBtn: HTMLButtonElement;
	private readonly ultBtn: HTMLButtonElement;
	private readonly empBtn: HTMLButtonElement;
	private readonly dashBtn: HTMLButtonElement;
	private lastVisible = false;
	private lastBombs = -1;
	private lastUltReady = true;
	private lastDashReady = true;
	private lastEmpReady = false;

	constructor(host: HTMLElement, callbacks: NebulaTouchCallbacks) {
		this.root = document.createElement('div');
		this.root.className =
			'pointer-events-none absolute right-3 bottom-4 z-20 hidden grid-cols-2 gap-2 select-none';
		this.root.dataset.testid = 'nebula-touch-controls';

		this.bombBtn = makeActionBtn(
			'nebula-touch-bomb',
			'NUKE',
			'border-[#d4ab4e]/60',
			callbacks.onBomb
		);
		this.ultBtn = makeActionBtn(
			'nebula-touch-ult',
			'ULT',
			'border-[#68c3c9]/60',
			callbacks.onUltimate
		);
		this.empBtn = makeActionBtn(
			'nebula-touch-emp',
			'EMP',
			'border-(--ka-border-strong)',
			callbacks.onEmp
		);
		this.dashBtn = makeActionBtn(
			'nebula-touch-dash',
			'DASH',
			'border-[#68c3c9]/60',
			callbacks.onDash
		);

		this.root.append(this.bombBtn, this.ultBtn, this.empBtn, this.dashBtn);
		host.appendChild(this.root);
	}

	sync(phase: NebulaPhase, summary: NebulaRunSummary): void {
		const visible = touchPointerState.detected && (phase === 'playing' || phase === 'warping');
		if (visible !== this.lastVisible) {
			this.lastVisible = visible;
			this.root.classList.toggle('hidden', !visible);
			this.root.classList.toggle('grid', visible);
		}
		if (!visible) return;

		const bombs = summary.nukeBombs ?? 0;
		if (bombs !== this.lastBombs) {
			this.lastBombs = bombs;
			this.bombBtn.textContent = bombs > 0 ? `×${bombs}` : 'NUKE';
			this.bombBtn.style.opacity = bombs > 0 ? '1' : '0.4';
		}

		const ultReady = (summary.ultimateCooldown ?? 0) <= 0.05;
		if (ultReady !== this.lastUltReady) {
			this.lastUltReady = ultReady;
			this.ultBtn.style.opacity = ultReady ? '1' : '0.45';
		}

		const dashReady = summary.dashCooldown <= 0.05;
		if (dashReady !== this.lastDashReady) {
			this.lastDashReady = dashReady;
			this.dashBtn.style.opacity = dashReady ? '1' : '0.45';
		}

		const empReady = summary.empCharge >= 100;
		if (empReady !== this.lastEmpReady) {
			this.lastEmpReady = empReady;
			this.empBtn.style.opacity = empReady ? '1' : '0.45';
			this.empBtn.style.borderColor = empReady ? '#68c3c9' : 'var(--ka-border-strong)';
		}
	}

	destroy(): void {
		this.root.remove();
	}
}

export function createNebulaInputAndTouch(
	surface: HTMLElement,
	host: HTMLElement,
	screenToWorld: (cx: number, cy: number) => { x: number; y: number } | null,
	isGameplayActive: () => boolean,
	onEscapePause?: () => void
): { readonly input: NebulaInputController; readonly touch: NebulaTouchControls } {
	const input = new NebulaInputController({
		surface,
		screenToWorld,
		isGameplayActive,
		onEscapePause
	});
	const touch = new NebulaTouchControls(host, {
		onDash: () => input.triggerDash(),
		onEmp: () => input.triggerEmp(),
		onBomb: () => input.triggerBomb(),
		onUltimate: () => input.triggerUltimate()
	});
	return { input, touch };
}
