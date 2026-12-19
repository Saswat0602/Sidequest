import { SHIP_CLASSES, SHIP_ORDER } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type {
	DifficultyId,
	ModuleId,
	NebulaPhase,
	PlayerState,
	ShipClassId,
	ShopUpgradeId
} from '#lib/games/nebula-dash/game/types.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import { NebulaHangarOverlay } from '#lib/games/nebula-dash/renderer/nebula-hangar.js';
import { NebulaModals } from '#lib/games/nebula-dash/renderer/nebula-modals.js';

export interface NebulaHudCallbacks {
	readonly onDeploy: (difficulty: DifficultyId, ship: ShipClassId) => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onMainMenu: () => void;
	readonly onContinueEndless: () => void;
	readonly onSwapShip: (ship: ShipClassId) => void;
	readonly onCycleShip: () => void;
	readonly onToggleAutoFire: () => void;
	readonly onSelectModule: (id: ModuleId) => void;
	readonly onBuyUpgrade: (id: ShopUpgradeId) => void;
	readonly onLaunchNext: () => void;
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

export class NebulaHud {
	private readonly topBar: HTMLDivElement;
	private readonly hullFill: HTMLDivElement;
	private readonly shieldFill: HTMLDivElement;
	private readonly empFill: HTMLDivElement;
	private readonly scoreEl: HTMLSpanElement;
	private readonly comboEl: HTMLSpanElement;
	private readonly scrapEl: HTMLSpanElement;
	private readonly sectorEl: HTMLSpanElement;
	private readonly waveFill: HTMLDivElement;
	private readonly autoFireBtn: HTMLButtonElement;
	private readonly cycleBtn: HTMLButtonElement;
	private readonly shipDockBtns: Map<ShipClassId, HTMLButtonElement> = new Map();

	private readonly bossWrap: HTMLDivElement;
	private readonly bossNameEl: HTMLSpanElement;
	private readonly bossMetaEl: HTMLSpanElement;
	private readonly bossFill: HTMLDivElement;

	private readonly bannerWrap: HTMLDivElement;
	private readonly bannerKickerEl: HTMLParagraphElement;
	private readonly bannerTitleEl: HTMLHeadingElement;

	private readonly modals: NebulaModals;
	private readonly hangar: NebulaHangarOverlay;
	private lastKey = '';

