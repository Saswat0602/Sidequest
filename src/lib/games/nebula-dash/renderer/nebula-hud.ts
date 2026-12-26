import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import {
	FLEET_SHIPS,
	MAX_HANGAR_LOADOUT_SIZE,
	type FleetShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type {
	DifficultyId,
	ModuleId,
	NebulaPhase,
	PlayerState,
	ShopUpgradeId
} from '#lib/games/nebula-dash/game/types.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import type {
	EconomyUiState,
	RunRewardViewState
} from '#lib/games/nebula-dash/renderer/nebula-economy-bridge.js';
import { NebulaHangarOverlay } from '#lib/games/nebula-dash/renderer/nebula-hangar.js';
import { NebulaModals } from '#lib/games/nebula-dash/renderer/nebula-modals.js';
import { NebulaPowerupStrip } from '#lib/games/nebula-dash/renderer/nebula-powerup-strip.js';
import { createSpriteDataUri } from '#lib/games/nebula-dash/renderer/svg-defs.js';

export interface NebulaHudCallbacks {
	readonly onDeploy: (
		difficulty: DifficultyId,
		fleetShip: FleetShipId,
		dailyMode: boolean,
		bossRush: boolean
	) => void;
	readonly onSelectShip: (fleetShip: FleetShipId) => void;
	readonly onToggleBay: (fleetShip: FleetShipId) => void;
	readonly onSelectOrdnance: (
		id: import('#lib/games/nebula-dash/game/ordnance.js').SecondaryOrdnanceId
	) => void;
	readonly onSelectSkin: (skinId: ShipSkinId) => void;
	readonly onPurchase: (kind: 'ship' | 'skin' | 'upgrade', itemId: string) => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onMainMenu: () => void;
	readonly onContinueEndless: () => void;
	readonly onSwapBay: (bayIndex: number) => void;
	readonly onCycleShip: () => void;
	readonly onToggleAutoFire: () => void;
	readonly onToggleMouseFollow: () => void;
	readonly onBomb: () => void;
	readonly onUltimate: () => void;
	readonly onSelectModule: (id: ModuleId) => void;
	readonly onBuyUpgrade: (id: ShopUpgradeId) => void;
	readonly onLaunchNext: () => void;
}

interface BayButtonRefs {
	readonly btn: HTMLButtonElement;
	readonly img: HTMLImageElement;
	readonly labelEl: HTMLSpanElement;
	lastShip: FleetShipId | null;
	lastSkin: ShipSkinId | null;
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

function mkHudBtn(
	className: string,
	text: string,
	testId: string,
	title: string,
	onClick: () => void
): HTMLButtonElement {
	const btn = makeEl('button', className, text);
	btn.type = 'button';
	btn.title = title;
	btn.dataset.testid = testId;
	btn.addEventListener('click', () => {
		onClick();
		btn.blur();
	});
	return btn;
}

function mkGauge(label: string, color: string) {
	const wrap = makeEl('div', 'flex w-13 flex-col gap-0.5 sm:w-18');
	const labelEl = makeEl(
		'span',
		'text-[9px] font-semibold tracking-wider text-(--ka-hud-secondary) uppercase',
		label
	);
	const track = makeEl('div', 'h-1.5 w-full overflow-hidden bg-(--ka-subtle)');
	const fill = makeEl('div', 'h-full');
	fill.style.backgroundColor = color;
	fill.style.width = '100%';
	track.append(fill);
	wrap.append(labelEl, track);
	return { wrap, labelEl, fill };
}

export class NebulaHud {
	private readonly topBar: HTMLDivElement;
	private readonly actionCluster: HTMLDivElement;
	private hullFill!: HTMLDivElement;
	private shieldFill!: HTMLDivElement;
	private empFill!: HTMLDivElement;
	private empLabel!: HTMLSpanElement;
	private dashFill!: HTMLDivElement;
	private scoreEl!: HTMLSpanElement;
	private comboEl!: HTMLSpanElement;
	private comboFill!: HTMLDivElement;
	private scrapEl!: HTMLSpanElement;
	private shardEl!: HTMLSpanElement;
	private sectorEl!: HTMLSpanElement;
	private waveFill!: HTMLDivElement;
	private autoFireBtn!: HTMLButtonElement;
	private mouseFollowBtn!: HTMLButtonElement;
	private cycleBtn!: HTMLButtonElement;
	private tierEl!: HTMLSpanElement;
	private bombBtn!: HTMLButtonElement;
	private ultimateBtn!: HTMLButtonElement;
	private readonly bayButtons: BayButtonRefs[] = [];

