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
	private readonly isInline: boolean;
	private readonly levelEl: HTMLSpanElement | null = null;
	private readonly xpTextEl: HTMLSpanElement | null = null;
	private readonly xpFillEl: HTMLDivElement | null = null;
	private readonly coinsEl: HTMLSpanElement | null = null;
	private readonly tierEl: HTMLSpanElement | null = null;
	private readonly summaryRanksEl: HTMLSpanElement;
	private readonly summaryWalletEl: HTMLSpanElement;
	private readonly summaryLifetimeEl: HTMLSpanElement;
	private readonly summaryBonusesEl: HTMLParagraphElement;
	private readonly errorEl: HTMLDivElement;
	private readonly tracks: ArmoryTrackRefs[] = [];
	private lastKey = '';

	constructor(host: HTMLElement | null, callbacks: NebulaArmoryCallbacks) {
		this.isInline = host === null;
		this.overlay = el(
			'div',
			host
				? 'nd-scope absolute inset-0 z-40 hidden items-center justify-center bg-black/70 p-4'
				: 'hidden h-full w-full flex-col gap-3'
		);
		this.overlay.dataset.testid = 'nebula-armory-overlay';

		const panel = el(
			'div',
			host
				? 'nd-shell flex max-h-[90vh] w-full max-w-3xl flex-col gap-3 p-5'
				: 'flex w-full flex-col gap-2.5'
		);

		const header = el('div', 'flex flex-wrap items-center justify-between gap-2 pb-2');
		header.style.borderBottom = '1px solid var(--nd-border)';
		const titleCol = el('div', 'space-y-0.5');
		const kicker = el(
			'p',
			'font-mono text-[10px] font-semibold tracking-widest uppercase',
			'Permanent Fleet Engineering'
		);
		kicker.style.color = 'var(--nd-cyan)';
		titleCol.append(kicker, el('h2', 'text-lg font-semibold tracking-tight', 'Orbital Armory'));

		const closeBtn = el(
			'button',
			'nd-btn px-3 py-1 font-mono text-[11px] font-semibold',
			this.isInline ? '← Fleet Hangar' : 'Close'
		);
		closeBtn.type = 'button';
		closeBtn.dataset.testid = 'nebula-close-armory';
		closeBtn.addEventListener('click', () => {
			callbacks.onClose();
			closeBtn.blur();
		});
		header.append(titleCol, closeBtn);
		panel.append(header);

		if (!this.isInline) {
			const statusRow = el('div', 'nd-card grid grid-cols-1 gap-3 p-3 sm:grid-cols-3');
			const levelBox = el('div', 'space-y-1 sm:col-span-2');
			const levelTop = el('div', 'flex items-center justify-between text-xs');
			this.levelEl = el('span', 'font-semibold', 'Pilot Lv.1');
			this.xpTextEl = el('span', 'font-mono text-[11px]', '0 / 180 XP');
			this.xpTextEl.style.color = 'var(--nd-muted)';
			levelTop.append(this.levelEl, this.xpTextEl);
			const xpTrack = el('div', 'nd-track h-1.5 w-full');
			this.xpFillEl = el('div', 'h-full');
			this.xpFillEl.style.backgroundColor = 'var(--nd-cyan)';
			this.xpFillEl.style.width = '0%';
			xpTrack.append(this.xpFillEl);
			levelBox.append(levelTop, xpTrack);
			const walletBox = el(
				'div',
				'flex items-center justify-between gap-2 sm:flex-col sm:items-end'
			);
			this.coinsEl = el('span', 'font-mono text-sm font-semibold', '◈ 0 SHD');
			this.coinsEl.style.color = 'var(--nd-amber)';
			this.tierEl = el('span', 'font-mono text-[10px] font-semibold', 'PU Tier 1/5');
			this.tierEl.style.color = 'var(--nd-muted)';
			walletBox.append(this.coinsEl, this.tierEl);
			statusRow.append(levelBox, walletBox);
			panel.append(statusRow);
		}

		this.errorEl = el('div', 'hidden px-3 py-1.5 text-xs font-medium');
		this.errorEl.style.border = '1px solid rgba(234,104,117,0.45)';
		this.errorEl.style.backgroundColor = 'rgba(234,104,117,0.12)';
		this.errorEl.style.color = 'var(--nd-red)';
		this.errorEl.setAttribute('role', 'status');

		// 2x4 balanced grid: 7 upgrade tracks + 1 Engineering Summary card (zero orphan slot!)
		const list = el('div', 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4');
		for (const id of PERM_UPGRADE_ORDER) {
			list.append(this.createTrackRow(id, callbacks));
		}

		const summaryCard = el('div', 'nd-card flex flex-col justify-between gap-2 p-3');
		summaryCard.style.borderColor = 'rgba(239,182,78,0.32)';
		const sTop = el('div', 'flex items-center justify-between gap-2');
		const sLabel = el(
			'span',
			'font-mono text-[10px] font-semibold tracking-wider uppercase',
			'Armory Telemetry'
		);
		sLabel.style.color = 'var(--nd-amber)';
		this.summaryRanksEl = el('span', 'font-mono text-[11px] font-semibold', '0/35');
		sTop.append(sLabel, this.summaryRanksEl);

		const walletBlock = el('div', 'space-y-0.5 font-mono text-[11px]');
		const wRow = el('div', 'flex items-center justify-between gap-2');
		const wLbl = el('span', '', 'Available');
		wLbl.style.color = 'var(--nd-muted)';
		this.summaryWalletEl = el('span', 'font-semibold', '◈ 0 SHD');
		this.summaryWalletEl.style.color = 'var(--nd-amber)';
		wRow.append(wLbl, this.summaryWalletEl);

		const lRow = el('div', 'flex items-center justify-between gap-2');
		const lLbl = el('span', '', 'Total Earned');
		lLbl.style.color = 'var(--nd-muted)';
		this.summaryLifetimeEl = el('span', 'font-semibold', '0 SHD');
		this.summaryLifetimeEl.style.color = 'var(--nd-ink-2)';
		lRow.append(lLbl, this.summaryLifetimeEl);
		walletBlock.append(wRow, lRow);

		this.summaryBonusesEl = el('p', 'font-mono text-[10px] leading-snug', '');
		this.summaryBonusesEl.style.color = 'var(--nd-cyan)';
		summaryCard.append(sTop, walletBlock, this.summaryBonusesEl);
		list.append(summaryCard);

		panel.append(this.errorEl, list);
		this.overlay.append(panel);
		if (host) host.append(this.overlay);
	}

	private createTrackRow(id: PermUpgradeId, callbacks: NebulaArmoryCallbacks): HTMLDivElement {
		const spec = PERM_UPGRADES[id];
		const row = el('div', 'nd-card flex flex-col justify-between gap-2 p-3');

		const top = el('div', 'flex items-start justify-between gap-2');
		const info = el('div', 'min-w-0 space-y-0.5');
		const desc = el('p', 'text-[11px] leading-snug', spec.desc);
		desc.style.color = 'var(--nd-ink-2)';
		info.append(el('div', 'text-xs font-semibold', spec.name), desc);
		const rankEl = el('span', 'shrink-0 font-mono text-[11px] font-semibold', `0/${spec.maxRank}`);
		rankEl.style.color = 'var(--nd-cyan)';
		top.append(info, rankEl);

		const bottom = el('div', 'flex items-center justify-between gap-2 pt-1');
		const pipsWrap = el('div', 'flex items-center gap-1');
		const pips: HTMLSpanElement[] = [];
		for (let i = 0; i < spec.maxRank; i += 1) {
			const pip = el('span', 'nd-pip h-1.5 w-3.5');
			pips.push(pip);
			pipsWrap.append(pip);
		}

		const btn = el(
			'button',
			'nd-btn-primary px-2.5 py-1 font-mono text-[10px] font-semibold',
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
		const key = `${econ.wallet.xp}|${econ.wallet.coins}|${econ.wallet.lifetimeCoins}|${PERM_UPGRADE_ORDER.map((id) => econ.permUpgrades[id]).join(',')}|${ui.purchasePending}|${ui.error ?? ''}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		if (
			!this.isInline &&
			this.levelEl &&
			this.xpTextEl &&
			this.xpFillEl &&
			this.coinsEl &&
			this.tierEl
		) {
			const prog = getLevelProgress(econ.wallet.xp, PILOT_MAX_LEVEL);
			const scaling = computePowerupScaling(econ.wallet.level);
			this.levelEl.textContent = `Pilot Lv.${prog.level}`;
			this.xpTextEl.textContent = prog.isMaxLevel
				? `${prog.currentXp.toLocaleString()} XP · MAX`
				: `${(prog.currentXp - prog.levelStartXp).toLocaleString()} / ${(prog.nextLevelXp - prog.levelStartXp).toLocaleString()} XP`;
			this.xpFillEl.style.width = `${Math.round(prog.progress * 100)}%`;
			this.coinsEl.textContent = `◈ ${econ.wallet.coins.toLocaleString()} SHD`;
			this.tierEl.textContent = `PU Tier ${scaling.tier}/5`;
		}

		this.errorEl.textContent = ui.error ?? '';
		this.errorEl.classList.toggle('hidden', !ui.error);

		let totalRanks = 0;
		for (const track of this.tracks) {
			const spec = PERM_UPGRADES[track.id];
			const rank = econ.permUpgrades[track.id];
			totalRanks += rank;
			const maxed = rank >= spec.maxRank;
			const cost = getPermUpgradeCost(track.id, rank);
			track.rankEl.textContent = `${rank}/${spec.maxRank}`;
			for (let i = 0; i < track.pips.length; i += 1) {
				track.pips[i].classList.toggle('nd-pip-filled', i < rank);
			}
			track.btn.disabled = ui.purchasePending || maxed || econ.wallet.coins < cost;
			track.btn.textContent = ui.purchasePending ? 'Wait...' : maxed ? 'MAX' : `${cost} SHD`;
		}
		this.summaryRanksEl.textContent = `${totalRanks}/35`;
		this.summaryWalletEl.textContent = `◈ ${econ.wallet.coins.toLocaleString()} SHD`;
		this.summaryLifetimeEl.textContent = `${Math.max(econ.wallet.coins, econ.wallet.lifetimeCoins).toLocaleString()} SHD`;
		const pu = econ.permUpgrades;
		this.summaryBonusesEl.textContent = `+${pu.cannons * 7}% DMG · +${pu.hull_plating * 18} Hull · +${pu.shield_matrix * 14} Shd · +${pu.credit_magnet * 6}% SHD`;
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
		const xpSpan = el('span', '', `+${rw.xpEarned} XP`);
		xpSpan.style.color = '#53c7d6';
		const shdSpan = el('span', '', `+${rw.coinsEarned} SHD`);
		shdSpan.style.color = '#efb64e';
		gains.append(xpSpan, shdSpan);
		top.append(gains);
		if (rw.leveledUp) {
			const badge = el(
				'span',
				'border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase',
				`LEVEL UP! Lv.${rw.newLevel}`
			);
			badge.style.color = '#45c88b';
			badge.style.borderColor = 'rgba(69,200,139,0.45)';
			top.append(badge);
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
		const st = el('span', '', statusText);
		st.style.color = 'var(--nd-ink-2)';
		top.append(st);
	}

	const prog = getLevelProgress(rw ? rw.wallet.xp : walletXp, PILOT_MAX_LEVEL);
	const barHead = el('div', 'flex items-center justify-between text-[11px]');
	const xpRight = el(
		'span',
		'font-mono',
		prog.isMaxLevel
			? 'MAX'
			: `${prog.currentXp - prog.levelStartXp}/${prog.nextLevelXp - prog.levelStartXp} XP`
	);
	xpRight.style.color = 'var(--nd-muted)';
	barHead.append(el('span', 'font-semibold', `Pilot Lv.${prog.level}`), xpRight);
	const track = el('div', 'nd-track h-1.5 w-full');
	const fill = el('div', 'h-full');
	fill.style.backgroundColor = 'var(--nd-cyan)';
	fill.style.width = `${Math.round(prog.progress * 100)}%`;
	track.append(fill);
	container.append(top, barHead, track);

	if (rw) {
		const totals = el('div', 'flex items-center justify-between font-mono text-[10px]');
		totals.style.color = 'var(--nd-muted)';
		totals.append(
			el('span', '', `Balance: ◈ ${rw.wallet.coins.toLocaleString()} SHD`),
			el(
				'span',
				'',
				`Total Earned: ${Math.max(rw.wallet.coins, rw.wallet.lifetimeCoins).toLocaleString()} SHD`
			)
		);
		container.append(totals);
	}

	if (rw && rw.unlockedMilestones.length > 0) {
		const chips = el('div', 'flex flex-wrap gap-1 pt-0.5');
		for (const item of rw.unlockedMilestones) {
			const c = el('span', 'nd-card px-1.5 py-0.5 font-mono text-[10px]', item);
			chips.append(c);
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
		'nd-scope absolute inset-0 z-30 hidden items-center justify-center p-4'
	);
	overlay.style.backgroundColor = 'var(--nd-bg)';
	overlay.dataset.testid = 'nebula-result-overlay';
	const resCard = el('div', 'nd-shell flex w-full max-w-md flex-col gap-3.5 p-5 sm:p-6');
	const resHead = el('div', 'space-y-1 pb-3');
	resHead.style.borderBottom = '1px solid var(--nd-border)';
	const kicker = el('p', 'font-mono text-[10px] font-semibold tracking-widest uppercase', '');
	kicker.style.color = 'var(--nd-cyan)';
	const title = el('h2', 'text-2xl font-semibold tracking-tight', '');
	resHead.append(kicker, title);

	const scoreRow = el('div', 'flex items-baseline justify-between gap-3');
	const score = el('span', 'font-mono text-3xl font-semibold tracking-tight', '0');
	const medal = el(
		'span',
		'nd-card px-2.5 py-1 font-mono text-[11px] font-semibold uppercase',
		'NONE'
	);
	scoreRow.append(score, medal);
	const stats = el('div', 'grid grid-cols-2 gap-2 py-2.5 text-xs');
	stats.style.borderTop = '1px solid var(--nd-border)';
	stats.style.borderBottom = '1px solid var(--nd-border)';
	const rewardRecap = el('div', 'nd-card flex flex-col gap-2 p-3 text-xs');
	rewardRecap.dataset.testid = 'nebula-reward-recap';

	const resActions = el('div', 'flex flex-wrap gap-2');
	const endlessBtn = mkBtn(
		'nd-btn-primary hidden flex-1 px-4 py-2 text-sm font-semibold',
		'Continue Endless',
		'nebula-endless-btn',
		callbacks.onContinueEndless
	);
	const retryBtn = mkBtn(
		'nd-btn-primary flex-1 px-4 py-2 text-sm font-semibold',
		'Deploy Again',
		'nebula-retry-btn',
		callbacks.onRestart
	);
	const menuBtn = mkBtn('nd-btn px-4 py-2 text-sm font-medium', 'Menu', null, callbacks.onMainMenu);
	resActions.append(endlessBtn, retryBtn, menuBtn);
	resCard.append(resHead, scoreRow, stats, rewardRecap, resActions);
	overlay.append(resCard);
	return { overlay, kicker, title, score, medal, stats, rewardRecap, endlessBtn };
}
