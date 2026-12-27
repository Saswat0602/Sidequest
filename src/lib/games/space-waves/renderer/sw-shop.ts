import {
	canClaimDailyWheel,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG
} from '#lib/games/space-waves/progression/economy.js';
import type {
	ShopCategory,
	SpaceWavesSaveData,
	SwArrowItem,
	SwColorItem,
	SwTrailItem
} from '#lib/games/space-waves/progression/types.js';
import { createSwSpriteDataUri } from '#lib/games/space-waves/renderer/svg-defs.js';
import {
	SpaceWavesPreview,
	type SwPreviewStatus
} from '#lib/games/space-waves/renderer/sw-preview.js';
import { createTrailSwatchCanvas } from '#lib/games/space-waves/renderer/sw-skin-wardrobe.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';
import { getDashboardPalette, hexToCss } from '#lib/games/space-waves/renderer/theme-palettes.js';

export interface SwShopCallbacks {
	readonly onPurchaseOrEquip: (category: ShopCategory, itemId: string) => void;
	readonly onSpinDailyWheel: () => void;
	readonly onOpenSkin: (category: ShopCategory) => void;
	readonly onClose: () => void;
}

/**
 * Dedicated `SHOP` Store overlay with live animated preview stage, star badges,
 * diamond price tags, cross-navigation to `SKIN`, and Daily Wheel shortcut.
 */
export class SpaceWavesShop {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwShopCallbacks;
	private readonly preview: SpaceWavesPreview;
	private activeTab: ShopCategory = 'arrows';
	private hoveredArrow: SwArrowItem | null = null;
	private hoveredTrail: SwTrailItem | null = null;
	private hoveredColor: SwColorItem | null = null;

	constructor(callbacks: SwShopCallbacks) {
		this.callbacks = callbacks;
		this.preview = new SpaceWavesPreview();
		this.root = document.createElement('div');
		this.root.className = 'sw-cos-overlay';
		this.root.dataset.testid = 'sw-shop-overlay';
		this.root.style.display = 'none';
	}

	public setTab(tab: ShopCategory): void {
		this.activeTab = tab;
	}

	public hide(): void {
		this.preview.stop();
		this.root.style.display = 'none';
		this.root.replaceChildren();
	}

	private updatePreview(
		state: SpaceWavesSaveData,
		status: SwPreviewStatus,
		caption?: string
	): void {
		const arrow =
			this.hoveredArrow ??
			SW_ARROW_CATALOG.find((a) => a.id === state.equipped.arrow) ??
			SW_ARROW_CATALOG[0];
		const trail =
			this.hoveredTrail ??
			SW_TRAIL_CATALOG.find((t) => t.id === state.equipped.trail) ??
			SW_TRAIL_CATALOG[0];
		const color =
			this.hoveredColor ??
			SW_COLOR_CATALOG.find((c) => c.id === state.equipped.color) ??
			SW_COLOR_CATALOG[0];
		this.preview.setState({ arrow, trail, color, status, captionOverride: caption });
	}

