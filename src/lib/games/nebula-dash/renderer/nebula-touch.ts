import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPhase } from '#lib/games/nebula-dash/game/types.js';
import { touchPointerState } from '#lib/platform/input/touch-presence.svelte.js';

export interface NebulaTouchCallbacks {
	readonly onDash: () => void;
	readonly onEmp: () => void;
}

export class NebulaTouchControls {
	private readonly root: HTMLDivElement;
	private readonly dashBtn: HTMLButtonElement;
	private readonly empBtn: HTMLButtonElement;
	private lastVisible = false;
	private lastDashReady = true;
	private lastEmpReady = false;

	constructor(host: HTMLElement, callbacks: NebulaTouchCallbacks) {
		this.root = document.createElement('div');
		this.root.className =
			'pointer-events-none absolute right-4 bottom-5 z-20 hidden flex-col items-end gap-2.5 select-none';
		this.root.dataset.testid = 'nebula-touch-controls';

		this.empBtn = document.createElement('button');
		this.empBtn.type = 'button';
		this.empBtn.dataset.testid = 'nebula-touch-emp';
		this.empBtn.textContent = 'EMP';
		this.empBtn.className =
			'pointer-events-auto flex h-13 w-13 items-center justify-center rounded-full border border-(--ka-border-strong) bg-(--ka-hud-panel) text-[11px] font-semibold tracking-wider text-(--ka-hud-ink) transition active:scale-95';
		this.empBtn.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			e.stopPropagation();
			callbacks.onEmp();
			this.empBtn.blur();
		});

		this.dashBtn = document.createElement('button');
		this.dashBtn.type = 'button';
		this.dashBtn.dataset.testid = 'nebula-touch-dash';
		this.dashBtn.textContent = 'DASH';
		this.dashBtn.className =
			'pointer-events-auto flex h-15 w-15 items-center justify-center rounded-full border border-[#68c3c9]/60 bg-(--ka-hud-panel) text-xs font-semibold tracking-wider text-(--ka-hud-ink) transition active:scale-95';
		this.dashBtn.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			e.stopPropagation();
			callbacks.onDash();
			this.dashBtn.blur();
		});

		this.root.append(this.empBtn, this.dashBtn);
		host.appendChild(this.root);
	}

	sync(phase: NebulaPhase, summary: NebulaRunSummary): void {
		const visible = touchPointerState.detected && (phase === 'playing' || phase === 'warping');
		if (visible !== this.lastVisible) {
			this.lastVisible = visible;
			this.root.classList.toggle('hidden', !visible);
			this.root.classList.toggle('flex', visible);
		}
		if (!visible) return;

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
