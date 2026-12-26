import { computePowerupScaling } from '#lib/games/nebula-dash/game/armory-catalog.js';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '#lib/games/nebula-dash/game/catalog.js';
import { formatDailyLabel } from '#lib/games/nebula-dash/game/engine-spawn.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import { PILOT_MAX_LEVEL, type FleetShipId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import { evaluateNebulaMedal } from '#lib/games/nebula-dash/game/rules.js';
import type { DifficultyId, NebulaPhase, PlayerState } from '#lib/games/nebula-dash/game/types.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import {
	buildNebulaResultOverlay,
	NebulaArmoryModal,
	renderNebulaRewardRecap
} from '#lib/games/nebula-dash/renderer/nebula-armory-modal.js';
import type {
	EconomyUiState,
	RunRewardViewState
} from '#lib/games/nebula-dash/renderer/nebula-economy-bridge.js';
import { NebulaFleetPanel } from '#lib/games/nebula-dash/renderer/nebula-fleet-panel.js';
import { NebulaPauseModal } from '#lib/games/nebula-dash/renderer/nebula-pause-modal.js';
import { getLevelProgress } from '#lib/platform/progression/economy.js';

export interface NebulaModalCallbacks {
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
}

function node<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	el.className = className;
	if (text !== undefined) el.textContent = text;
	return el;
}

function mkBtn(
	className: string,
	text: string,
	testId: string | null,
	onClick: () => void
): HTMLButtonElement {
	const btn = node('button', className, text);
	btn.type = 'button';
	if (testId) btn.dataset.testid = testId;
	btn.addEventListener('click', () => {
		onClick();
		btn.blur();
	});
	return btn;
}

export class NebulaModals {
	readonly menuOverlay: HTMLDivElement;
	private readonly pauseModal: NebulaPauseModal;
	private readonly fleetPanel: NebulaFleetPanel;
	private readonly armoryModal: NebulaArmoryModal;
	readonly resultOverlay: HTMLDivElement;

	private selectedFleetShip: FleetShipId = 'mk1_viper';
	private selectedDiff: DifficultyId = 'ace';
	private dailyMode = false;
	private bossRush = false;
	private activeTab: 'hangar' | 'armory' = 'hangar';
	private hangarTabBtn!: HTMLButtonElement;
	private armoryTabBtn!: HTMLButtonElement;

	private pilotLevelEl!: HTMLSpanElement;
	private pilotXpTextEl!: HTMLSpanElement;
	private pilotXpFillEl!: HTMLDivElement;
	private pilotCoinsEl!: HTMLSpanElement;
	private pilotLifetimeEl!: HTMLSpanElement;
	private pilotTierEl!: HTMLSpanElement;
	private dailyBtn!: HTMLButtonElement;
	private bossRushBtn!: HTMLButtonElement;
	private readonly diffBtns: Map<DifficultyId, HTMLButtonElement> = new Map();
	private readonly diffBestEls: Map<DifficultyId, HTMLSpanElement> = new Map();

	private resultKicker!: HTMLParagraphElement;
	private resultTitle!: HTMLHeadingElement;
	private resultScore!: HTMLSpanElement;
	private resultMedal!: HTMLSpanElement;
	private resultStats!: HTMLDivElement;
	private rewardRecapEl!: HTMLDivElement;
	private endlessBtn!: HTMLButtonElement;
	private lastResultKey = '';
	private lastMenuHeaderKey = '';
	private latestSave: NebulaSaveData | null = null;
	private latestEconomyUi: EconomyUiState = { purchasePending: false, error: null };

