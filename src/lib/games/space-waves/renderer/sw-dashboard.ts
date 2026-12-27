import { canClaimDailyWheel } from '#lib/games/space-waves/progression/economy.js';
import { levelFromXp, type RaceDifficulty } from '#lib/games/space-waves/progression/leveling.js';
import type { SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';
import {
	createSwSpriteDataUri,
	type SwUiSpriteKey
} from '#lib/games/space-waves/renderer/svg-defs.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';
import { getDashboardPalette, hexToCss } from '#lib/games/space-waves/renderer/theme-palettes.js';

export interface SwDashboardCallbacks {
	readonly onStartClassic: () => void;
	readonly onOpenStages: () => void;
	readonly onStartEndless: () => void;
	readonly onStartRace: () => void;
	readonly onCycleRaceDifficulty: (dir: -1 | 1) => void;
	readonly onOpenShop: () => void;
	readonly onOpenSkin: () => void;
	readonly onOpenGift: () => void;
	readonly onOpenSettings: () => void;
}

const RACE_LABELS: Readonly<Record<RaceDifficulty, string>> = {
	easy: 'EASY',
	medium: 'MEDIUM',
	hard: 'HARD'
};

function makeIconImg(
	key: SwUiSpriteKey | 'arrow_classic',
	alt: string,
	cls: string
): HTMLImageElement {
	const img = document.createElement('img');
	img.src = createSwSpriteDataUri(key);
	img.alt = alt;
	img.className = cls;
	return img;
}

function makeActionBtn(
	label: string,
	cls: string,
	testId: string,
	onClick: () => void
): HTMLButtonElement {
	const btn = document.createElement('button');
	btn.type = 'button';
	btn.className = cls;
	btn.textContent = label;
	btn.dataset.testid = testId;
	btn.addEventListener('click', () => {
		blurButton(btn);
		onClick();
	});
	return btn;
}

/**
 * Full-bleed atmospheric `SELECT A GAME MODE` Dashboard overlay for Space Waves.
 * Floats cleanly above the live animated PixiJS v8 hex/star/grid backdrop.
 */
export class SpaceWavesDashboard {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwDashboardCallbacks;

	constructor(callbacks: SwDashboardCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sw-dash-overlay';
		this.root.dataset.testid = 'sw-dashboard-overlay';
		this.root.style.display = 'none';
	}

	public hide(): void {
		this.root.style.display = 'none';
		this.root.replaceChildren();
	}

	public show(state: SpaceWavesSaveData, nextStageLabel?: string): void {
		const pal = getDashboardPalette(state.settings.themeId);
		const accentCss = hexToCss(pal.accentColor);
		this.root.style.setProperty('--sw-accent', accentCss);
		this.root.style.display = 'flex';

		// Top bar: Title + Pilot Level/XP + Diamonds shortcut
		const top = document.createElement('div');
		top.className = 'sw-dash-top';

		const brand = document.createElement('div');
		brand.className = 'sw-dash-brand';
		brand.textContent = 'SPACE WAVES';

		const stats = document.createElement('div');
		stats.className = 'sw-dash-stats';

		const lv = levelFromXp(state.xp);
		const lvPill = document.createElement('div');
		lvPill.className = 'sw-dash-pill';
		lvPill.dataset.testid = 'sw-dash-level';
		const lvText = document.createElement('span');
		lvText.className = 'sw-dash-pill-label';
		lvText.textContent = `LV.${lv.level}`;
		const xpBar = document.createElement('div');
		xpBar.className = 'sw-dash-xp-track';
		const xpFill = document.createElement('div');
		xpFill.className = 'sw-dash-xp-fill';
		xpFill.style.width = `${Math.round(lv.progress01 * 100)}%`;
		xpBar.appendChild(xpFill);
		lvPill.append(lvText, xpBar);

		const gemPill = document.createElement('button');
		gemPill.type = 'button';
		gemPill.className = 'sw-dash-pill sw-dash-gem-btn';
		gemPill.dataset.testid = 'sw-dash-diamonds';
		gemPill.addEventListener('click', () => {
			blurButton(gemPill);
			this.callbacks.onOpenShop();
		});
		const gemVal = document.createElement('span');
		gemVal.textContent = `${state.diamonds} ◆`;
		const gemPlus = document.createElement('span');
		gemPlus.className = 'sw-dash-plus';
		gemPlus.textContent = '+';
		gemPill.append(gemVal, gemPlus);

		stats.append(lvPill, gemPill);
		top.append(brand, stats);

		// Middle section: Left SHOP rail, 3 Mode cards, Right GIFT rail
		const mid = document.createElement('div');
		mid.className = 'sw-dash-mid';

		const shopRail = document.createElement('button');
		shopRail.type = 'button';
		shopRail.className = 'sw-dash-rail';
		shopRail.dataset.testid = 'sw-dash-shop-btn';
		shopRail.addEventListener('click', () => {
			blurButton(shopRail);
			this.callbacks.onOpenShop();
		});
		shopRail.append(makeIconImg('ui_shop', 'Shop', 'sw-dash-rail-icon'));
		const shopLbl = document.createElement('span');
		shopLbl.textContent = 'SHOP';
		shopRail.appendChild(shopLbl);

		const center = document.createElement('div');
		center.className = 'sw-dash-center';

		const heading = document.createElement('h1');
		heading.className = 'sw-dash-heading';
		heading.textContent = 'SELECT A GAME MODE';

		const cards = document.createElement('div');
		cards.className = 'sw-dash-cards';

		// Card 1: CLASSIC
		const classicCard = document.createElement('div');
		classicCard.className = 'sw-mode-card';
		const cTitle = document.createElement('div');
		cTitle.className = 'sw-mode-title';
		cTitle.textContent = 'CLASSIC';
		const cIcon = makeIconImg('ui_play', 'Classic', 'sw-mode-icon');
		const cDesc = document.createElement('div');
		cDesc.className = 'sw-mode-desc';
		cDesc.textContent = nextStageLabel
			? `Reach the finish · ${nextStageLabel}`
			: 'Reach the finish to complete levels';
		const cBtns = document.createElement('div');
		cBtns.className = 'sw-mode-actions';
		cBtns.append(
			makeActionBtn('SELECT LEVEL', 'sw-mode-sec-btn', 'sw-dash-select-level-btn', () =>
				this.callbacks.onOpenStages()
			),
			makeActionBtn('START ▶', 'sw-mode-start-btn', 'sw-dash-classic-start-btn', () =>
				this.callbacks.onStartClassic()
			)
		);
		classicCard.append(cTitle, cIcon, cDesc, cBtns);

		// Card 2: ENDLESS
		const endlessCard = document.createElement('div');
		endlessCard.className = 'sw-mode-card';
		const eTitle = document.createElement('div');
		eTitle.className = 'sw-mode-title';
		eTitle.textContent = 'ENDLESS';
		const eBest = document.createElement('div');
		eBest.className = 'sw-mode-hero';
		eBest.textContent = `${state.endlessBestMeters}m`;
		const eDesc = document.createElement('div');
		eDesc.className = 'sw-mode-desc';
		eDesc.textContent = 'Go as far as possible and set a highscore';
		const eBtns = document.createElement('div');
		eBtns.className = 'sw-mode-actions';
		eBtns.append(
			makeActionBtn('START ▶', 'sw-mode-start-btn', 'sw-dash-endless-start-btn', () =>
				this.callbacks.onStartEndless()
			)
		);
		endlessCard.append(eTitle, eBest, eDesc, eBtns);

		// Card 3: RACE
		const raceCard = document.createElement('div');
		raceCard.className = 'sw-mode-card';
		const rTitle = document.createElement('div');
		rTitle.className = 'sw-mode-title';
		rTitle.textContent = 'RACE';
		const rIcon = makeIconImg('ui_race', 'Race', 'sw-mode-icon');
		const rDesc = document.createElement('div');
		rDesc.className = 'sw-mode-desc';
		rDesc.textContent = 'Reach the finish before 5 rivals';

		const diffRow = document.createElement('div');
		diffRow.className = 'sw-race-diff-row';
		const prevDiff = makeActionBtn('◄', 'sw-diff-arrow', 'sw-race-diff-prev', () =>
			this.callbacks.onCycleRaceDifficulty(-1)
		);
		prevDiff.setAttribute('aria-label', 'Previous race difficulty');
		const diffLabel = document.createElement('span');
		diffLabel.className = 'sw-diff-label';
		diffLabel.dataset.testid = 'sw-race-diff-label';
		diffLabel.textContent = RACE_LABELS[state.raceDifficulty];
		const nextDiff = makeActionBtn('►', 'sw-diff-arrow', 'sw-race-diff-next', () =>
			this.callbacks.onCycleRaceDifficulty(1)
		);
		nextDiff.setAttribute('aria-label', 'Next race difficulty');
		diffRow.append(prevDiff, diffLabel, nextDiff);

		const rBtns = document.createElement('div');
		rBtns.className = 'sw-mode-actions';
		rBtns.append(
			diffRow,
			makeActionBtn('START ▶', 'sw-mode-start-btn', 'sw-dash-race-start-btn', () =>
				this.callbacks.onStartRace()
			)
		);
		raceCard.append(rTitle, rIcon, rDesc, rBtns);

		cards.append(classicCard, endlessCard, raceCard);
		center.append(heading, cards);

		const giftRail = document.createElement('button');
		giftRail.type = 'button';
		giftRail.className = 'sw-dash-rail';
		giftRail.dataset.testid = 'sw-dash-gift-btn';
		giftRail.addEventListener('click', () => {
			blurButton(giftRail);
			this.callbacks.onOpenGift();
		});
		if (canClaimDailyWheel(state)) {
			const dot = document.createElement('span');
			dot.className = 'sw-dash-gift-dot';
			giftRail.appendChild(dot);
		}
		giftRail.append(makeIconImg('ui_wheel', 'Gift', 'sw-dash-rail-icon'));
		const giftLbl = document.createElement('span');
		giftLbl.textContent = 'GIFT';
		giftRail.appendChild(giftLbl);

		mid.append(shopRail, center, giftRail);

		// Bottom bar: SKIN & SETTINGS
		const bottom = document.createElement('div');
		bottom.className = 'sw-dash-bottom';

		const skinBtn = document.createElement('button');
		skinBtn.type = 'button';
		skinBtn.className = 'sw-dash-bottom-btn';
		skinBtn.dataset.testid = 'sw-dash-skin-btn';
		skinBtn.addEventListener('click', () => {
			blurButton(skinBtn);
			this.callbacks.onOpenSkin();
		});
		skinBtn.append(makeIconImg('arrow_classic', 'Skin', 'sw-dash-bottom-icon'));
		const skinTxt = document.createElement('span');
		skinTxt.textContent = 'SKIN';
		skinBtn.appendChild(skinTxt);

		const settingsBtn = document.createElement('button');
		settingsBtn.type = 'button';
		settingsBtn.className = 'sw-dash-bottom-btn';
		settingsBtn.dataset.testid = 'sw-dash-settings-btn';
		settingsBtn.addEventListener('click', () => {
			blurButton(settingsBtn);
			this.callbacks.onOpenSettings();
		});
		settingsBtn.append(makeIconImg('ui_settings', 'Settings', 'sw-dash-bottom-icon'));
		const settingsTxt = document.createElement('span');
		settingsTxt.textContent = 'SETTINGS';
		settingsBtn.appendChild(settingsTxt);

		bottom.append(skinBtn, settingsBtn);

		this.root.replaceChildren(top, mid, bottom);
	}

	public destroy(): void {
		this.root.remove();
	}
}
