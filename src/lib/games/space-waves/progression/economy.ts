import type { DifficultyTier } from '#lib/games/space-waves/game/types.js';
import {
	detectLevelUpUnlocks,
	levelFromXp,
	SPECIAL_WORLD_UNLOCK_LEVEL,
	type LevelMilestoneUnlock
} from '#lib/games/space-waves/progression/leveling.js';
import type {
	DailySpinResult,
	ShopCategory,
	SpaceWavesSaveData,
	SwArrowItem,
	SwColorItem,
	SwTrailItem
} from '#lib/games/space-waves/progression/types.js';

export const SPECIAL_WORLD_ID = 'special';
export const SPECIAL_WORLD_COST = 2000;

/** 18 arrows, each backed by its own distinct SVG silhouette. */
export const SW_ARROW_CATALOG: readonly SwArrowItem[] = [
	{ id: 'classic', name: 'Classic', spriteKey: 'arrow_classic', source: 'free', cost: 0 },
	{ id: 'cyber', name: 'Cyber', spriteKey: 'arrow_cyber', source: 'shop', cost: 500 },
	{ id: 'plasma', name: 'Plasma', spriteKey: 'arrow_plasma', source: 'shop', cost: 650 },
	{ id: 'viper', name: 'Viper', spriteKey: 'arrow_viper', source: 'shop', cost: 850 },
	{
		id: 'dart',
		name: 'Dart',
		spriteKey: 'arrow_dart',
		source: 'level',
		cost: 0,
		unlockLevel: 5
	},
	{ id: 'nova', name: 'Nova', spriteKey: 'arrow_nova', source: 'shop', cost: 1200 },
	{ id: 'phantom', name: 'Phantom', spriteKey: 'arrow_phantom', source: 'shop', cost: 1500 },
	{ id: 'droplet', name: 'Droplet', spriteKey: 'arrow_droplet', source: 'shop', cost: 1600 },
	{ id: 'mecha', name: 'Mecha', spriteKey: 'arrow_mecha', source: 'shop', cost: 1800 },
	{ id: 'kite', name: 'Kite', spriteKey: 'arrow_kite', source: 'shop', cost: 2000 },
	{ id: 'comet', name: 'Comet', spriteKey: 'arrow_comet', source: 'shop', cost: 2200 },
	{ id: 'reticle', name: 'Reticle', spriteKey: 'arrow_reticle', source: 'shop', cost: 2400 },
	{ id: 'pixel', name: 'Pixel', spriteKey: 'arrow_pixel', source: 'shop', cost: 2600 },
	{ id: 'triorb', name: 'Tri-Orb', spriteKey: 'arrow_triorb', source: 'shop', cost: 2900 },
	{ id: 'ghost', name: 'Ghost', spriteKey: 'arrow_ghost', source: 'shop', cost: 3200 },
	{
		id: 'shuriken',
		name: 'Shuriken',
		spriteKey: 'arrow_shuriken',
		source: 'level',
		cost: 0,
		unlockLevel: 10,
		premium: true
	},
	{
		id: 'rocket',
		name: 'Rocket',
		spriteKey: 'arrow_rocket',
		source: 'level',
		cost: 0,
		unlockLevel: 15,
		premium: true
	},
	{
		id: 'spinner',
		name: 'Spinner',
		spriteKey: 'arrow_spinner',
		source: 'level',
		cost: 0,
		unlockLevel: 25,
		premium: true
	}
];

