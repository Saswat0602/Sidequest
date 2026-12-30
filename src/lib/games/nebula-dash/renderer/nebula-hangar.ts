import {
	MODULES,
	MODULE_ORDER,
	SHOP_UPGRADES,
	SHOP_UPGRADE_ORDER
} from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import { canPurchaseShopUpgrade, getShopUpgradeCost } from '#lib/games/nebula-dash/game/hangar.js';
import type { ModuleId, PlayerState, ShopUpgradeId } from '#lib/games/nebula-dash/game/types.js';

export interface NebulaHangarCallbacks {
	readonly onSelectModule: (id: ModuleId) => void;
	readonly onBuyUpgrade: (id: ShopUpgradeId) => void;
	readonly onLaunchNext: () => void;
}

interface ShopRowRefs {
	readonly id: ShopUpgradeId;
	readonly btn: HTMLButtonElement;
	readonly levelEl: HTMLSpanElement;
	readonly costEl: HTMLSpanElement;
}

interface DraftCardRefs {
	id: ModuleId;
	readonly btn: HTMLButtonElement;
	readonly titleEl: HTMLSpanElement;
	readonly rankEl: HTMLSpanElement;
	readonly descEl: HTMLParagraphElement;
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

export class NebulaHangarOverlay {
	private readonly root: HTMLDivElement;
	private readonly kickerEl: HTMLParagraphElement;
	private readonly titleEl: HTMLHeadingElement;
	private readonly scrapEl: HTMLSpanElement;
	private readonly hullEl: HTMLSpanElement;
	private readonly loadoutEl: HTMLDivElement;
	private readonly draftCards: DraftCardRefs[] = [];
	private readonly shopRows: ShopRowRefs[] = [];
	private lastKey = '';

	constructor(host: HTMLElement, callbacks: NebulaHangarCallbacks) {
		this.root = el('div', 'nd-scope absolute inset-0 z-30 hidden items-center justify-center p-4');
		this.root.style.backgroundColor = 'var(--nd-bg)';
		this.root.dataset.testid = 'nebula-hangar-modal';

		const panel = el(
			'div',
			'nd-shell flex max-h-[90vh] w-full max-w-3xl flex-col gap-4 p-5 sm:p-6'
		);

		const header = el(
			'div',
			'flex flex-wrap items-end justify-between gap-3 border-b border-(--ka-border) pb-4'
		);
		const headingWrap = el('div', 'space-y-1');
		this.kickerEl = el(
			'p',
			'text-[11px] font-semibold tracking-[0.14em] text-[#68c3c9] uppercase',
			'Sector Cleared'
		);
		this.titleEl = el('h2', 'text-xl font-semibold tracking-tight sm:text-2xl', 'Orbital Hangar');
		headingWrap.append(this.kickerEl, this.titleEl);

		const stats = el('div', 'flex items-center gap-4 text-xs font-medium');
		const scrapWrap = el('div', 'flex items-center gap-1.5');
		scrapWrap.append(el('span', 'text-(--ka-ink-muted)', 'Alloy'));
		this.scrapEl = el('span', 'font-mono text-sm font-semibold text-[#d49a4c]', '0');
		scrapWrap.append(this.scrapEl);
		const hullWrap = el('div', 'flex items-center gap-1.5');
		hullWrap.append(el('span', 'text-(--ka-ink-muted)', 'Hull'));
		this.hullEl = el('span', 'font-mono text-sm font-semibold', '100/100');
		hullWrap.append(this.hullEl);
		stats.append(scrapWrap, hullWrap);
		header.append(headingWrap, stats);

		const draftSection = el('section', 'space-y-2.5');
		draftSection.append(
			el(
				'h3',
				'text-xs font-semibold tracking-[0.12em] text-(--ka-ink-secondary) uppercase',
				'Select 1 Tactical Module'
			)
		);
		const draftGrid = el('div', 'grid grid-cols-1 gap-2.5 sm:grid-cols-3');
		for (let i = 0; i < 3; i += 1) {
			const btn = el(
				'button',
				'flex flex-col items-start gap-1.5 border border-(--ka-border) bg-(--ka-subtle) p-3.5 text-left transition hover:border-[#68c3c9] disabled:opacity-55'
			);
			btn.dataset.testid = `nebula-draft-${i}`;
			const top = el('div', 'flex w-full items-center justify-between gap-2');
			const titleEl = el('span', 'text-sm font-semibold', 'Module');
			const rankEl = el('span', 'font-mono text-[11px] text-[#68c3c9]', 'R1');
			top.append(titleEl, rankEl);
			const descEl = el('p', 'text-xs leading-relaxed text-(--ka-ink-secondary)', '');
			btn.append(top, descEl);
			const ref: DraftCardRefs = { id: 'multishot', btn, titleEl, rankEl, descEl };
			btn.addEventListener('click', () => {
				callbacks.onSelectModule(ref.id);
				btn.blur();
			});
			this.draftCards.push(ref);
			draftGrid.append(btn);
		}
		draftSection.append(draftGrid);

		const shopSection = el('section', 'space-y-2.5');
		shopSection.append(
			el(
				'h3',
				'text-xs font-semibold tracking-[0.12em] text-(--ka-ink-secondary) uppercase',
				'Engineering Bay'
			)
		);
		const shopList = el('div', 'grid grid-cols-1 gap-2 sm:grid-cols-2');
		for (let i = 0; i < SHOP_UPGRADE_ORDER.length; i += 1) {
			const id = SHOP_UPGRADE_ORDER[i];
			const spec = SHOP_UPGRADES[id];
			const btn = el(
				'button',
				'flex items-center justify-between gap-3 border border-(--ka-border) bg-(--ka-canvas) px-3 py-2.5 text-left transition hover:border-(--ka-border-strong) disabled:opacity-45'
			);
			btn.dataset.testid = `nebula-shop-${id}`;
			const left = el('div', 'min-w-0 space-y-0.5');
			const nameRow = el('div', 'flex items-center gap-2');
			nameRow.append(el('span', 'text-xs font-semibold', spec.name));
			const levelEl = el('span', 'font-mono text-[11px] text-(--ka-ink-muted)', 'L0');
			nameRow.append(levelEl);
			left.append(nameRow, el('p', 'truncate text-[11px] text-(--ka-ink-secondary)', spec.desc));
			const costEl = el('span', 'shrink-0 font-mono text-xs font-semibold text-[#d49a4c]', '0');
			btn.append(left, costEl);
			btn.addEventListener('click', () => {
				callbacks.onBuyUpgrade(id);
				btn.blur();
			});
			this.shopRows.push({ id, btn, levelEl, costEl });
			shopList.append(btn);
		}
		shopSection.append(shopList);

		const footer = el('div', 'flex justify-end border-t border-(--ka-border) pt-4');
		const launchBtn = el(
			'button',
			'nd-btn-primary px-5 py-2 font-mono text-xs font-semibold tracking-wider uppercase',
			'Launch Next Sector'
		);
		launchBtn.dataset.testid = 'nebula-launch-next';
		launchBtn.addEventListener('click', () => {
			callbacks.onLaunchNext();
			launchBtn.blur();
		});
		footer.append(launchBtn);

		panel.append(header, draftSection, shopSection, footer);
		this.loadoutEl = el('div', 'flex flex-wrap items-center gap-1.5');
		this.loadoutEl.dataset.testid = 'nebula-hangar-loadout';
		panel.insertBefore(this.loadoutEl, shopSection);
		this.root.append(panel);
		host.appendChild(this.root);
	}