	private readonly bossWrap: HTMLDivElement;
	private readonly bossNameEl: HTMLSpanElement;
	private readonly bossMetaEl: HTMLSpanElement;
	private readonly bossFill: HTMLDivElement;
	private readonly bossNotchA: HTMLDivElement;
	private readonly bossNotchB: HTMLDivElement;
	private readonly bannerWrap: HTMLDivElement;
	private readonly bannerKickerEl: HTMLParagraphElement;
	private readonly bannerTitleEl: HTMLHeadingElement;
	private readonly lowHullVignette: HTMLDivElement;
	private readonly powerupStrip: NebulaPowerupStrip;
	private readonly modals: NebulaModals;
	private readonly hangar: NebulaHangarOverlay;
	private hasLastState = false;
	private lastVignetteOpacity = -1;
	private lastScore = -1;
	private lastComboTenths = -1;
	private lastComboPct = -1;
	private lastScrap = -1;
	private lastShards = -1;
	private lastHull = -1;
	private lastShield = -1;
	private lastEmp = -1;
	private lastDashTenths = -1;
	private lastActiveFleet = '';
	private lastLoadoutKey = '';
	private lastSkin = '';
	private lastSwapTenths = -1;
	private lastAutoFire = false;
	private lastBombs = -1;
	private lastUltTenths = -1;
	private lastPuTier = -1;
	private lastWpnLvl = -1;
	private lastSectorNum = -1;
	private lastWaveNum = -1;
	private lastWavePct = -1;
	private lastBossActive = false;
	private lastBossPhase = -1;
	private lastBossHp = -1;
	private lastBossTurrets = -1;
	private lastBannerTitle = '';
	private lastBannerTenths = -1;

	constructor(host: HTMLElement, callbacks: NebulaHudCallbacks) {
		this.topBar = makeEl(
			'div',
			'pointer-events-none absolute inset-x-0 top-0 z-20 hidden flex-wrap items-center justify-between gap-1 border-b border-(--ka-border) bg-(--ka-hud-panel)/92 px-2.5 py-1 text-(--ka-hud-ink) sm:h-11 sm:flex-nowrap sm:gap-2 sm:px-3 sm:py-0'
		);
		this.topBar.dataset.testid = 'nebula-upper-hud';
		this.topBar.append(this.buildGauges(), this.buildDock(callbacks), this.buildRightStats());

		this.bossWrap = makeEl(
			'div',
			'pointer-events-none absolute top-19 left-1/2 z-20 hidden h-8 -translate-x-1/2 items-center gap-2.5 border border-(--ka-border) bg-(--ka-hud-panel)/92 px-3 text-(--ka-hud-ink) sm:top-11 sm:h-9'
		);
		this.bossWrap.style.width = 'min(560px, 92vw)';
		this.bossWrap.dataset.testid = 'nebula-boss-bar';
		this.bossNameEl = makeEl(
			'span',
			'shrink-0 text-[10px] font-semibold tracking-wider uppercase sm:text-[11px]',
			'BOSS'
		);
		const bTrack = makeEl('div', 'relative h-2 min-w-16 flex-1 overflow-hidden bg-(--ka-subtle)');
		this.bossFill = makeEl('div', 'h-full bg-[#d66970]');
		this.bossNotchA = makeEl(
			'div',
			'pointer-events-none absolute inset-y-0 w-px bg-(--ka-canvas)/90'
		);
		this.bossNotchA.dataset.testid = 'nebula-boss-notch';
		this.bossNotchB = makeEl(
			'div',
			'pointer-events-none absolute inset-y-0 hidden w-px bg-(--ka-canvas)/90'
		);
		this.bossNotchB.dataset.testid = 'nebula-boss-notch';
		bTrack.append(this.bossFill, this.bossNotchA, this.bossNotchB);
		this.bossMetaEl = makeEl(
			'span',
			'shrink-0 font-mono text-[10px] font-semibold text-[#d66970] sm:text-[11px]',
			'P1'
		);
		this.bossWrap.append(this.bossNameEl, bTrack, this.bossMetaEl);

		this.bannerWrap = makeEl(
			'div',
			'pointer-events-none absolute bottom-20 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center gap-0.5 border border-(--ka-border) bg-(--ka-hud-panel)/92 px-4 py-1.5 text-center text-(--ka-hud-ink) transition-opacity duration-75'
		);
		this.bannerWrap.style.width = 'min(320px, 86vw)';
		this.bannerWrap.dataset.testid = 'nebula-banner-toast';
		this.bannerKickerEl = makeEl('p', 'text-[9px] font-semibold tracking-wider uppercase', '');
		this.bannerTitleEl = makeEl('h2', 'text-sm font-semibold tracking-tight sm:text-base', '');
		this.bannerWrap.append(this.bannerKickerEl, this.bannerTitleEl);

		this.lowHullVignette = makeEl(
			'div',
			'pointer-events-none absolute inset-0 z-10 hidden transition-opacity duration-150'
		);
		this.lowHullVignette.dataset.testid = 'nebula-low-hull-vignette';
		this.lowHullVignette.style.boxShadow = 'inset 0 0 88px rgba(214, 105, 112, 0.42)';

		this.actionCluster = makeEl(
			'div',
			'pointer-events-auto absolute bottom-4 left-3 z-20 hidden flex-col gap-1.5'
		);
		this.actionCluster.dataset.testid = 'nebula-action-cluster';
		this.actionCluster.append(this.ultimateBtn, this.bombBtn);

		host.append(
			this.lowHullVignette,
			this.topBar,
			this.bossWrap,
			this.bannerWrap,
			this.actionCluster
		);
		this.powerupStrip = new NebulaPowerupStrip(host);
		this.modals = new NebulaModals(host, callbacks);
		this.hangar = new NebulaHangarOverlay(host, callbacks);
	}