	constructor(host: HTMLElement, callbacks: NebulaHudCallbacks) {
		this.topBar = makeEl(
			'div',
			'pointer-events-none absolute inset-x-0 top-0 z-20 hidden flex-wrap items-center justify-between gap-2 border-b border-(--ka-border) bg-(--ka-hud-panel)/92 px-3 py-1.5 text-(--ka-hud-ink) backdrop-blur-xs'
		);
		this.topBar.dataset.testid = 'nebula-upper-hud';

		// Left Gauges
		const gauges = makeEl('div', 'flex items-center gap-2.5');
		const mkBar = (
			label: string,
			color: string
		): { wrap: HTMLDivElement; fill: HTMLDivElement } => {
			const wrap = makeEl('div', 'flex w-20 flex-col gap-0.5 sm:w-24');
			wrap.append(
				makeEl(
					'span',
					'text-[9px] font-semibold tracking-wider text-(--ka-hud-secondary) uppercase',
					label
				)
			);
			const track = makeEl('div', 'h-1.5 w-full overflow-hidden bg-(--ka-subtle)');
			const fill = makeEl('div', 'h-full transition-[width] duration-75');
			fill.style.backgroundColor = color;
			fill.style.width = '100%';
			track.append(fill);
			wrap.append(track);
			return { wrap, fill };
		};
		const hullBar = mkBar('Hull', '#62b38a');
		const shieldBar = mkBar('Shield', '#7caae0');
		const empBar = mkBar('EMP', '#68c3c9');
		this.hullFill = hullBar.fill;
		this.shieldFill = shieldBar.fill;
		this.empFill = empBar.fill;
		gauges.append(hullBar.wrap, shieldBar.wrap, empBar.wrap);

		// Center Upper-HUD Fighter Swap Dock
		const dock = makeEl('div', 'pointer-events-auto flex items-center gap-1');
		dock.dataset.testid = 'nebula-fighter-dock';
		for (const id of SHIP_ORDER) {
			const spec = SHIP_CLASSES[id];
			const btn = makeEl(
				'button',
				'border border-(--ka-border) bg-(--ka-canvas)/70 px-2 py-1 text-[11px] font-semibold transition hover:border-(--ka-border-strong)',
				`${spec.key} ${spec.shortName}`
			);
			btn.dataset.testid = `nebula-dock-${id}`;
			btn.addEventListener('click', () => {
				callbacks.onSwapShip(id);
				btn.blur();
			});
			this.shipDockBtns.set(id, btn);
			dock.append(btn);
		}
		const cycleBtn = makeEl(
			'button',
			'border border-(--ka-border) bg-(--ka-canvas)/70 px-2 py-1 text-[11px] font-semibold text-(--ka-hud-secondary) hover:text-(--ka-hud-ink)',
			'Q'
		);
		this.cycleBtn = cycleBtn;
		cycleBtn.title = 'Cycle fighter (Q)';
		cycleBtn.dataset.testid = 'nebula-dock-cycle';
		cycleBtn.addEventListener('click', () => {
			callbacks.onCycleShip();
			cycleBtn.blur();
		});
		this.autoFireBtn = makeEl(
			'button',
			'border border-(--ka-border) bg-(--ka-canvas)/70 px-2 py-1 text-[11px] font-semibold transition',
			'AUTO'
		);
		this.autoFireBtn.title = 'Toggle auto-fire (T)';
		this.autoFireBtn.dataset.testid = 'nebula-autofire-btn';
		this.autoFireBtn.addEventListener('click', () => {
			callbacks.onToggleAutoFire();
			this.autoFireBtn.blur();
		});
		dock.append(cycleBtn, this.autoFireBtn);

		// Right Stats
		const right = makeEl('div', 'flex items-center gap-3 text-xs');
		const scoreBox = makeEl('div', 'flex items-baseline gap-1.5');
		this.scoreEl = makeEl('span', 'font-mono text-sm font-semibold', '0');
		this.comboEl = makeEl('span', 'font-mono text-[11px] text-[#68c3c9]', '×1.0');
		scoreBox.append(this.scoreEl, this.comboEl);
		this.scrapEl = makeEl('span', 'font-mono text-[11px] font-semibold text-[#d49a4c]', '0 SCR');
		const secBox = makeEl('div', 'flex w-20 flex-col gap-0.5');
		this.sectorEl = makeEl(
			'span',
			'text-[10px] font-semibold tracking-wider text-(--ka-hud-secondary) uppercase',
			'S1 · W1'
		);
		const wTrack = makeEl('div', 'h-1 w-full overflow-hidden bg-(--ka-subtle)');
		this.waveFill = makeEl('div', 'h-full bg-[#68c3c9]');
		wTrack.append(this.waveFill);
		secBox.append(this.sectorEl, wTrack);
		right.append(scoreBox, this.scrapEl, secBox);

		this.topBar.append(gauges, dock, right);

		// Boss Bar
		this.bossWrap = makeEl(
			'div',
			'pointer-events-none absolute top-14 left-1/2 z-20 hidden w-[min(460px,90vw)] -translate-x-1/2 flex-col gap-1 border border-(--ka-border) bg-(--ka-hud-panel)/92 px-3 py-2 text-(--ka-hud-ink)'
		);
		this.bossWrap.dataset.testid = 'nebula-boss-bar';
		const bRow = makeEl('div', 'flex items-center justify-between text-[11px] font-semibold');
		this.bossNameEl = makeEl('span', 'tracking-wider uppercase', 'BOSS');
		this.bossMetaEl = makeEl('span', 'font-mono text-[#d66970]', 'P1');
		bRow.append(this.bossNameEl, this.bossMetaEl);
		const bTrack = makeEl('div', 'h-2 w-full overflow-hidden bg-(--ka-subtle)');
		this.bossFill = makeEl('div', 'h-full bg-[#d66970] transition-[width] duration-75');
		bTrack.append(this.bossFill);
		this.bossWrap.append(bRow, bTrack);

		// Sector Banner
		this.bannerWrap = makeEl(
			'div',
			'pointer-events-none absolute top-32 left-1/2 z-20 hidden w-[min(420px,90vw)] -translate-x-1/2 flex-col items-center gap-0.5 border border-(--ka-border) bg-(--ka-hud-panel)/92 px-5 py-2.5 text-center text-(--ka-hud-ink) sm:top-24'
		);
		this.bannerKickerEl = makeEl('p', 'text-[10px] font-semibold tracking-[0.18em] uppercase', '');
		this.bannerTitleEl = makeEl('h2', 'text-lg font-semibold tracking-tight', '');
		this.bannerWrap.append(this.bannerKickerEl, this.bannerTitleEl);

		host.append(this.topBar, this.bossWrap, this.bannerWrap);

		this.modals = new NebulaModals(host, {
			onDeploy: callbacks.onDeploy,
			onResume: callbacks.onResume,
			onRestart: callbacks.onRestart,
			onMainMenu: callbacks.onMainMenu,
			onContinueEndless: callbacks.onContinueEndless
		});
		this.hangar = new NebulaHangarOverlay(host, {
			onSelectModule: callbacks.onSelectModule,
			onBuyUpgrade: callbacks.onBuyUpgrade,
			onLaunchNext: callbacks.onLaunchNext
		});
	}