/** 12 distinct trail rendering styles (baked repeat-wrapped textures in Phase 3 Task 7). */
export const SW_TRAIL_CATALOG: readonly SwTrailItem[] = [
	{ id: 'solid', name: 'Solid Core', style: 'solid', alpha: 0.94, source: 'free', cost: 0 },
	{ id: 'frost', name: 'Frost Fade', style: 'fade', alpha: 0.78, source: 'shop', cost: 400 },
	{
		id: 'dashed',
		name: 'Dashed Beam',
		style: 'dashed',
		alpha: 0.95,
		source: 'level',
		cost: 0,
		unlockLevel: 3
	},
	{
		id: 'double',
		name: 'Dual Rail',
		style: 'double',
		alpha: 0.92,
		source: 'level',
		cost: 0,
		unlockLevel: 7
	},
	{ id: 'neon', name: 'Neon Glow', style: 'neon', alpha: 1.0, source: 'shop', cost: 1000 },
	{ id: 'dots', name: 'Pulse Dots', style: 'dots', alpha: 0.95, source: 'shop', cost: 1250 },
	{ id: 'zigzag', name: 'Zigzag Bolt', style: 'zigzag', alpha: 0.95, source: 'shop', cost: 1500 },
	{ id: 'cross', name: 'Cross Stitch', style: 'cross', alpha: 0.92, source: 'shop', cost: 1750 },
	{ id: 'chain', name: 'Link Chain', style: 'chain', alpha: 0.9, source: 'shop', cost: 2200 },
	{
		id: 'tapered',
		name: 'Blade Taper',
		style: 'tapered',
		alpha: 0.95,
		source: 'shop',
		cost: 2800,
		premium: true
	},
	{
		id: 'plasma',
		name: 'Plasma Stream',
		style: 'plasma',
		alpha: 0.96,
		source: 'level',
		cost: 0,
		unlockLevel: 18,
		premium: true
	},
	{
		id: 'prism',
		name: 'Rainbow Prism',
		style: 'prism',
		alpha: 1.0,
		source: 'level',
		cost: 0,
		unlockLevel: 30,
		premium: true
	}
];

/** 16 color swatches (12 solid + 4 multi-stop gradient skins). */
export const SW_COLOR_CATALOG: readonly SwColorItem[] = [
	{ id: 'cyan', name: 'Glacier Cyan', hex: 0x68c3c9, css: '#68c3c9', source: 'free', cost: 0 },
	{ id: 'white', name: 'Pure White', hex: 0xffffff, css: '#ffffff', source: 'shop', cost: 350 },
	{
		id: 'cobalt',
		name: 'Cobalt Hull',
		hex: 0x4f86c6,
		css: '#4f86c6',
		source: 'level',
		cost: 0,
		unlockLevel: 2
	},
	{ id: 'indigo', name: 'Indigo', hex: 0x6c7ae0, css: '#6c7ae0', source: 'shop', cost: 600 },
	{ id: 'emerald', name: 'Emerald', hex: 0x22c55e, css: '#22c55e', source: 'shop', cost: 750 },
	{ id: 'amber', name: 'Amber', hex: 0xf59e0b, css: '#f59e0b', source: 'shop', cost: 900 },
	{ id: 'crimson', name: 'Crimson', hex: 0xe05a55, css: '#e05a55', source: 'shop', cost: 1100 },
	{ id: 'violet', name: 'Violet', hex: 0xa855f7, css: '#a855f7', source: 'shop', cost: 1400 },
	{ id: 'rose', name: 'Rose', hex: 0xf43f5e, css: '#f43f5e', source: 'shop', cost: 1700 },
	{ id: 'teal', name: 'Deep Teal', hex: 0x14b8a6, css: '#14b8a6', source: 'shop', cost: 2000 },
	{ id: 'gold', name: 'Solar Gold', hex: 0xffd700, css: '#ffd700', source: 'shop', cost: 3000 },
	{ id: 'platinum', name: 'Platinum', hex: 0xdbeafe, css: '#dbeafe', source: 'shop', cost: 4000 },
	{
		id: 'aurora',
		name: 'Aurora Prism',
		hex: 0x38f9ff,
		css: 'linear-gradient(135deg, #22c55e, #38f9ff, #818cf8)',
		gradientStops: ['#22c55e', '#38f9ff', '#818cf8'],
		source: 'level',
		cost: 0,
		unlockLevel: 12,
		premium: true
	},
	{
		id: 'vapor',
		name: 'Vapor Wave',
		hex: 0xf472b6,
		css: 'linear-gradient(135deg, #38bdf8, #a855f7, #f472b6)',
		gradientStops: ['#38bdf8', '#a855f7', '#f472b6'],
		source: 'shop',
		cost: 5000,
		premium: true
	},
	{
		id: 'magma',
		name: 'Magma Core',
		hex: 0xff6b35,
		css: 'linear-gradient(135deg, #7f1d1d, #f97316, #fde047)',
		gradientStops: ['#7f1d1d', '#f97316', '#fde047'],
		source: 'level',
		cost: 0,
		unlockLevel: 20,
		premium: true
	},
	{
		id: 'rainbow',
		name: 'Chroma Burst',
		hex: 0xffffff,
		css: 'linear-gradient(135deg, #ef4444, #f59e0b, #22c55e, #38bdf8, #a855f7)',
		gradientStops: ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7'],
		source: 'shop',
		cost: 7000,
		premium: true
	}
];