	constructor(host: HTMLElement, callbacks: NebulaModalCallbacks) {
		this.menuOverlay = node(
			'div',
			'nd-scope absolute inset-0 z-30 flex items-center justify-center p-2 sm:p-3'
		);
		this.menuOverlay.style.backgroundColor = 'var(--nd-bg)';
		this.menuOverlay.dataset.testid = 'nebula-menu-overlay';

		// Pinned 3-row viewport shell: Header | Scroll-Safe Body | Always-Visible Footer
		const menuCard = node('div', 'nd-shell');
		const body = node('div', 'nd-body px-3.5 py-3 sm:px-5');

		this.fleetPanel = new NebulaFleetPanel({
			onSelectShip: (id) => {
				this.selectedFleetShip = id;
				callbacks.onSelectShip(id);
			},
			onToggleBay: callbacks.onToggleBay,
			onSelectOrdnance: callbacks.onSelectOrdnance,
			onSelectSkin: callbacks.onSelectSkin,
			onPurchase: callbacks.onPurchase
		});
		this.armoryModal = new NebulaArmoryModal(null, {
			onBuyUpgrade: (id) => callbacks.onPurchase('upgrade', id),
			onClose: () => this.switchTab('hangar')
		});
		body.append(this.fleetPanel.root, this.armoryModal.overlay);

		menuCard.append(this.buildMenuHeader(), body, this.buildMenuFooter(callbacks));
		this.menuOverlay.append(menuCard);
		host.append(this.menuOverlay);

		this.pauseModal = new NebulaPauseModal(host, {
			onResume: callbacks.onResume,
			onRestart: callbacks.onRestart,
			onMainMenu: callbacks.onMainMenu
		});
		const res = buildNebulaResultOverlay(callbacks);
		this.resultOverlay = res.overlay;
		this.resultKicker = res.kicker;
		this.resultTitle = res.title;
		this.resultScore = res.score;
		this.resultMedal = res.medal;
		this.resultStats = res.stats;
		this.rewardRecapEl = res.rewardRecap;
		this.endlessBtn = res.endlessBtn;
		host.append(this.resultOverlay);
		this.refreshSelectionStyles();
	}

	private switchTab(tab: 'hangar' | 'armory'): void {
		this.activeTab = tab;
		this.fleetPanel.root.classList.toggle('hidden', tab !== 'hangar');
		this.armoryModal.overlay.classList.toggle('hidden', tab !== 'armory');
		this.hangarTabBtn.classList.toggle('nd-tab-active', tab === 'hangar');
		this.armoryTabBtn.classList.toggle('nd-tab-active', tab === 'armory');
		if (this.latestSave) {
			this.armoryModal.sync(tab === 'armory', this.latestSave, this.latestEconomyUi);
		}
	}

	private buildMenuHeader(): HTMLDivElement {
		const header = node(
			'div',
			'nd-header flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-5'
		);
		const leftGroup = node('div', 'flex flex-wrap items-center gap-3');
		const titleWrap = node('div', 'space-y-0.5');
		const kicker = node(
			'p',
			'font-mono text-[9px] font-semibold tracking-widest uppercase',
			'Nebula Dash // Fleet Command'
		);
		kicker.style.color = 'var(--nd-cyan)';
		titleWrap.append(
			kicker,
			node('h1', 'text-lg font-semibold tracking-tight sm:text-xl', 'Command Hangar')
		);

		const tabRow = node('div', 'flex items-center gap-1');
		this.hangarTabBtn = mkBtn(
			'nd-tab nd-tab-active px-2.5 py-1 font-mono text-[11px] font-semibold',
			'Hangar & Fleet',
			'nebula-tab-hangar',
			() => this.switchTab('hangar')
		);
		this.armoryTabBtn = mkBtn(
			'nd-tab px-2.5 py-1 font-mono text-[11px] font-semibold',
			'Orbital Armory (7)',
			'nebula-open-armory',
			() => this.switchTab('armory')
		);
		tabRow.append(this.hangarTabBtn, this.armoryTabBtn);
		leftGroup.append(titleWrap, tabRow);

		// Prominent Pilot + Total/Available SHD Wallet Telemetry
		const walletWrap = node('div', 'flex flex-wrap items-center gap-2.5');
		const xpCol = node('div', 'min-w-28 space-y-1');
		const xpRow = node('div', 'flex items-center justify-between gap-2 text-[10px]');
		this.pilotLevelEl = node('span', 'font-semibold', 'Pilot Lv.1');
		this.pilotXpTextEl = node('span', 'font-mono text-[9px]', '0/180 XP');
		this.pilotXpTextEl.style.color = 'var(--nd-muted)';
		xpRow.append(this.pilotLevelEl, this.pilotXpTextEl);
		const xpTrack = node('div', 'nd-track h-1.5 w-full');
		this.pilotXpFillEl = node('div', 'h-full');
		this.pilotXpFillEl.style.backgroundColor = 'var(--nd-cyan)';
		this.pilotXpFillEl.style.width = '0%';
		xpTrack.append(this.pilotXpFillEl);
		this.pilotTierEl = node('span', 'block font-mono text-[9px]', 'PU Tier 1/5');
		this.pilotTierEl.style.color = 'var(--nd-muted)';
		xpCol.append(xpRow, xpTrack, this.pilotTierEl);

		const shardPill = node('div', 'nd-shard-pill flex flex-col items-end px-3 py-1');
		this.pilotCoinsEl = node('span', 'font-mono text-sm leading-tight font-semibold', '◈ 0 SHD');
		this.pilotLifetimeEl = node(
			'span',
			'font-mono text-[9px] leading-tight uppercase',
			'TOTAL 0 SHD'
		);
		this.pilotLifetimeEl.style.opacity = '0.82';
		shardPill.append(this.pilotCoinsEl, this.pilotLifetimeEl);

		walletWrap.append(xpCol, shardPill);
		header.append(leftGroup, walletWrap);
		return header;
	}

