import {
	computePowerupScaling,
	getPermUpgradeCost,
	PERM_UPGRADE_ORDER,
	PERM_UPGRADES
} from '#lib/games/nebula-dash/game/armory-catalog.js';
import { PILOT_MAX_LEVEL, type PermUpgradeId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import type {
	EconomyUiState,
	RunRewardViewState
} from '#lib/games/nebula-dash/renderer/nebula-economy-bridge.js';
import { getLevelProgress } from '#lib/platform/progression/economy.js';

export interface NebulaArmoryCallbacks {
	readonly onBuyUpgrade: (id: PermUpgradeId) => void;
	readonly onClose: () => void;
}

interface ArmoryTrackRefs {
	readonly id: PermUpgradeId;
	readonly rankEl: HTMLSpanElement;
	readonly pips: HTMLSpanElement[];
	readonly btn: HTMLButtonElement;
}

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

export class NebulaArmoryModal {
	readonly overlay: HTMLDivElement;
	private readonly levelEl: HTMLSpanElement;
	private readonly xpTextEl: HTMLSpanElement;
	private readonly xpFillEl: HTMLDivElement;
	private readonly coinsEl: HTMLSpanElement;
	private readonly tierEl: HTMLSpanElement;
	private readonly errorEl: HTMLDivElement;
	private readonly tracks: ArmoryTrackRefs[] = [];
	private lastKey = '';

	constructor(host: HTMLElement | null, callbacks: NebulaArmoryCallbacks) {
		this.overlay = el(
			'div',
			host
				? 'absolute inset-0 z-40 hidden items-center justify-center bg-black/70 p-4 backdrop-blur-xs'
				: 'hidden w-full flex-col gap-4'
		);
		this.overlay.dataset.testid = 'nebula-armory-overlay';

		const panel = el(
			'div',
			host
				? 'flex max-h-[90vh] w-full max-w-3xl flex-col gap-4 overflow-y-auto border border-(--ka-border) bg-(--ka-surface) p-5 text-(--ka-ink) sm:p-6'
				: 'flex w-full flex-col gap-4 text-(--ka-ink)'
		);

		const header = el(
			'div',
			'flex flex-wrap items-start justify-between gap-3 border-b border-(--ka-border) pb-4'
		);
		const titleCol = el('div', 'space-y-1');
		titleCol.append(
			el(
				'p',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Permanent Fleet Engineering'
			),
			el('h2', 'text-xl font-semibold tracking-tight sm:text-2xl', 'Orbital Armory')
		);

		const closeBtn = el(
			'button',
			'border border-(--ka-border) bg-(--ka-subtle) px-3 py-1.5 text-xs font-semibold text-(--ka-ink) transition hover:border-(--ka-border-strong)',
			'Close'
		);
		closeBtn.type = 'button';
		closeBtn.dataset.testid = 'nebula-close-armory';
		closeBtn.addEventListener('click', () => {
			callbacks.onClose();
			closeBtn.blur();
		});
		header.append(titleCol, closeBtn);

		const statusRow = el(
			'div',
			'grid grid-cols-1 gap-3 border border-(--ka-border) bg-(--ka-subtle) p-3 sm:grid-cols-3'
		);
		const levelBox = el('div', 'space-y-1 sm:col-span-2');
		const levelTop = el('div', 'flex items-center justify-between text-xs');
		this.levelEl = el('span', 'font-semibold text-(--ka-ink)', 'Pilot Lv.1');
		this.xpTextEl = el('span', 'font-mono text-[11px] text-(--ka-ink-muted)', '0 / 180 XP');
		levelTop.append(this.levelEl, this.xpTextEl);
		const xpTrack = el('div', 'h-1.5 w-full overflow-hidden bg-(--ka-canvas)');
		this.xpFillEl = el('div', 'h-full bg-[#68c3c9] transition-[width] duration-150');
		this.xpFillEl.style.width = '0%';
		xpTrack.append(this.xpFillEl);
		levelBox.append(levelTop, xpTrack);

		const walletBox = el('div', 'flex items-center justify-between gap-3 sm:flex-col sm:items-end');
		this.coinsEl = el('span', 'font-mono text-sm font-semibold text-[#d49a4c]', '0 SHD');
		this.tierEl = el(
			'span',
			'border border-(--ka-border) bg-(--ka-canvas) px-2 py-0.5 font-mono text-[10px] font-semibold text-(--ka-ink-secondary)',
			'Power-Up Tier 1/5'
		);
		walletBox.append(this.coinsEl, this.tierEl);
		statusRow.append(levelBox, walletBox);

		this.errorEl = el(
			'div',
			'hidden border border-(--ka-warn-border) bg-(--ka-warn-bg) px-3 py-2 text-xs font-medium text-(--ka-warn-ink)'
		);
		this.errorEl.setAttribute('role', 'status');

		const list = el('div', 'grid grid-cols-1 gap-2 sm:grid-cols-2');
		for (const id of PERM_UPGRADE_ORDER) {
			list.append(this.createTrackRow(id, callbacks));
		}

		panel.append(header, statusRow, this.errorEl, list);
		this.overlay.append(panel);
		if (host) host.append(this.overlay);
	}

	private createTrackRow(id: PermUpgradeId, callbacks: NebulaArmoryCallbacks): HTMLDivElement {
		const spec = PERM_UPGRADES[id];
		const row = el(
			'div',
			'flex flex-col justify-between gap-2.5 border border-(--ka-border) bg-(--ka-canvas) p-3'
		);

		const top = el('div', 'flex items-start justify-between gap-2');
		const info = el('div', 'min-w-0 space-y-0.5');
		info.append(
			el('div', 'text-xs font-semibold text-(--ka-ink)', spec.name),
			el('p', 'text-[11px] leading-snug text-(--ka-ink-secondary)', spec.desc)
		);
		const rankEl = el(
			'span',
			'shrink-0 font-mono text-[11px] font-semibold text-(--ka-ink-muted)',
			`0/${spec.maxRank}`
		);
		top.append(info, rankEl);

		const bottom = el('div', 'flex items-center justify-between gap-2 pt-1');
		const pipsWrap = el('div', 'flex items-center gap-1');
		const pips: HTMLSpanElement[] = [];
		for (let i = 0; i < spec.maxRank; i += 1) {
			const pip = el('span', 'h-2 w-4 border border-(--ka-border) bg-(--ka-subtle)');
			pips.push(pip);
			pipsWrap.append(pip);
		}

		const btn = el(
			'button',
			'border border-(--ka-border-strong) bg-(--ka-cta-bg) px-3 py-1 text-[11px] font-semibold text-(--ka-cta-ink) transition hover:bg-(--ka-cta-hover) disabled:cursor-not-allowed disabled:opacity-45',
			`${spec.baseCost} SHD`
		);
		btn.type = 'button';
		btn.disabled = true;
		btn.dataset.testid = `nebula-armory-buy-${id}`;
		btn.addEventListener('click', () => {
			callbacks.onBuyUpgrade(id);
			btn.blur();
		});

		bottom.append(pipsWrap, btn);
		row.append(top, bottom);
		this.tracks.push({ id, rankEl, pips, btn });
		return row;
	}

	close(): void {
		this.overlay.classList.add('hidden');
		this.overlay.classList.remove('flex');
		this.lastKey = '';
	}

	sync(visible: boolean, save: NebulaSaveData, ui: EconomyUiState): void {
		this.overlay.classList.toggle('hidden', !visible);
		this.overlay.classList.toggle('flex', visible);
		if (!visible) {
			this.lastKey = '';
			return;
		}
		const econ = readNebulaEconomy(save);
		const key = `${econ.wallet.xp}|${econ.wallet.coins}|${PERM_UPGRADE_ORDER.map((id) => econ.permUpgrades[id]).join(',')}|${ui.purchasePending}|${ui.error ?? ''}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		const prog = getLevelProgress(econ.wallet.xp, PILOT_MAX_LEVEL);
		const scaling = computePowerupScaling(econ.wallet.level);
		this.levelEl.textContent = `Pilot Lv.${prog.level}`;
		this.xpTextEl.textContent = prog.isMaxLevel
			? `${prog.currentXp.toLocaleString()} XP · MAX`
			: `${(prog.currentXp - prog.levelStartXp).toLocaleString()} / ${(prog.nextLevelXp - prog.levelStartXp).toLocaleString()} XP`;
		this.xpFillEl.style.width = `${Math.round(prog.progress * 100)}%`;
		this.coinsEl.textContent = `${econ.wallet.coins.toLocaleString()} SHD`;
		this.tierEl.textContent = `Power-Up Tier ${scaling.tier}/5`;

		this.errorEl.textContent = ui.error ?? '';
		this.errorEl.classList.toggle('hidden', !ui.error);

		for (const track of this.tracks) {
			const spec = PERM_UPGRADES[track.id];
			const rank = econ.permUpgrades[track.id];
			const maxed = rank >= spec.maxRank;
			const cost = getPermUpgradeCost(track.id, rank);
			track.rankEl.textContent = `${rank}/${spec.maxRank}`;
			for (let i = 0; i < track.pips.length; i += 1) {
				track.pips[i].style.backgroundColor = i < rank ? '#68c3c9' : '';
				track.pips[i].style.borderColor = i < rank ? '#68c3c9' : '';
			}
			track.btn.disabled = ui.purchasePending || maxed || econ.wallet.coins < cost;
			track.btn.textContent = ui.purchasePending ? 'Wait...' : maxed ? 'MAX' : `${cost} SHD`;
		}
	}

	destroy(): void {
		this.overlay.remove();
	}
}

export function renderNebulaRewardRecap(
	container: HTMLDivElement,
	walletXp: number,
	rewardView: RunRewardViewState
): void {
	container.replaceChildren();
	const rw = rewardView.summary;
	const top = el('div', 'flex flex-wrap items-center justify-between gap-2');
	if (rw) {
		const gains = el('div', 'flex items-center gap-2.5 font-mono font-semibold');
		gains.append(
			el('span', 'text-[#68c3c9]', `+${rw.xpEarned} XP`),
			el('span', 'text-[#d49a4c]', `+${rw.coinsEarned} SHD`)
		);
		top.append(gains);
		if (rw.leveledUp) {
			top.append(
				el(
					'span',
					'border border-(--ka-sage-border) bg-(--ka-sage-bg) px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-(--ka-sage-ink) uppercase',
					`LEVEL UP! Lv.${rw.newLevel}`
				)
			);
		}
	} else {
		const statusText =
			rewardView.status === 'pending'
				? 'Syncing Pilot XP & Shards...'
				: rewardView.status === 'queued'
					? 'Queued — Shards sync when online'
					: rewardView.status === 'below_minimum'
						? 'Ranked sortie minimum not met (50+ score, 10s+)'
						: 'Sortie complete';
		top.append(el('span', 'text-(--ka-ink-secondary)', statusText));
	}

	const prog = getLevelProgress(rw ? rw.wallet.xp : walletXp, PILOT_MAX_LEVEL);
	const barHead = el('div', 'flex items-center justify-between text-[11px]');
	barHead.append(
		el('span', 'font-semibold text-(--ka-ink)', `Pilot Lv.${prog.level}`),
		el(
			'span',
			'font-mono text-(--ka-ink-muted)',
			prog.isMaxLevel
				? 'MAX'
				: `${prog.currentXp - prog.levelStartXp}/${prog.nextLevelXp - prog.levelStartXp} XP`
		)
	);
	const track = el('div', 'h-1.5 w-full overflow-hidden bg-(--ka-canvas)');
	const fill = el('div', 'h-full bg-[#68c3c9]');
	fill.style.width = `${Math.round(prog.progress * 100)}%`;
	track.append(fill);
	container.append(top, barHead, track);

	if (rw && rw.unlockedMilestones.length > 0) {
		const chips = el('div', 'flex flex-wrap gap-1 pt-0.5');
		for (const item of rw.unlockedMilestones) {
			chips.append(
				el(
					'span',
					'border border-(--ka-border) bg-(--ka-canvas) px-1.5 py-0.5 text-[10px] font-medium text-(--ka-ink-secondary)',
					item
				)
			);
		}
		container.append(chips);
	}
}

export interface NebulaResultOverlayRefs {
	readonly overlay: HTMLDivElement;
	readonly kicker: HTMLParagraphElement;
	readonly title: HTMLHeadingElement;
	readonly score: HTMLSpanElement;
	readonly medal: HTMLSpanElement;
	readonly stats: HTMLDivElement;
	readonly rewardRecap: HTMLDivElement;
	readonly endlessBtn: HTMLButtonElement;
}

export function buildNebulaResultOverlay(callbacks: {
	readonly onContinueEndless: () => void;
	readonly onRestart: () => void;
	readonly onMainMenu: () => void;
}): NebulaResultOverlayRefs {
	const mkBtn = (cls: string, text: string, testId: string | null, onClick: () => void) => {
		const btn = el('button', cls, text);
		btn.type = 'button';
		if (testId) btn.dataset.testid = testId;
		btn.addEventListener('click', () => {
			onClick();
			btn.blur();
		});
		return btn;
	};
	const overlay = el(
		'div',
		'absolute inset-0 z-30 hidden items-center justify-center bg-black/68 p-4 backdrop-blur-xs'
	);
	overlay.dataset.testid = 'nebula-result-overlay';
	const resCard = el(
		'div',
		'flex max-h-[90vh] w-full max-w-md flex-col gap-3.5 overflow-y-auto border border-(--ka-border) bg-(--ka-surface) p-5 text-(--ka-ink) sm:p-6'
	);
	const resHead = el('div', 'space-y-1 border-b border-(--ka-border) pb-3');
	const kicker = el(
		'p',
		'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-secondary) uppercase',
		''
	);
	const title = el('h2', 'text-2xl font-semibold tracking-tight', '');
	resHead.append(kicker, title);

	const scoreRow = el('div', 'flex items-baseline justify-between gap-3');
	const score = el('span', 'font-mono text-3xl font-semibold tracking-tight', '0');
	const medal = el(
		'span',
		'border border-(--ka-border) bg-(--ka-subtle) px-2.5 py-1 text-[11px] font-semibold tracking-wider uppercase',
		'NONE'
	);
	scoreRow.append(score, medal);
	const stats = el('div', 'grid grid-cols-2 gap-2 border-y border-(--ka-border) py-2.5 text-xs');
	const rewardRecap = el(
		'div',
		'flex flex-col gap-2 border border-(--ka-border) bg-(--ka-subtle) p-3 text-xs'
	);
	rewardRecap.dataset.testid = 'nebula-reward-recap';

	const resActions = el('div', 'flex flex-wrap gap-2.5');
	const endlessBtn = mkBtn(
		'hidden flex-1 border border-[#136f75] bg-[#136f75] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0f595e]',
		'Continue Endless',
		'nebula-endless-btn',
		callbacks.onContinueEndless
	);
	const retryBtn = mkBtn(
		'flex-1 border border-(--ka-border-strong) bg-(--ka-cta-bg) px-4 py-2 text-sm font-semibold text-(--ka-cta-ink) hover:bg-(--ka-cta-hover)',
		'Deploy Again',
		'nebula-retry-btn',
		callbacks.onRestart
	);
	const menuBtn = mkBtn(
		'border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-sm font-medium hover:border-(--ka-border-strong)',
		'Menu',
		null,
		callbacks.onMainMenu
	);
	resActions.append(endlessBtn, retryBtn, menuBtn);
	resCard.append(resHead, scoreRow, stats, rewardRecap, resActions);
	overlay.append(resCard);
	return { overlay, kicker, title, score, medal, stats, rewardRecap, endlessBtn };
}
