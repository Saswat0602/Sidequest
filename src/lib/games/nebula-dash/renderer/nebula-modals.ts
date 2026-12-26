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
	private armoryOpen = false;

	private pilotLevelEl!: HTMLSpanElement;
	private pilotXpTextEl!: HTMLSpanElement;
	private pilotXpFillEl!: HTMLDivElement;
	private pilotCoinsEl!: HTMLSpanElement;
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
			'absolute inset-0 z-30 flex items-center justify-center bg-black/62 p-3 backdrop-blur-xs sm:p-4'
		);
		this.menuOverlay.dataset.testid = 'nebula-menu-overlay';
		const menuCard = node(
			'div',
			'flex max-h-[92vh] w-full max-w-4xl flex-col gap-4 overflow-x-hidden overflow-y-auto border border-(--ka-border) bg-(--ka-surface)/96 p-4 text-(--ka-ink) sm:p-6'
		);
		this.fleetPanel = new NebulaFleetPanel({
			onSelectShip: (id) => {
				this.selectedFleetShip = id;
				callbacks.onSelectShip(id);
			},
			onToggleBay: callbacks.onToggleBay,
			onSelectSkin: callbacks.onSelectSkin,
			onPurchase: callbacks.onPurchase
		});
		menuCard.append(
			this.buildMenuHeader(),
			this.fleetPanel.root,
			this.buildDifficultySection(),
			this.buildMenuFooter(callbacks)
		);
		this.menuOverlay.append(menuCard);
		host.append(this.menuOverlay);

		this.armoryModal = new NebulaArmoryModal(host, {
			onBuyUpgrade: (id) => callbacks.onPurchase('upgrade', id),
			onClose: () => {
				this.armoryOpen = false;
				if (this.latestSave) this.armoryModal.sync(false, this.latestSave, this.latestEconomyUi);
				else this.armoryModal.close();
			}
		});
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

	private buildMenuHeader(): HTMLDivElement {
		const header = node(
			'div',
			'flex flex-wrap items-start justify-between gap-3 border-b border-(--ka-border) pb-3.5'
		);
		const titleWrap = node('div', 'space-y-1');
		titleWrap.append(
			node(
				'p',
				'text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-secondary) uppercase',
				'Side Quest · Tactical Bullet-Hell'
			),
			node('h1', 'text-2xl font-semibold tracking-tight sm:text-3xl', 'Nebula Dash')
		);
		const walletWrap = node(
			'div',
			'flex flex-wrap items-center gap-3 border border-(--ka-border) bg-(--ka-subtle) px-3 py-2'
		);
		const xpCol = node('div', 'min-w-[136px] space-y-1');
		const xpRow = node('div', 'flex items-center justify-between gap-2 text-xs');
		this.pilotLevelEl = node('span', 'font-semibold text-(--ka-ink)', 'Lv.1');
		this.pilotXpTextEl = node('span', 'font-mono text-[10px] text-(--ka-ink-muted)', '0/180 XP');
		xpRow.append(this.pilotLevelEl, this.pilotXpTextEl);
		const xpTrack = node('div', 'h-1.5 w-full overflow-hidden bg-(--ka-canvas)');
		this.pilotXpFillEl = node('div', 'h-full bg-[#68c3c9] transition-[width] duration-150');
		this.pilotXpFillEl.style.width = '0%';
		xpTrack.append(this.pilotXpFillEl);
		xpCol.append(xpRow, xpTrack);

		const crCol = node('div', 'flex flex-col items-end gap-0.5');
		this.pilotCoinsEl = node('span', 'font-mono text-xs font-semibold text-[#d49a4c]', '0 SHD');
		this.pilotTierEl = node('span', 'font-mono text-[10px] text-(--ka-ink-muted)', 'PU Tier 1');
		crCol.append(this.pilotCoinsEl, this.pilotTierEl);

		const armoryBtn = mkBtn(
			'border border-(--ka-border-strong) bg-(--ka-canvas) px-3 py-1.5 text-xs font-semibold text-(--ka-ink) transition hover:border-[#68c3c9]',
			'Armory',
			'nebula-open-armory',
			() => {
				this.armoryOpen = true;
				if (this.latestSave) {
					this.armoryModal.sync(true, this.latestSave, this.latestEconomyUi);
				} else {
					this.armoryModal.overlay.classList.remove('hidden');
					this.armoryModal.overlay.classList.add('flex');
				}
			}
		);
		walletWrap.append(xpCol, crCol, armoryBtn);
		header.append(titleWrap, walletWrap);
		return header;
	}

	private buildDifficultySection(): HTMLElement {
		const diffSection = node('section', 'space-y-1.5 border-t border-(--ka-border) pt-3');
		diffSection.append(
			node(
				'h2',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Difficulty'
			)
		);
		const diffGrid = node('div', 'grid grid-cols-1 gap-2 sm:grid-cols-3');
		for (const id of DIFFICULTY_ORDER) {
			const spec = DIFFICULTIES[id];
			const btn = mkBtn(
				'flex flex-col items-start gap-1 border border-(--ka-border) bg-(--ka-subtle) p-2.5 text-left transition hover:border-(--ka-border-strong)',
				'',
				`nebula-diff-${id}`,
				() => {
					this.selectedDiff = id;
					this.refreshSelectionStyles();
				}
			);
			const top = node('div', 'flex w-full items-center justify-between gap-2');
			const bestEl = node('span', 'font-mono text-[10px] text-(--ka-ink-muted)', 'Best 0');
			top.append(node('span', 'text-xs font-semibold', spec.label), bestEl);
			btn.append(top, node('p', 'text-[11px] leading-snug text-(--ka-ink-secondary)', spec.desc));
			this.diffBtns.set(id, btn);
			this.diffBestEls.set(id, bestEl);
			diffGrid.append(btn);
		}
		diffSection.append(diffGrid);
		return diffSection;
	}

	private buildMenuFooter(callbacks: NebulaModalCallbacks): HTMLDivElement {
		const footer = node(
			'div',
			'flex flex-wrap items-center justify-between gap-3 border-t border-(--ka-border) pt-3'
		);
		footer.append(
			node(
				'p',
				'text-[11px] text-(--ka-ink-muted)',
				'WASD/Drag · Space Dash · E EMP · B Nuke · X Ult · 1-3/Q Swap · T Auto'
			)
		);
		const actionWrap = node('div', 'flex flex-wrap items-center gap-2');
		this.dailyBtn = mkBtn(
			'border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-xs font-semibold text-(--ka-ink-secondary) transition hover:border-(--ka-border-strong)',
			`Daily Op · ${formatDailyLabel()}`,
			'nebula-daily-toggle',
			() => {
				this.dailyMode = !this.dailyMode;
				if (this.dailyMode) this.bossRush = false;
				this.refreshModeButtons();
			}
		);
		this.dailyBtn.dataset.active = 'false';
		this.bossRushBtn = mkBtn(
			'border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-xs font-semibold text-(--ka-ink-secondary) transition hover:border-(--ka-border-strong)',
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
			'border border-[#136f75] bg-[#136f75] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#0f595e]',
			'Deploy',
			'nebula-deploy-btn',
			() => {
				this.armoryOpen = false;
				callbacks.onDeploy(
					this.selectedDiff,
					this.selectedFleetShip,
					this.dailyMode,
					this.bossRush
				);
			}
		);
		actionWrap.append(this.dailyBtn, this.bossRushBtn, deployBtn);
		footer.append(actionWrap);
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
		this.dailyBtn.style.borderColor = this.dailyMode ? '#68c3c9' : '';
		this.dailyBtn.style.color = this.dailyMode ? '#68c3c9' : '';
		this.bossRushBtn.dataset.active = this.bossRush ? 'true' : 'false';
		this.bossRushBtn.style.borderColor = this.bossRush ? '#d66970' : '';
		this.bossRushBtn.style.color = this.bossRush ? '#d66970' : '';
	}

	private refreshSelectionStyles(): void {
		for (const [id, btn] of this.diffBtns.entries()) {
			const active = id === this.selectedDiff;
			btn.style.borderColor = active ? '#68c3c9' : '';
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
		if (!isMenu) this.armoryOpen = false;

		this.menuOverlay.classList.toggle('hidden', !isMenu);
		this.menuOverlay.classList.toggle('flex', isMenu);
		this.armoryModal.sync(isMenu && this.armoryOpen, save, economyUi);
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
		const headerKey = `${econ.wallet.xp}|${econ.wallet.coins}|${DIFFICULTY_ORDER.map((id) => save.records[id].bestScore).join(',')}`;
		if (headerKey !== this.lastMenuHeaderKey) {
			this.lastMenuHeaderKey = headerKey;
			const prog = getLevelProgress(econ.wallet.xp, PILOT_MAX_LEVEL);
			const scaling = computePowerupScaling(econ.wallet.level);
			this.pilotLevelEl.textContent = `Pilot Lv.${prog.level}`;
			this.pilotXpTextEl.textContent = prog.isMaxLevel
				? 'MAX'
				: `${prog.currentXp - prog.levelStartXp}/${prog.nextLevelXp - prog.levelStartXp} XP`;
			this.pilotXpFillEl.style.width = `${Math.round(prog.progress * 100)}%`;
			this.pilotCoinsEl.textContent = `${econ.wallet.coins.toLocaleString()} SHD`;
			this.pilotTierEl.textContent = `PU Tier ${scaling.tier}`;
			for (const id of DIFFICULTY_ORDER) {
				const el = this.diffBestEls.get(id);
				if (el) el.textContent = `Best ${save.records[id].bestScore.toLocaleString()}`;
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
			['Kills', String(summary.kills)],
			['Bosses', String(summary.bossesDefeated)],
			['Max Combo', `×${summary.maxCombo.toFixed(1)}`],
			['Star Crystals', String(crystals)]
		];
		for (const [label, val] of rows) {
			const cell = node('div', 'flex items-center justify-between gap-2');
			cell.append(
				node('span', 'text-(--ka-ink-muted)', label),
				node('span', 'font-mono font-semibold', val)
			);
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