export const DAILY_WHEEL_REWARDS: readonly number[] = [250, 300, 400, 500, 650, 750, 1000];

export function tierDiamondMultiplier(diff: DifficultyTier): number {
	switch (diff) {
		case 'green':
			return 1;
		case 'yellow':
			return 2;
		case 'orange':
			return 3;
		case 'red':
		case 'purple':
			return 5;
	}
}

export function tierClearBonus(diff: DifficultyTier): number {
	switch (diff) {
		case 'green':
			return 50;
		case 'yellow':
			return 100;
		case 'orange':
			return 200;
		case 'red':
		case 'purple':
			return 400;
	}
}

/**
 * Computes anti-farm personal-best delta diamond reward for a Classic run.
 * Replaying below `prevBestPct` strictly yields 0 PB-delta diamonds.
 */
export function computeClassicRunReward(
	prevBestPct: number,
	runPct: number,
	diff: DifficultyTier
): number {
	const safePrev = Math.max(0, Math.min(100, Math.floor(prevBestPct)));
	const safeRun = Math.max(0, Math.min(100, Math.floor(runPct)));
	const deltaPct = Math.max(0, safeRun - safePrev);
	const base = deltaPct * tierDiamondMultiplier(diff);
	const bonus = safeRun === 100 && safePrev < 100 ? tierClearBonus(diff) : 0;
	return base + bonus;
}

export function getUtcDayString(nowMs = Date.now()): string {
	return new Date(nowMs).toISOString().slice(0, 10);
}

export function canClaimDailyWheel(state: SpaceWavesSaveData, nowMs = Date.now()): boolean {
	return state.lastDailySpinUtcDay !== getUtcDayString(nowMs);
}

/** Grants strictly one weighted spin per UTC calendar day (`250–1,000 ◆`). */
export function claimDailyWheel(
	state: SpaceWavesSaveData,
	roll01: number,
	nowMs = Date.now()
): DailySpinResult | null {
	const utcDay = getUtcDayString(nowMs);
	if (state.lastDailySpinUtcDay === utcDay) return null;
	const clamped = Math.max(0, Math.min(0.999999, roll01));
	const idx = Math.floor(clamped * DAILY_WHEEL_REWARDS.length);
	const awarded = DAILY_WHEEL_REWARDS[idx];
	return {
		awarded,
		utcDay,
		state: {
			...state,
			diamonds: state.diamonds + awarded,
			lastDailySpinUtcDay: utcDay
		}
	};
}

export function findCatalogItem(
	category: ShopCategory,
	itemId: string
): SwArrowItem | SwTrailItem | SwColorItem | null {
	if (category === 'arrows') return SW_ARROW_CATALOG.find((x) => x.id === itemId) ?? null;
	if (category === 'trails') return SW_TRAIL_CATALOG.find((x) => x.id === itemId) ?? null;
	return SW_COLOR_CATALOG.find((x) => x.id === itemId) ?? null;
}

export function findCatalogCost(category: ShopCategory, itemId: string): number | null {
	const item = findCatalogItem(category, itemId);
	return item ? item.cost : null;
}

export function purchaseOrEquipCosmetic(
	state: SpaceWavesSaveData,
	category: ShopCategory,
	itemId: string
): SpaceWavesSaveData | null {
	const item = findCatalogItem(category, itemId);
	if (!item) return null;

	const ownedList = state.ownedSkins[category];
	const alreadyOwned = ownedList.includes(itemId);
	if (!alreadyOwned) {
		if (item.source === 'level') return null;
		if (state.diamonds < item.cost) return null;
	}

	const equipKey = category === 'arrows' ? 'arrow' : category === 'trails' ? 'trail' : 'color';
	return {
		...state,
		diamonds: alreadyOwned ? state.diamonds : state.diamonds - item.cost,
		ownedSkins: {
			...state.ownedSkins,
			[category]: alreadyOwned ? ownedList : [...ownedList, itemId]
		},
		equipped: {
			...state.equipped,
			[equipKey]: itemId
		}
	};
}