	private buildGauges(): HTMLDivElement {
		const gauges = makeEl('div', 'flex items-center gap-1.5 sm:gap-2');
		const hullBar = mkGauge('Hull', '#62b38a');
		const shieldBar = mkGauge('Shield', '#7caae0');
		const empBar = mkGauge('EMP', '#68c3c9');
		const dashBar = mkGauge('Dash', '#a8dce0');
		this.hullFill = hullBar.fill;
		this.shieldFill = shieldBar.fill;
		this.empFill = empBar.fill;
		this.empLabel = empBar.labelEl;
		this.dashFill = dashBar.fill;
		gauges.append(hullBar.wrap, shieldBar.wrap, empBar.wrap, dashBar.wrap);
		return gauges;
	}

	private buildDock(callbacks: NebulaHudCallbacks): HTMLDivElement {
		const dock = makeEl('div', 'pointer-events-auto flex flex-wrap items-center gap-1');
		dock.dataset.testid = 'nebula-fighter-dock';
		for (let i = 0; i < MAX_HANGAR_LOADOUT_SIZE; i += 1) {
			const btn = makeEl(
				'button',
				'hidden items-center gap-1 border border-(--ka-border) bg-(--ka-canvas)/70 px-1.5 py-1 text-[10px] font-semibold transition hover:border-(--ka-border-strong) sm:text-[11px]'
			);
			btn.type = 'button';
			const img = document.createElement('img');
			img.alt = '';
			img.className = 'h-3.5 w-3.5 shrink-0 object-contain';
			const labelEl = makeEl('span', 'whitespace-nowrap', '');
			btn.append(img, labelEl);
			btn.addEventListener('click', () => {
				callbacks.onSwapBay(i);
				btn.blur();
			});
			this.bayButtons.push({ btn, img, labelEl, lastShip: null, lastSkin: null });
			dock.append(btn);
		}
		this.cycleBtn = mkHudBtn(
			'border border-(--ka-border) bg-(--ka-canvas)/70 px-1.5 py-1 text-[10px] font-semibold text-(--ka-hud-secondary) hover:text-(--ka-hud-ink) sm:text-[11px]',
			'Q',
			'nebula-dock-cycle',
			'Cycle fighter (Q)',
			callbacks.onCycleShip
		);
		this.autoFireBtn = mkHudBtn(
			'border border-(--ka-border) bg-(--ka-canvas)/70 px-1.5 py-1 text-[10px] font-semibold transition sm:text-[11px]',
			'AUTO ON',
			'nebula-autofire-btn',
			'Toggle auto-fire (T)',
			callbacks.onToggleAutoFire
		);
		this.mouseFollowBtn = mkHudBtn(
			'hidden border border-(--ka-border) bg-(--ka-canvas)/70 px-1.5 py-1 text-[10px] font-semibold transition sm:inline-block sm:text-[11px]',
			'HOVER',
			'nebula-mouse-follow-btn',
			'Toggle passive mouse-hover steering',
			callbacks.onToggleMouseFollow
		);
		this.bombBtn = mkHudBtn(
			'border border-[#d4ab4e]/55 bg-(--ka-hud-panel)/92 px-2.5 py-1.5 text-left font-mono text-[11px] font-semibold text-[#d4ab4e] transition hover:border-[#d4ab4e] disabled:opacity-45',
			'B · NUKE ×1',
			'nebula-bomb-btn',
			'Mega Nuke Bomb (B)',
			callbacks.onBomb
		);
		this.ultimateBtn = mkHudBtn(
			'border border-[#68c3c9]/55 bg-(--ka-hud-panel)/92 px-2.5 py-1.5 text-left font-mono text-[11px] font-semibold text-[#68c3c9] transition hover:border-[#68c3c9] disabled:opacity-45',
			'X · ULT',
			'nebula-ultimate-btn',
			'Ship Active Ultimate (X)',
			callbacks.onUltimate
		);
		dock.append(this.cycleBtn, this.autoFireBtn, this.mouseFollowBtn);
		return dock;
	}

