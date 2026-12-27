import {
	canClaimDailyWheel,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG
} from '#lib/games/space-waves/progression/economy.js';
import type { ShopCategory, SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';
import { createSwSpriteDataUri } from '#lib/games/space-waves/renderer/svg-defs.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';

export interface SwShopCallbacks {
	readonly onPurchaseOrEquip: (category: ShopCategory, itemId: string) => void;
	readonly onSpinDailyWheel: () => void;
	readonly onClose: () => void;
}

/**
 * Flat `--ka-*` cosmetic hangar & UTC Daily Reward Wheel overlay.
 */
export class SpaceWavesShop {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwShopCallbacks;
	private activeTab: ShopCategory = 'arrows';

	constructor(callbacks: SwShopCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sw-overlay';
		this.root.style.display = 'none';
	}

	public hide(): void {
		this.root.style.display = 'none';
		this.root.replaceChildren();
	}

	public show(state: SpaceWavesSaveData, wheelMessage?: string): void {
		this.root.style.display = 'flex';
		this.root.dataset.testid = 'sw-shop-overlay';
		const panel = document.createElement('div');
		panel.className = 'sw-panel';

		const header = document.createElement('div');
		header.className = 'sw-panel-header';
		const info = document.createElement('div');
		const h2 = document.createElement('h2');
		h2.className = 'sw-title';
		h2.textContent = 'Cosmetics & Daily Wheel';
		const sub = document.createElement('p');
		sub.className = 'sw-subtitle';
		sub.textContent =
			wheelMessage ?? `${state.diamonds} ◆ available · Cosmetics never alter hitboxes`;
		info.append(h2, sub);

		const actions = document.createElement('div');
		actions.className = 'sw-actions';
		const wheelReady = canClaimDailyWheel(state);
		const spinBtn = document.createElement('button');
		spinBtn.type = 'button';
		spinBtn.className = wheelReady ? 'sw-btn sw-btn-accent' : 'sw-btn';
		spinBtn.textContent = wheelReady ? 'Spin Daily Wheel' : 'Wheel Claimed Today';
		spinBtn.disabled = !wheelReady;
		spinBtn.addEventListener('click', () => {
			blurButton(spinBtn);
			this.callbacks.onSpinDailyWheel();
		});

		const closeBtn = document.createElement('button');
		closeBtn.type = 'button';
		closeBtn.className = 'sw-btn';
		closeBtn.textContent = 'Back';
		closeBtn.addEventListener('click', () => {
			blurButton(closeBtn);
			this.callbacks.onClose();
		});
		actions.append(spinBtn, closeBtn);
		header.append(info, actions);

		const tabs = document.createElement('div');
		tabs.className = 'sw-tabs';
		const tabDefs: readonly [ShopCategory, string][] = [
			['arrows', `Arrows (${SW_ARROW_CATALOG.length})`],
			['trails', `Trails (${SW_TRAIL_CATALOG.length})`],
			['colors', `Colors (${SW_COLOR_CATALOG.length})`]
		];
		for (const [key, label] of tabDefs) {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = key === this.activeTab ? 'sw-btn sw-tab-active' : 'sw-btn';
			btn.textContent = label;
			btn.addEventListener('click', () => {
				blurButton(btn);
				this.activeTab = key;
				this.show(state, wheelMessage);
			});
			tabs.appendChild(btn);
		}

		const grid = document.createElement('div');
		grid.className = 'sw-grid';

		if (this.activeTab === 'arrows') {
			for (const item of SW_ARROW_CATALOG) {
				const owned = state.ownedSkins.arrows.includes(item.id);
				const equipped = state.equipped.arrow === item.id;
				grid.appendChild(
					this.makeCard(
						item.name,
						equipped ? 'Equipped' : owned ? 'Owned' : `${item.cost} ◆`,
						equipped,
						!owned && state.diamonds < item.cost,
						createSwSpriteDataUri(item.spriteKey),
						undefined,
						() => this.callbacks.onPurchaseOrEquip('arrows', item.id)
					)
				);
			}
		} else if (this.activeTab === 'trails') {
			for (const item of SW_TRAIL_CATALOG) {
				const owned = state.ownedSkins.trails.includes(item.id);
				const equipped = state.equipped.trail === item.id;
				grid.appendChild(
					this.makeCard(
						item.name,
						equipped ? 'Equipped' : owned ? 'Owned' : `${item.cost} ◆`,
						equipped,
						!owned && state.diamonds < item.cost,
						undefined,
						`rgba(104, 195, 201, ${item.alpha})`,
						() => this.callbacks.onPurchaseOrEquip('trails', item.id)
					)
				);
			}
		} else {
			for (const item of SW_COLOR_CATALOG) {
				const owned = state.ownedSkins.colors.includes(item.id);
				const equipped = state.equipped.color === item.id;
				grid.appendChild(
					this.makeCard(
						item.name,
						equipped ? 'Equipped' : owned ? 'Owned' : `${item.cost} ◆`,
						equipped,
						!owned && state.diamonds < item.cost,
						undefined,
						item.css,
						() => this.callbacks.onPurchaseOrEquip('colors', item.id)
					)
				);
			}
		}

		panel.append(header, tabs, grid);
		this.root.replaceChildren(panel);
	}

	private makeCard(
		title: string,
		metaText: string,
		equipped: boolean,
		disabled: boolean,
		iconSrc: string | undefined,
		swatchCss: string | undefined,
		onClick: () => void
	): HTMLButtonElement {
		const card = document.createElement('button');
		card.type = 'button';
		card.className = 'sw-level-card';
		card.disabled = disabled;
		if (equipped) card.style.borderColor = '#255387';
		if (disabled) card.style.opacity = '0.55';
		card.addEventListener('click', () => {
			blurButton(card);
			onClick();
		});

		const top = document.createElement('div');
		top.className = 'sw-level-top';
		const nameEl = document.createElement('span');
		nameEl.className = 'sw-level-name';
		nameEl.textContent = title;
		top.appendChild(nameEl);

		if (iconSrc) {
			const img = document.createElement('img');
			img.className = 'sw-level-badge';
			img.src = iconSrc;
			img.alt = title;
			top.appendChild(img);
		} else if (swatchCss) {
			const dot = document.createElement('span');
			dot.style.cssText = `display:inline-block;width:18px;height:18px;border-radius:3px;background:${swatchCss};border:1px solid #2c2c28;`;
			top.appendChild(dot);
		}

		const meta = document.createElement('span');
		meta.className = 'sw-level-meta';
		meta.textContent = metaText;
		card.append(top, meta);
		return card;
	}

	public destroy(): void {
		this.root.remove();
	}
}