export function equipOwnedCosmetic(
	state: SpaceWavesSaveData,
	category: ShopCategory,
	itemId: string
): SpaceWavesSaveData | null {
	if (!state.ownedSkins[category].includes(itemId)) return null;
	const equipKey = category === 'arrows' ? 'arrow' : category === 'trails' ? 'trail' : 'color';
	return {
		...state,
		equipped: {
			...state.equipped,
			[equipKey]: itemId
		}
	};
}

export function unlockSpecialWorld(
	state: SpaceWavesSaveData,
	worldId: string
): SpaceWavesSaveData | null {
	if (worldId !== SPECIAL_WORLD_ID) return null;
	if (state.unlockedWorlds.includes(worldId)) return state;
	if (state.playerLevel >= SPECIAL_WORLD_UNLOCK_LEVEL) {
		return { ...state, unlockedWorlds: [...state.unlockedWorlds, worldId] };
	}
	if (state.diamonds < SPECIAL_WORLD_COST) return null;
	return {
		...state,
		diamonds: state.diamonds - SPECIAL_WORLD_COST,
		unlockedWorlds: [...state.unlockedWorlds, worldId]
	};
}

export interface RunXpOutcome {
	readonly state: SpaceWavesSaveData;
	readonly prevLevel: number;
	readonly nextLevel: number;
	readonly xpGained: number;
	readonly unlockedItems: readonly LevelMilestoneUnlock[];
	readonly specialWorldUnlocked: boolean;
}

/** Applies XP, computes level-ups, and auto-unlocks milestone cosmetics & Special World at Lv.15. */
export function applyRunXpAndUnlocks(state: SpaceWavesSaveData, xpGain: number): RunXpOutcome {
	const safeGain = Number.isFinite(xpGain) ? Math.max(0, Math.floor(xpGain)) : 0;
	const prevLevel = state.playerLevel;
	const nextXp = state.xp + safeGain;
	const nextProgress = levelFromXp(nextXp);
	const nextLevel = Math.max(prevLevel, nextProgress.level);
	const unlockedItems = detectLevelUpUnlocks(prevLevel, nextLevel);

	const arrows = new Set(state.ownedSkins.arrows);
	const trails = new Set(state.ownedSkins.trails);
	const colors = new Set(state.ownedSkins.colors);
	for (const m of unlockedItems) {
		if (m.category === 'arrows') arrows.add(m.itemId);
		else if (m.category === 'trails') trails.add(m.itemId);
		else colors.add(m.itemId);
	}

	let unlockedWorlds = state.unlockedWorlds;
	let specialWorldUnlocked = false;
	if (nextLevel >= SPECIAL_WORLD_UNLOCK_LEVEL && !unlockedWorlds.includes(SPECIAL_WORLD_ID)) {
		unlockedWorlds = [...unlockedWorlds, SPECIAL_WORLD_ID];
		specialWorldUnlocked = true;
	}

	return {
		state: {
			...state,
			xp: nextXp,
			playerLevel: nextLevel,
			unlockedWorlds,
			ownedSkins: {
				arrows: [...arrows],
				trails: [...trails],
				colors: [...colors]
			}
		},
		prevLevel,
		nextLevel,
		xpGained: safeGain,
		unlockedItems,
		specialWorldUnlocked
	};
}

export function createDefaultSaveData(): SpaceWavesSaveData {
	return {
		schemaVersion: 2,
		diamonds: 0,
		xp: 0,
		playerLevel: 1,
		raceDifficulty: 'easy',
		classicBestPct: {},
		classicCleanClear: {},
		claimedDiamonds: {},
		endlessBestMeters: 0,
		raceWins: 0,
		unlockedWorlds: ['world1', 'world2', 'world3'],
		ownedSkins: {
			arrows: ['classic'],
			trails: ['solid'],
			colors: ['cyan']
		},
		equipped: {
			arrow: 'classic',
			trail: 'solid',
			color: 'cyan'
		},
		lastDailySpinUtcDay: null,
		settings: {
			musicVol: 0.55,
			sfxVol: 0.8,
			reducedFlash: false,
			screenShake: true,
			themeId: 'deep-space'
		}
	};
}