	private buildRightStats(): HTMLDivElement {
		const right = makeEl('div', 'flex items-center gap-2 text-xs sm:gap-3');
		const scoreBox = makeEl('div', 'flex flex-col gap-0.5');
		const scoreTop = makeEl('div', 'flex items-baseline gap-1.5');
		this.scoreEl = makeEl('span', 'font-mono text-xs font-semibold sm:text-sm', '0');
		this.comboEl = makeEl('span', 'font-mono text-[10px] text-[#68c3c9] sm:text-[11px]', '×1.0');
		const cTrack = makeEl('div', 'h-0.5 w-full overflow-hidden bg-(--ka-subtle)');
		this.comboFill = makeEl('div', 'h-full bg-[#68c3c9]');
		this.comboFill.style.width = '0%';
		scoreTop.append(this.scoreEl, this.comboEl);
		cTrack.append(this.comboFill);
		scoreBox.append(scoreTop, cTrack);

		this.tierEl = makeEl(
			'span',
			'hidden border border-(--ka-border) bg-(--ka-canvas)/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-(--ka-hud-secondary) sm:inline-block',
			'PU T1 · WPN L1'
		);
		this.tierEl.dataset.testid = 'nebula-powerup-tier';
		this.scrapEl = makeEl(
			'span',
			'font-mono text-[10px] font-semibold text-[#d49a4c] sm:text-[11px]',
			'0 ALY'
		);
		this.shardEl = makeEl(
			'span',
			'font-mono text-[10px] font-semibold text-[#68c3c9] sm:text-[11px]',
			'◈ 0'
		);
		this.shardEl.dataset.testid = 'nebula-hud-shards';
		const secBox = makeEl('div', 'flex w-16 flex-col gap-0.5 sm:w-20');
		this.sectorEl = makeEl(
			'span',
			'text-[10px] font-semibold tracking-wider text-(--ka-hud-secondary) uppercase',
			'S1 · W1'
		);
		const wTrack = makeEl('div', 'h-1 w-full overflow-hidden bg-(--ka-subtle)');
		this.waveFill = makeEl('div', 'h-full bg-[#68c3c9]');
		wTrack.append(this.waveFill);
		secBox.append(this.sectorEl, wTrack);
		right.append(scoreBox, this.tierEl, this.scrapEl, this.shardEl, secBox);
		return right;
	}

	getSelection() {
		return this.modals.getSelection();
	}
	setSelection(d: DifficultyId, f: FleetShipId): void {
		this.modals.setSelection(d, f);
	}
	setMouseFollow(enabled: boolean): void {
		this.mouseFollowBtn.style.borderColor = enabled ? '#68c3c9' : '';
		this.mouseFollowBtn.style.color = enabled ? '#68c3c9' : 'var(--ka-hud-secondary)';
		this.mouseFollowBtn.textContent = enabled ? 'HOVER ON' : 'HOVER';
		this.mouseFollowBtn.dataset.active = enabled ? 'true' : 'false';
	}