	public show(state: SpaceWavesSaveData, wheelMessage?: string): void {
		const pal = getDashboardPalette(state.settings.themeId);
		this.root.style.setProperty('--sw-accent', hexToCss(pal.accentColor));
		this.root.style.display = 'flex';
		this.hoveredArrow = null;
		this.hoveredTrail = null;
		this.hoveredColor = null;

		const top = document.createElement('div');
		top.className = 'sw-cos-top';

		const nav = document.createElement('div');
		nav.className = 'sw-hud-group';
		const backBtn = document.createElement('button');
		backBtn.type = 'button';
		backBtn.className = 'sw-cos-icon-btn';
		backBtn.textContent = '←';
		backBtn.setAttribute('aria-label', 'Back');
		backBtn.addEventListener('click', () => {
			blurButton(backBtn);
			this.callbacks.onClose();
		});

		const skinBtn = document.createElement('button');
		skinBtn.type = 'button';
		skinBtn.className = 'sw-cos-icon-btn';
		skinBtn.setAttribute('aria-label', 'Open Skin Wardrobe');
		skinBtn.dataset.testid = 'sw-shop-to-skin-btn';
		const skinImg = document.createElement('img');
		skinImg.src = createSwSpriteDataUri('arrow_classic');
		skinImg.alt = 'Skin';
		skinBtn.appendChild(skinImg);
		skinBtn.addEventListener('click', () => {
			blurButton(skinBtn);
			this.callbacks.onOpenSkin(this.activeTab);
		});
		nav.append(backBtn, skinBtn);

		const title = document.createElement('h2');
		title.className = 'sw-cos-title';
		title.textContent = 'SHOP';

		const rightStats = document.createElement('div');
		rightStats.className = 'sw-dash-stats';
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
		const gemPill = document.createElement('span');
		gemPill.className = 'sw-dash-pill';
		gemPill.textContent = `${state.diamonds} ◆`;
		rightStats.append(spinBtn, gemPill);
		top.append(nav, title, rightStats);

		const body = document.createElement('div');
		body.className = 'sw-cos-body';

		const left = document.createElement('div');
		left.className = 'sw-cos-preview-col';
		left.appendChild(this.preview.root);
		this.updatePreview(state, { kind: 'selected' }, wheelMessage ?? 'WELCOME!');
		this.preview.start();

		const right = document.createElement('div');
		right.className = 'sw-cos-grid-col';

		const tabs = document.createElement('div');
		tabs.className = 'sw-cos-tabs';
		const tabDefs: readonly [ShopCategory, string][] = [
			['trails', `Trails (${SW_TRAIL_CATALOG.length})`],
			['arrows', `Arrows (${SW_ARROW_CATALOG.length})`],
			['colors', `Colors (${SW_COLOR_CATALOG.length})`]
		];
		for (const [key, label] of tabDefs) {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = key === this.activeTab ? 'sw-cos-tab sw-cos-tab-active' : 'sw-cos-tab';
			btn.textContent = label;
			btn.addEventListener('click', () => {
				blurButton(btn);
				this.activeTab = key;
				this.show(state, wheelMessage);
			});
			tabs.appendChild(btn);
		}

		const grid = document.createElement('div');
		grid.className = 'sw-cos-grid';
		const equippedColor =
			SW_COLOR_CATALOG.find((c) => c.id === state.equipped.color) ?? SW_COLOR_CATALOG[0];

		if (this.activeTab === 'arrows') {
			for (const item of SW_ARROW_CATALOG) {
				const owned = state.ownedSkins.arrows.includes(item.id);
				const equipped = state.equipped.arrow === item.id;
				const meta = this.formatPriceLabel(
					item.source,
					item.cost,
					owned,
					equipped,
					item.unlockLevel
				);
				const isLevelLocked = !owned && item.source === 'level';
				const tile = this.makeShopTile(
					item.name,
					meta,
					owned,
					equipped,
					isLevelLocked,
					item.premium
				);
				const img = document.createElement('img');
				img.src = createSwSpriteDataUri(item.spriteKey);
				img.alt = item.name;
				img.className = 'sw-cos-tile-img';
				tile.insertBefore(img, tile.lastChild);
				tile.addEventListener('click', () => {
					blurButton(tile);
					this.hoveredArrow = item;
					this.hoveredTrail = null;
					this.hoveredColor = null;
					if (isLevelLocked && item.unlockLevel) {
						this.updatePreview(state, { kind: 'level', unlockLevel: item.unlockLevel });
						return;
					}
					if (!owned && state.diamonds < item.cost) {
						this.updatePreview(state, { kind: 'shop', cost: item.cost }, `NEED ${item.cost} ◆`);
						return;
					}
					this.callbacks.onPurchaseOrEquip('arrows', item.id);
				});
				grid.appendChild(tile);
			}
		} else if (this.activeTab === 'trails') {
			for (const item of SW_TRAIL_CATALOG) {
				const owned = state.ownedSkins.trails.includes(item.id);
				const equipped = state.equipped.trail === item.id;
				const meta = this.formatPriceLabel(
					item.source,
					item.cost,
					owned,
					equipped,
					item.unlockLevel
				);
				const isLevelLocked = !owned && item.source === 'level';
				const tile = this.makeShopTile(
					item.name,
					meta,
					owned,
					equipped,
					isLevelLocked,
					item.premium
				);
				tile.insertBefore(createTrailSwatchCanvas(item, equippedColor), tile.lastChild);
				tile.addEventListener('click', () => {
					blurButton(tile);
					this.hoveredArrow = null;
					this.hoveredTrail = item;
					this.hoveredColor = null;
					if (isLevelLocked && item.unlockLevel) {
						this.updatePreview(state, { kind: 'level', unlockLevel: item.unlockLevel });
						return;
					}
					if (!owned && state.diamonds < item.cost) {
						this.updatePreview(state, { kind: 'shop', cost: item.cost }, `NEED ${item.cost} ◆`);
						return;
					}
					this.callbacks.onPurchaseOrEquip('trails', item.id);
				});
				grid.appendChild(tile);
			}
		} else {
			for (const item of SW_COLOR_CATALOG) {
				const owned = state.ownedSkins.colors.includes(item.id);
				const equipped = state.equipped.color === item.id;
				const meta = this.formatPriceLabel(
					item.source,
					item.cost,
					owned,
					equipped,
					item.unlockLevel
				);
				const isLevelLocked = !owned && item.source === 'level';
				const tile = this.makeShopTile(
					item.name,
					meta,
					owned,
					equipped,
					isLevelLocked,
					item.premium
				);
				const swatch = document.createElement('span');
				swatch.className = 'sw-cos-color-swatch';
				swatch.style.background = item.css;
				tile.insertBefore(swatch, tile.lastChild);
				tile.addEventListener('click', () => {
					blurButton(tile);
					this.hoveredArrow = null;
					this.hoveredTrail = null;
					this.hoveredColor = item;
					if (isLevelLocked && item.unlockLevel) {
						this.updatePreview(state, { kind: 'level', unlockLevel: item.unlockLevel });
						return;
					}
					if (!owned && state.diamonds < item.cost) {
						this.updatePreview(state, { kind: 'shop', cost: item.cost }, `NEED ${item.cost} ◆`);
						return;
					}
					this.callbacks.onPurchaseOrEquip('colors', item.id);
				});
				grid.appendChild(tile);
			}
		}

		right.append(tabs, grid);
		body.append(left, right);
		this.root.replaceChildren(top, body);
	}