	sync(visible: boolean, summary: NebulaRunSummary, player: PlayerState): void {
		this.root.classList.toggle('hidden', !visible);
		this.root.classList.toggle('flex', visible);
		if (!visible) {
			this.lastKey = '';
			return;
		}
		const key = `${summary.sectorNum}|${summary.nextSectorName}|${summary.nextSectorHasBoss}|${summary.scrap}|${Math.round(player.hull)}|${player.maxHull}|${summary.selectedDraftModule ?? ''}|${SHOP_UPGRADE_ORDER.map((id) => player.shopLevels[id]).join(',')}|${MODULE_ORDER.map((id) => player.modules[id]).join(',')}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		const rankTag = summary.rankGrade ? ` · RANK ${summary.rankGrade}` : '';
		const accTag = summary.accuracyPct !== undefined ? ` · ${summary.accuracyPct}% ACC` : '';
		this.kickerEl.textContent = summary.nextSectorHasBoss
			? `Sector ${summary.sectorNum} Cleared${rankTag}${accTag} · Capital Boss Ahead`
			: `Sector ${summary.sectorNum} Cleared${rankTag}${accTag}`;
		this.titleEl.textContent = `Next: ${summary.nextSectorName}`;
		this.scrapEl.textContent = String(summary.scrap);
		this.hullEl.textContent = `${Math.round(player.hull)}/${Math.round(player.maxHull)}`;

		this.loadoutEl.replaceChildren();
		for (let i = 0; i < MODULE_ORDER.length; i += 1) {
			const id = MODULE_ORDER[i];
			const rank = player.modules[id];
			if (rank <= 0) continue;
			const chip = el(
				'span',
				'border border-(--ka-border) bg-(--ka-canvas) px-2 py-0.5 text-[10px] font-medium text-(--ka-ink-secondary)',
				`${MODULES[id].name} R${rank}`
			);
			this.loadoutEl.append(chip);
		}
		this.loadoutEl.classList.toggle('hidden', this.loadoutEl.childElementCount === 0);

		for (let i = 0; i < this.draftCards.length; i += 1) {
			const card = this.draftCards[i];
			const id = summary.hangarDraftChoices[i];
			if (!id) {
				card.btn.classList.add('hidden');
				continue;
			}
			card.btn.classList.remove('hidden');
			card.id = id;
			const spec = MODULES[id];
			const currentRank = player.modules[id];
			const nextRank = Math.min(spec.maxRank, currentRank + 1);
			card.titleEl.textContent = spec.name;
			const chosen = summary.selectedDraftModule === id;
			card.rankEl.textContent = chosen ? `R${nextRank} · PICKED` : `R${nextRank}`;
			// MODULES[id].describe(r) expects current rank r and formats the (r -> r+1) gain.
			card.descEl.textContent = spec.describe(currentRank);
			card.btn.disabled = false;
			card.btn.dataset.selected = chosen ? 'true' : 'false';
			card.btn.style.borderColor = chosen ? '#68c3c9' : '';
		}

		for (let i = 0; i < this.shopRows.length; i += 1) {
			const row = this.shopRows[i];
			const spec = SHOP_UPGRADES[row.id];
			const lvl = player.shopLevels[row.id];
			const maxed = !spec.repeatable && lvl >= spec.maxLevel;
			row.levelEl.textContent = spec.repeatable ? `×${lvl}` : `${lvl}/${spec.maxLevel}`;
			row.costEl.textContent = maxed ? 'MAX' : `${getShopUpgradeCost(row.id, lvl)}`;
			row.btn.disabled = !canPurchaseShopUpgrade(player, row.id, summary.scrap);
		}
	}

	destroy(): void {
		this.root.remove();
	}
}