	sync(
		phase: NebulaPhase,
		summary: NebulaRunSummary,
		player: PlayerState,
		save: NebulaSaveData,
		rewardView: RunRewardViewState,
		economyUi: EconomyUiState,
		worldOffsetX = 0
	): void {
		const showTop = phase === 'playing' || phase === 'warping' || phase === 'paused';
		this.topBar.classList.toggle('hidden', !showTop);
		this.topBar.classList.toggle('flex', showTop);
		this.actionCluster.classList.toggle('sm:flex', showTop);
		this.modals.sync(phase, summary, player, save, rewardView, economyUi);
		this.hangar.sync(phase === 'hangar', summary, player);
		this.powerupStrip.sync(showTop, summary, worldOffsetX >= 132);

		const isCritical =
			(phase === 'playing' || phase === 'warping') &&
			summary.hull > 0 &&
			summary.hull / Math.max(1, summary.maxHull) <= 0.25;
		this.lowHullVignette.classList.toggle('hidden', !isCritical);
		if (isCritical) {
			const nextOp = 0.55 + 0.4 * Math.sin(performance.now() * 0.009);
			if (Math.abs(nextOp - this.lastVignetteOpacity) >= 0.03) {
				this.lastVignetteOpacity = nextOp;
				this.lowHullVignette.style.opacity = nextOp.toFixed(2);
			}
		} else {
			this.lastVignetteOpacity = -1;
		}
		if (!showTop) {
			this.bossWrap.classList.add('hidden');
			this.bannerWrap.classList.add('hidden');
			this.hasLastState = false;
			return;
		}
		this.syncTopBar(summary, save);
	}

	private loadoutMatches(loadout: readonly FleetShipId[]): boolean {
		let key = loadout[0] ?? '';
		if (loadout.length > 1) key += ',' + loadout[1];
		if (loadout.length > 2) key += ',' + loadout[2];
		if (key === this.lastLoadoutKey) return true;
		this.lastLoadoutKey = key;
		return false;
	}