	private formatPriceLabel(
		source: 'free' | 'shop' | 'level',
		cost: number,
		owned: boolean,
		equipped: boolean,
		unlockLevel?: number
	): string {
		if (equipped) return 'Equipped';
		if (owned) return source === 'free' ? 'free' : 'Owned';
		if (source === 'level' && unlockLevel) return `LV.${unlockLevel}`;
		return cost === 0 ? 'free' : `${cost}`;
	}

	private makeShopTile(
		name: string,
		priceText: string,
		owned: boolean,
		equipped: boolean,
		levelLocked: boolean,
		premium?: boolean
	): HTMLButtonElement {
		const tile = document.createElement('button');
		tile.type = 'button';
		tile.className = equipped
			? 'sw-cos-tile sw-cos-tile-shop sw-cos-tile-equipped'
			: levelLocked
				? 'sw-cos-tile sw-cos-tile-shop sw-cos-tile-locked'
				: 'sw-cos-tile sw-cos-tile-shop';
		tile.setAttribute('aria-label', `${name} ${priceText}`);
		tile.title = owned ? name : `${name} · ${priceText}`;
		if (premium) {
			const star = document.createElement('span');
			star.className = 'sw-cos-star';
			star.textContent = '★';
			tile.appendChild(star);
		}
		const price = document.createElement('span');
		price.className = 'sw-cos-price';
		price.textContent = priceText;
		tile.appendChild(price);
		return tile;
	}

	public destroy(): void {
		this.preview.destroy();
		this.root.remove();
	}
}