	private buildMenuFooter(callbacks: NebulaModalCallbacks): HTMLDivElement {
		const footer = node(
			'div',
			'nd-footer flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5'
		);

		// Compact inline Difficulty selector right inside the always-visible pinned footer
		const diffRow = node('div', 'flex flex-wrap items-center gap-1.5');
		for (const id of DIFFICULTY_ORDER) {
			const spec = DIFFICULTIES[id];
			const btn = mkBtn(
				'nd-btn flex items-center gap-2 px-2.5 py-1.5 text-left text-[11px]',
				'',
				`nebula-diff-${id}`,
				() => {
					this.selectedDiff = id;
					this.refreshSelectionStyles();
				}
			);
			const bestEl = node('span', 'font-mono text-[9px]', '0');
			bestEl.style.color = 'var(--nd-muted)';
			btn.append(node('span', 'font-semibold', spec.label), bestEl);
			this.diffBtns.set(id, btn);
			this.diffBestEls.set(id, bestEl);
			diffRow.append(btn);
		}

		const actionWrap = node('div', 'flex flex-wrap items-center gap-1.5');
		this.dailyBtn = mkBtn(
			'nd-btn px-2.5 py-1.5 font-mono text-[11px] font-semibold',
			`Daily · ${formatDailyLabel()}`,
			'nebula-daily-toggle',
			() => {
				this.dailyMode = !this.dailyMode;
				if (this.dailyMode) this.bossRush = false;
				this.refreshModeButtons();
			}
		);
		this.dailyBtn.dataset.active = 'false';
		this.bossRushBtn = mkBtn(
			'nd-btn px-2.5 py-1.5 font-mono text-[11px] font-semibold',
			'Boss Rush',
			'nebula-boss-rush-toggle',
			() => {
				this.bossRush = !this.bossRush;
				if (this.bossRush) this.dailyMode = false;
				this.refreshModeButtons();
			}
		);
		this.bossRushBtn.dataset.active = 'false';
		const deployBtn = mkBtn(
			'nd-btn-primary px-5 py-1.5 font-mono text-xs font-semibold tracking-wider uppercase',
			'Deploy Sortie',
			'nebula-deploy-btn',
			() => {
				this.activeTab = 'hangar';
				callbacks.onDeploy(
					this.selectedDiff,
					this.selectedFleetShip,
					this.dailyMode,
					this.bossRush
				);
			}
		);
		actionWrap.append(this.dailyBtn, this.bossRushBtn, deployBtn);
		footer.append(diffRow, actionWrap);
		return footer;
	}