	private syncTopBar(summary: NebulaRunSummary, save: NebulaSaveData): void {
		const econ = readNebulaEconomy(save);
		const loadout = summary.equippedLoadout ?? ['mk1_viper'];
		const activeFleet = summary.activeFleetShip ?? 'mk1_viper';
		const nukeBombs = summary.nukeBombs ?? 0;
		const ultTenths = Math.ceil((summary.ultimateCooldown ?? 0) * 10);
		const puTier = summary.powerupTier ?? 1;
		const wpnLvl = summary.weaponPowerLevel ?? 1;
		const comboTenths = Math.round(summary.combo * 10);
		const comboPct = Math.round(
			Math.max(0, Math.min(1, summary.comboTimer / Math.max(0.1, summary.comboMaxTimer))) * 100
		);
		const hullRounded = Math.round(summary.hull);
		const shieldRounded = Math.round(summary.shield);
		const empRounded = Math.round(summary.empCharge);
		const dashTenths = Math.ceil(summary.dashCooldown * 10);
		const swapTenths = Math.ceil(summary.swapCooldown * 10);
		const wavePct = Math.round(summary.waveProgress * 100);
		const bossHpRounded = Math.round(summary.bossHp);
		const bannerTenths = Math.min(10, Math.ceil(summary.bannerRemaining * 10));
		const shards = summary.starCrystalsCollected ?? 0;
		const unbanked = summary.unbankedCrystals ?? 0;
		const sameLoadout = this.loadoutMatches(loadout);
		if (
			this.hasLastState &&
			sameLoadout &&
			this.lastScore === summary.score &&
			this.lastComboTenths === comboTenths &&
			this.lastComboPct === comboPct &&
			this.lastScrap === summary.scrap &&
			this.lastShards === shards &&
			this.lastHull === hullRounded &&
			this.lastShield === shieldRounded &&
			this.lastEmp === empRounded &&
			this.lastDashTenths === dashTenths &&
			this.lastActiveFleet === activeFleet &&
			this.lastSkin === econ.selectedSkinId &&
			this.lastSwapTenths === swapTenths &&
			this.lastAutoFire === summary.autoFire &&
			this.lastBombs === nukeBombs &&
			this.lastUltTenths === ultTenths &&
			this.lastPuTier === puTier &&
			this.lastWpnLvl === wpnLvl &&
			this.lastSectorNum === summary.sectorNum &&
			this.lastWaveNum === summary.waveNum &&
			this.lastWavePct === wavePct &&
			this.lastBossActive === summary.bossActive &&
			this.lastBossPhase === summary.bossPhase &&
			this.lastBossHp === bossHpRounded &&
			this.lastBossTurrets === summary.bossTurretsAlive &&
			this.lastBannerTitle === summary.bannerTitle &&
			this.lastBannerTenths === bannerTenths
		) {
			return;
		}
		this.hasLastState = true;
		this.lastScore = summary.score;
		this.lastComboTenths = comboTenths;
		this.lastComboPct = comboPct;
		this.lastScrap = summary.scrap;
		this.lastShards = shards;
		this.lastHull = hullRounded;
		this.lastShield = shieldRounded;
		this.lastEmp = empRounded;
		this.lastDashTenths = dashTenths;
		this.lastActiveFleet = activeFleet;
		this.lastSkin = econ.selectedSkinId;
		this.lastSwapTenths = swapTenths;
		this.lastAutoFire = summary.autoFire;
		this.lastBombs = nukeBombs;
		this.lastUltTenths = ultTenths;
		this.lastPuTier = puTier;
		this.lastWpnLvl = wpnLvl;
		this.lastSectorNum = summary.sectorNum;
		this.lastWaveNum = summary.waveNum;
		this.lastWavePct = wavePct;
		this.lastBossActive = summary.bossActive;
		this.lastBossPhase = summary.bossPhase;
		this.lastBossHp = bossHpRounded;
		this.lastBossTurrets = summary.bossTurretsAlive;
		this.lastBannerTitle = summary.bannerTitle;
		this.lastBannerTenths = bannerTenths;
		const ultCd = summary.ultimateCooldown ?? 0;

		this.hullFill.style.width = `${Math.max(0, Math.min(100, (summary.hull / Math.max(1, summary.maxHull)) * 100))}%`;
		this.shieldFill.style.width = `${Math.max(0, Math.min(100, (summary.shield / Math.max(1, summary.maxShield)) * 100))}%`;
		const empPct = Math.max(0, Math.min(100, summary.empCharge));
		this.empFill.style.width = `${empPct}%`;
		this.empLabel.textContent = empPct >= 100 ? 'EMP · E' : 'EMP';
		this.empLabel.style.color = empPct >= 100 ? '#68c3c9' : 'var(--ka-hud-secondary)';
		const dashRatio =
			summary.dashCooldownMax > 0
				? 1 - Math.max(0, Math.min(1, summary.dashCooldown / summary.dashCooldownMax))
				: 1;
		this.dashFill.style.width = `${Math.round(dashRatio * 100)}%`;
		this.scoreEl.textContent = summary.score.toLocaleString();
		this.comboEl.textContent = `×${summary.combo.toFixed(1)}`;
		this.comboFill.style.width = summary.combo > 1.0 ? `${comboPct}%` : '0%';
		this.tierEl.textContent = `PU T${puTier} · WPN L${wpnLvl}`;
		this.scrapEl.textContent = `${summary.scrap} ALY`;
		this.shardEl.textContent = unbanked > 0 ? `◈ ${shards} (${unbanked})` : `◈ ${shards}`;
		this.sectorEl.textContent = summary.bossRush
			? `BR ${summary.sectorNum}/3`
			: summary.bossActive
				? `S${summary.sectorNum} · BOSS`
				: `S${summary.sectorNum} · W${summary.waveNum}/${summary.waveTotal}`;
		this.waveFill.style.width = summary.bossActive
			? `${Math.round(Math.max(0, (summary.bossHp / Math.max(1, summary.bossMaxHp)) * 100))}%`
			: `${Math.round(summary.waveProgress * 100)}%`;

		this.syncDockAndBoss(summary, loadout, activeFleet, econ.selectedSkinId, nukeBombs, ultCd);
	}

