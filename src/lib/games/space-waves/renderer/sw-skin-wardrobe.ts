import {
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG
} from '#lib/games/space-waves/progression/economy.js';
import { levelFromXp } from '#lib/games/space-waves/progression/leveling.js';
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
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';
import { getDashboardPalette, hexToCss } from '#lib/games/space-waves/renderer/theme-palettes.js';
import { drawTrailPattern } from '#lib/games/space-waves/renderer/trail-styles.js';

export interface SwWardrobeCallbacks {
	readonly onEquipOwned: (category: ShopCategory, itemId: string) => void;
	readonly onOpenShop: (category: ShopCategory) => void;
	readonly onBack: () => void;
}

export function createTrailSwatchCanvas(trail: SwTrailItem, color: SwColorItem): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = 56;
	canvas.height = 56;
	canvas.className = 'sw-cos-swatch-canvas';
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	ctx.save();
	ctx.translate(28, 28);
	ctx.rotate(-Math.PI / 4);
	ctx.translate(-30, -9);
	ctx.globalAlpha = trail.alpha;
	drawTrailPattern(
		ctx,
		trail.style,
		60,
		18,
		color.gradientStops ? undefined : color.css,
		color.gradientStops
	);
	ctx.restore();
	return canvas;
}

/**
 * Dedicated `SKIN` Wardrobe overlay: owns equipped selection & live preview.
 * Locked items stay dimmed and explain whether to buy in `SHOP` or reach `LV.X`.
 */
export class SpaceWavesSkinWardrobe {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwWardrobeCallbacks;
	private readonly preview: SpaceWavesPreview;
	private activeTab: ShopCategory = 'arrows';
	private hoveredArrow: SwArrowItem | null = null;
	private hoveredTrail: SwTrailItem | null = null;
	private hoveredColor: SwColorItem | null = null;