	getSelection(): {
		difficulty: DifficultyId;
		fleetShip: FleetShipId;
		dailyMode: boolean;
		bossRush: boolean;
	} {
		return {
			difficulty: this.selectedDiff,
			fleetShip: this.selectedFleetShip,
			dailyMode: this.dailyMode,
			bossRush: this.bossRush
		};
	}

	setSelection(difficulty: DifficultyId, fleetShip: FleetShipId): void {
		this.selectedDiff = difficulty;
		this.selectedFleetShip = fleetShip;
		this.refreshSelectionStyles();
	}

	private refreshModeButtons(): void {
		this.dailyBtn.dataset.active = this.dailyMode ? 'true' : 'false';
		this.dailyBtn.style.borderColor = this.dailyMode ? 'var(--nd-cyan)' : '';
		this.dailyBtn.style.color = this.dailyMode ? 'var(--nd-cyan)' : '';
		this.bossRushBtn.dataset.active = this.bossRush ? 'true' : 'false';
		this.bossRushBtn.style.borderColor = this.bossRush ? 'var(--nd-red)' : '';
		this.bossRushBtn.style.color = this.bossRush ? 'var(--nd-red)' : '';
	}

	private refreshSelectionStyles(): void {
		for (const [id, btn] of this.diffBtns.entries()) {
			const active = id === this.selectedDiff;
			btn.style.borderColor = active ? 'var(--nd-cyan)' : '';
			btn.style.backgroundColor = active ? 'var(--nd-cyan-dim)' : '';
			btn.dataset.selected = active ? 'true' : 'false';
		}
		this.refreshModeButtons();
	}

	sync(
		phase: NebulaPhase,
		summary: NebulaRunSummary,
		player: PlayerState,
		save: NebulaSaveData,
		rewardView: RunRewardViewState,
		economyUi: EconomyUiState
	): void {
		this.latestSave = save;
		this.latestEconomyUi = economyUi;
		const isMenu = phase === 'menu';
		const isPaused = phase === 'paused';
		const isResult = phase === 'gameover' || phase === 'victory';
		if (!isMenu && this.activeTab !== 'hangar') this.switchTab('hangar');

		this.menuOverlay.classList.toggle('hidden', !isMenu);
		this.menuOverlay.classList.toggle('flex', isMenu);
		this.fleetPanel.root.classList.toggle('hidden', this.activeTab !== 'hangar');
		this.armoryModal.sync(isMenu && this.activeTab === 'armory', save, economyUi);
		this.pauseModal.sync(isPaused, summary, player);
		this.resultOverlay.classList.toggle('hidden', !isResult);
		this.resultOverlay.classList.toggle('flex', isResult);

		if (isPaused) return;
		if (isMenu) {
			this.syncMenu(save, economyUi);
			return;
		}
		if (!isResult) {
			this.lastResultKey = '';
			return;
		}
		this.syncResultOverlay(phase, summary, save, rewardView);
	}