	private syncDockAndBoss(
		summary: NebulaRunSummary,
		loadout: readonly FleetShipId[],
		activeFleet: FleetShipId,
		skinId: ShipSkinId,
		nukeBombs: number,
		ultCd: number
	): void {
		const swapOnCd = summary.swapCooldown > 0.05;
		for (let i = 0; i < this.bayButtons.length; i += 1) {
			const slot = this.bayButtons[i];
			const shipId = loadout[i];
			if (!shipId) {
				slot.btn.classList.add('hidden');
				slot.btn.classList.remove('flex');
				delete slot.btn.dataset.testid;
				continue;
			}
			const spec = FLEET_SHIPS[shipId];
			const active = shipId === activeFleet;
			slot.btn.classList.remove('hidden');
			slot.btn.classList.add('flex');
			slot.btn.dataset.testid = `nebula-dock-${shipId}`;
			slot.btn.dataset.bay = String(i);
			slot.btn.dataset.active = active ? 'true' : 'false';
			slot.btn.dataset.cooldown = swapOnCd ? 'true' : 'false';
			slot.btn.style.borderColor = active ? spec.accent : '';
			slot.btn.style.color = active ? spec.accent : '';
			slot.btn.style.opacity = !active && swapOnCd ? '0.5' : '1';
			if (slot.lastShip !== shipId || slot.lastSkin !== skinId) {
				slot.lastShip = shipId;
				slot.lastSkin = skinId;
				slot.img.src = createSpriteDataUri(spec.sprite, skinId);
				slot.labelEl.textContent = `${i + 1} ${spec.shortName}`;
			}
		}
		this.cycleBtn.style.opacity = swapOnCd ? '0.55' : '1';
		this.cycleBtn.textContent = swapOnCd ? `${summary.swapCooldown.toFixed(1)}s` : 'Q';
		this.cycleBtn.dataset.cooldown = swapOnCd ? 'true' : 'false';
		this.autoFireBtn.style.borderColor = summary.autoFire ? '#62b38a' : '';
		this.autoFireBtn.style.color = summary.autoFire ? '#62b38a' : 'var(--ka-hud-secondary)';
		this.autoFireBtn.textContent = summary.autoFire ? 'AUTO ON' : 'AUTO OFF';
		this.bombBtn.disabled = nukeBombs <= 0;
		this.bombBtn.textContent = `B · NUKE ×${nukeBombs}`;
		this.ultimateBtn.disabled = ultCd > 0.05;
		this.ultimateBtn.textContent = ultCd > 0.05 ? `X · ${Math.ceil(ultCd)}s` : 'X · ULT';

		this.bossWrap.classList.toggle('hidden', !summary.bossActive);
		this.bossWrap.classList.toggle('flex', summary.bossActive);
		if (summary.bossActive) {
			this.bossNameEl.textContent = summary.bossName;
			this.bossMetaEl.textContent =
				summary.bossTurretsTotal > 0
					? `P${summary.bossPhase}/${summary.bossMaxPhases} · ${summary.bossTurretsAlive}T`
					: `P${summary.bossPhase}/${summary.bossMaxPhases}`;
			this.bossFill.style.width = `${Math.max(0, Math.min(100, (summary.bossHp / Math.max(1, summary.bossMaxHp)) * 100))}%`;
			if (summary.bossMaxPhases === 3) {
				this.bossNotchA.style.left = '30%';
				this.bossNotchB.style.left = '65%';
				this.bossNotchB.classList.remove('hidden');
			} else {
				this.bossNotchA.style.left = '50%';
				this.bossNotchB.classList.add('hidden');
			}
		}
		const hasBanner = Boolean(summary.bannerTitle);
		this.bannerWrap.classList.toggle('hidden', !hasBanner);
		this.bannerWrap.classList.toggle('flex', hasBanner);
		if (hasBanner) {
			this.bannerKickerEl.textContent = summary.bannerKicker;
			this.bannerKickerEl.style.color = summary.bannerDanger ? '#d66970' : '#68c3c9';
			this.bannerTitleEl.textContent = summary.bannerTitle;
			this.bannerWrap.style.opacity =
				summary.bannerRemaining < 0.4 ? String(Math.max(0, summary.bannerRemaining / 0.4)) : '1';
		}
	}

	destroy(): void {
		this.lowHullVignette.remove();
		this.topBar.remove();
		this.bossWrap.remove();
		this.bannerWrap.remove();
		this.actionCluster.remove();
		this.powerupStrip.destroy();
		this.modals.destroy();
		this.hangar.destroy();
	}
}