	getSelection(): { difficulty: DifficultyId; ship: ShipClassId } {
		return this.modals.getSelection();
	}

	setSelection(difficulty: DifficultyId, ship: ShipClassId): void {
		this.modals.setSelection(difficulty, ship);
	}

	sync(
		phase: NebulaPhase,
		summary: NebulaRunSummary,
		player: PlayerState,
		save: NebulaSaveData
	): void {
		const showTop = phase === 'playing' || phase === 'warping' || phase === 'paused';
		this.topBar.classList.toggle('hidden', !showTop);
		this.topBar.classList.toggle('flex', showTop);

		this.modals.sync(phase, summary, save);
		this.hangar.sync(phase === 'hangar', summary, player);

		if (!showTop) {
			this.bossWrap.classList.add('hidden');
			this.bannerWrap.classList.add('hidden');
			this.lastKey = '';
			return;
		}

		const key = `${summary.score}|${summary.combo.toFixed(1)}|${summary.scrap}|${Math.round(summary.hull)}|${Math.round(summary.shield)}|${Math.round(summary.empCharge)}|${summary.activeShip}|${summary.swapCooldown > 0.05}|${summary.autoFire}|${summary.sectorNum}|${summary.waveNum}|${Math.round(summary.waveProgress * 100)}|${summary.bossActive}|${Math.round(summary.bossHp)}|${summary.bossTurretsAlive}|${summary.bannerTitle}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		this.hullFill.style.width = `${Math.max(0, Math.min(100, (summary.hull / Math.max(1, summary.maxHull)) * 100))}%`;
		this.shieldFill.style.width = `${Math.max(0, Math.min(100, (summary.shield / Math.max(1, summary.maxShield)) * 100))}%`;
		this.empFill.style.width = `${Math.max(0, Math.min(100, summary.empCharge))}%`;
		this.scoreEl.textContent = summary.score.toLocaleString();
		this.comboEl.textContent = `×${summary.combo.toFixed(1)}`;
		this.scrapEl.textContent = `${summary.scrap} SCR`;
		this.sectorEl.textContent = `S${summary.sectorNum} · W${summary.waveNum}/${summary.waveTotal}`;
		this.waveFill.style.width = `${Math.round(summary.waveProgress * 100)}%`;

		const swapOnCd = summary.swapCooldown > 0.05;
		for (const [id, btn] of this.shipDockBtns.entries()) {
			const active = id === summary.activeShip;
			btn.style.borderColor = active ? '#68c3c9' : '';
			btn.style.color = active ? '#68c3c9' : '';
			btn.style.opacity = !active && swapOnCd ? '0.5' : '1';
			btn.dataset.active = active ? 'true' : 'false';
			btn.dataset.cooldown = swapOnCd ? 'true' : 'false';
		}
		this.cycleBtn.style.opacity = swapOnCd ? '0.5' : '1';
		this.cycleBtn.dataset.cooldown = swapOnCd ? 'true' : 'false';
		this.autoFireBtn.style.borderColor = summary.autoFire ? '#62b38a' : '';
		this.autoFireBtn.style.color = summary.autoFire ? '#62b38a' : 'var(--ka-hud-secondary)';
		this.autoFireBtn.textContent = summary.autoFire ? 'AUTO ON' : 'AUTO OFF';

		this.bossWrap.classList.toggle('hidden', !summary.bossActive);
		this.bossWrap.classList.toggle('flex', summary.bossActive);
		if (summary.bossActive) {
			this.bossNameEl.textContent = summary.bossName;
			this.bossMetaEl.textContent =
				summary.bossTurretsTotal > 0
					? `P${summary.bossPhase}/${summary.bossMaxPhases} · ${summary.bossTurretsAlive}T`
					: `P${summary.bossPhase}/${summary.bossMaxPhases}`;
			this.bossFill.style.width = `${Math.max(0, Math.min(100, (summary.bossHp / Math.max(1, summary.bossMaxHp)) * 100))}%`;
		}

		const hasBanner = Boolean(summary.bannerTitle);
		this.bannerWrap.classList.toggle('hidden', !hasBanner);
		this.bannerWrap.classList.toggle('flex', hasBanner);
		if (hasBanner) {
			this.bannerKickerEl.textContent = summary.bannerKicker;
			this.bannerKickerEl.style.color = summary.bannerDanger ? '#d66970' : '#68c3c9';
			this.bannerTitleEl.textContent = summary.bannerTitle;
		}
	}

	destroy(): void {
		this.topBar.remove();
		this.bossWrap.remove();
		this.bannerWrap.remove();
		this.modals.destroy();
		this.hangar.destroy();
	}
}