	private syncMenu(save: NebulaSaveData, economyUi: EconomyUiState): void {
		const econ = readNebulaEconomy(save);
		if (!econ.unlockedShips.includes(this.selectedFleetShip)) {
			this.selectedFleetShip = econ.selectedFleetShip;
		}
		const headerKey = `${econ.wallet.xp}|${econ.wallet.coins}|${econ.wallet.lifetimeCoins}|${DIFFICULTY_ORDER.map((id) => `${save.records[id].bestScore}:${save.records[id].bestRank ?? ''}`).join(',')}`;
		if (headerKey !== this.lastMenuHeaderKey) {
			this.lastMenuHeaderKey = headerKey;
			const prog = getLevelProgress(econ.wallet.xp, PILOT_MAX_LEVEL);
			const scaling = computePowerupScaling(econ.wallet.level);
			this.pilotLevelEl.textContent = `Pilot Lv.${prog.level}`;
			this.pilotXpTextEl.textContent = prog.isMaxLevel
				? 'MAX'
				: `${prog.currentXp - prog.levelStartXp}/${prog.nextLevelXp - prog.levelStartXp} XP`;
			this.pilotXpFillEl.style.width = `${Math.round(prog.progress * 100)}%`;
			this.pilotCoinsEl.textContent = `◈ ${econ.wallet.coins.toLocaleString()} SHD`;
			const totalEarned = Math.max(econ.wallet.coins, econ.wallet.lifetimeCoins);
			this.pilotLifetimeEl.textContent = `TOTAL ${totalEarned.toLocaleString()} SHD`;
			this.pilotTierEl.textContent = `PU Tier ${scaling.tier}/5`;
			for (const id of DIFFICULTY_ORDER) {
				const bestEl = this.diffBestEls.get(id);
				const rec = save.records[id];
				if (bestEl) {
					bestEl.textContent = rec.bestRank
						? `${rec.bestScore.toLocaleString()} · ${rec.bestRank}`
						: `${rec.bestScore.toLocaleString()}`;
				}
			}
		}
		this.fleetPanel.sync(save, this.selectedFleetShip, economyUi);
	}

	private syncResultOverlay(
		phase: NebulaPhase,
		summary: NebulaRunSummary,
		save: NebulaSaveData,
		rewardView: RunRewardViewState
	): void {
		const rw = rewardView.summary;
		const econ = readNebulaEconomy(save);
		const crystals = summary.starCrystalsCollected ?? 0;
		const milestones = rw?.unlockedMilestones.join(',') ?? '';
		const key = `${phase}|${summary.score}|${summary.kills}|${summary.bossesDefeated}|${summary.bossRush}|${crystals}|${rewardView.status}|${rw?.xpEarned ?? 0}|${rw?.coinsEarned ?? 0}|${rw?.leveledUp ?? false}|${econ.wallet.xp}|${econ.wallet.coins}|${milestones}`;
		if (key === this.lastResultKey) return;
		this.lastResultKey = key;

		const isWin = phase === 'victory';
		const modePrefix = summary.bossRush ? 'Boss Rush' : DIFFICULTIES[summary.difficulty].label;
		this.resultKicker.textContent = isWin
			? `${modePrefix} · ${summary.bossRush ? 'Gauntlet Cleared' : 'Campaign Cleared'}`
			: `${modePrefix} · ${summary.bossRush ? 'Encounter' : 'Sector'} ${summary.sectorNum}`;
		this.resultTitle.textContent = isWin ? 'Singularity Neutralized' : 'Signal Lost';
		this.resultScore.textContent = summary.score.toLocaleString();
		this.resultMedal.textContent = evaluateNebulaMedal(
			summary.score,
			summary.difficulty
		).toUpperCase();
		this.endlessBtn.classList.toggle('hidden', !isWin || summary.bossRush);

		this.resultStats.replaceChildren();
		const rows: [string, string][] = [
			['Rank Grade', summary.rankGrade ?? 'C'],
			['Accuracy', `${summary.accuracyPct ?? 0}%`],
			['Kills', String(summary.kills)],
			['Bosses', String(summary.bossesDefeated)],
			['Max Combo', `×${summary.maxCombo.toFixed(1)}`],
			['Aether Shards', `${crystals} (${summary.bankedCrystals ?? 0} Banked)`]
		];
		for (const [label, val] of rows) {
			const cell = node('div', 'flex items-center justify-between gap-2');
			const lbl = node('span', '', label);
			lbl.style.color = 'var(--nd-muted)';
			cell.append(lbl, node('span', 'font-mono font-semibold', val));
			this.resultStats.append(cell);
		}
		renderNebulaRewardRecap(this.rewardRecapEl, econ.wallet.xp, rewardView);
	}

	destroy(): void {
		this.menuOverlay.remove();
		this.armoryModal.destroy();
		this.pauseModal.destroy();
		this.resultOverlay.remove();
	}
}