	constructor(callbacks: SwWardrobeCallbacks) {
		this.callbacks = callbacks;
		this.preview = new SpaceWavesPreview();
		this.root = document.createElement('div');
		this.root.className = 'sw-cos-overlay';
		this.root.dataset.testid = 'sw-skin-overlay';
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

	private updatePreview(state: SpaceWavesSaveData, status: SwPreviewStatus): void {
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
		this.preview.setState({ arrow, trail, color, status });
	}

	public show(state: SpaceWavesSaveData): void {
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
		backBtn.setAttribute('aria-label', 'Back to dashboard');
		backBtn.dataset.testid = 'sw-skin-back-btn';
		const backImg = document.createElement('img');
		backImg.src = createSwSpriteDataUri('ui_back_arrow');
		backImg.alt = 'Back';
		backBtn.appendChild(backImg);
		backBtn.addEventListener('click', () => {
			blurButton(backBtn);
			this.callbacks.onBack();
		});

		const shopBtn = document.createElement('button');
		shopBtn.type = 'button';
		shopBtn.className = 'sw-cos-icon-btn';
		shopBtn.setAttribute('aria-label', 'Open Shop');
		shopBtn.dataset.testid = 'sw-skin-to-shop-btn';
		const shopImg = document.createElement('img');
		shopImg.src = createSwSpriteDataUri('ui_shop');
		shopImg.alt = 'Shop';
		shopBtn.appendChild(shopImg);
		shopBtn.addEventListener('click', () => {
			blurButton(shopBtn);
			this.callbacks.onOpenShop(this.activeTab);
		});
		nav.append(backBtn, shopBtn);

		const title = document.createElement('h2');
		title.className = 'sw-cos-title';
		title.textContent = 'SKIN';

		const stats = document.createElement('div');
		stats.className = 'sw-dash-stats';
		const lv = levelFromXp(state.xp);
		const lvPill = document.createElement('span');
		lvPill.className = 'sw-dash-pill';
		lvPill.textContent = `LV.${lv.level}`;
		const gemPill = document.createElement('button');
		gemPill.type = 'button';
		gemPill.className = 'sw-dash-pill sw-dash-gem-btn';
		gemPill.textContent = `${state.diamonds} ◆`;
		gemPill.addEventListener('click', () => {
			blurButton(gemPill);
			this.callbacks.onOpenShop(this.activeTab);
		});
		stats.append(lvPill, gemPill);
		top.append(nav, title, stats);

		const body = document.createElement('div');
		body.className = 'sw-cos-body';

		const left = document.createElement('div');
		left.className = 'sw-cos-preview-col';
		left.appendChild(this.preview.root);
		this.updatePreview(state, { kind: 'selected' });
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
				this.show(state);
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
				const status: SwPreviewStatus = equipped
					? { kind: 'selected' }
					: owned
						? { kind: 'owned' }
						: item.source === 'level' && item.unlockLevel
							? { kind: 'level', unlockLevel: item.unlockLevel }
							: { kind: 'shop', cost: item.cost };
				const tile = this.makeTile(item.name, owned, equipped, item.premium, item.unlockLevel);
				const img = document.createElement('img');
				img.src = createSwSpriteDataUri(item.spriteKey);
				img.alt = item.name;
				img.className = 'sw-cos-tile-img';
				tile.appendChild(img);
				tile.addEventListener('click', () => {
					blurButton(tile);
					this.hoveredArrow = item;
					this.hoveredTrail = null;
					this.hoveredColor = null;
					if (owned) {
						this.callbacks.onEquipOwned('arrows', item.id);
					} else {
						this.updatePreview(state, status);
					}
				});
				grid.appendChild(tile);
			}
		} else if (this.activeTab === 'trails') {
			for (const item of SW_TRAIL_CATALOG) {
				const owned = state.ownedSkins.trails.includes(item.id);
				const equipped = state.equipped.trail === item.id;
				const status: SwPreviewStatus = equipped
					? { kind: 'selected' }
					: owned
						? { kind: 'owned' }
						: item.source === 'level' && item.unlockLevel
							? { kind: 'level', unlockLevel: item.unlockLevel }
							: { kind: 'shop', cost: item.cost };
				const tile = this.makeTile(item.name, owned, equipped, item.premium, item.unlockLevel);
				tile.appendChild(createTrailSwatchCanvas(item, equippedColor));
				tile.addEventListener('click', () => {
					blurButton(tile);
					this.hoveredArrow = null;
					this.hoveredTrail = item;
					this.hoveredColor = null;
					if (owned) {
						this.callbacks.onEquipOwned('trails', item.id);
					} else {
						this.updatePreview(state, status);
					}
				});
				grid.appendChild(tile);
			}
		} else {
			for (const item of SW_COLOR_CATALOG) {
				const owned = state.ownedSkins.colors.includes(item.id);
				const equipped = state.equipped.color === item.id;
				const status: SwPreviewStatus = equipped
					? { kind: 'selected' }
					: owned
						? { kind: 'owned' }
						: item.source === 'level' && item.unlockLevel
							? { kind: 'level', unlockLevel: item.unlockLevel }
							: { kind: 'shop', cost: item.cost };
				const tile = this.makeTile(item.name, owned, equipped, item.premium, item.unlockLevel);
				const swatch = document.createElement('span');
				swatch.className = 'sw-cos-color-swatch';
				swatch.style.background = item.css;
				tile.appendChild(swatch);
				tile.addEventListener('click', () => {
					blurButton(tile);
					this.hoveredArrow = null;
					this.hoveredTrail = null;
					this.hoveredColor = item;
					if (owned) {
						this.callbacks.onEquipOwned('colors', item.id);
					} else {
						this.updatePreview(state, status);
					}
				});
				grid.appendChild(tile);
			}
		}

		right.append(tabs, grid);
		body.append(left, right);
		this.root.replaceChildren(top, body);
	}

	private makeTile(
		label: string,
		owned: boolean,
		equipped: boolean,
		premium?: boolean,
		unlockLevel?: number
	): HTMLButtonElement {
		const tile = document.createElement('button');
		tile.type = 'button';
		tile.className = equipped
			? 'sw-cos-tile sw-cos-tile-equipped'
			: owned
				? 'sw-cos-tile'
				: 'sw-cos-tile sw-cos-tile-locked';
		tile.title = label;
		tile.setAttribute('aria-label', label);
		if (premium) {
			const star = document.createElement('span');
			star.className = 'sw-cos-star';
			star.textContent = '★';
			tile.appendChild(star);
		}
		if (!owned && unlockLevel) {
			const lvBadge = document.createElement('span');
			lvBadge.className = 'sw-cos-lv';
			lvBadge.textContent = `LV.${unlockLevel}`;
			tile.appendChild(lvBadge);
		}
		return tile;
	}

	public destroy(): void {
		this.preview.destroy();
		this.root.remove();
	}
}
