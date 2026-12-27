import type { DifficultyTier } from '#lib/games/space-waves/game/types.js';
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

export const SW_ARROW_CATALOG: readonly SwArrowItem[] = [
	{ id: 'classic', name: 'Classic', spriteKey: 'arrow_classic', cost: 0 },
	{ id: 'cyber', name: 'Cyber', spriteKey: 'arrow_cyber', cost: 500 },
	{ id: 'plasma', name: 'Plasma', spriteKey: 'arrow_plasma', cost: 650 },
	{ id: 'viper', name: 'Viper', spriteKey: 'arrow_viper', cost: 850 },
	{ id: 'nova', name: 'Nova', spriteKey: 'arrow_nova', cost: 1200 },
	{ id: 'phantom', name: 'Phantom', spriteKey: 'arrow_phantom', cost: 1500 },
	{ id: 'mecha', name: 'Mecha', spriteKey: 'arrow_mecha', cost: 1800 },
	{ id: 'comet', name: 'Comet', spriteKey: 'arrow_comet', cost: 2200 },
	{ id: 'pixel', name: 'Pixel', spriteKey: 'arrow_pixel', cost: 2600 },
	{ id: 'ghost', name: 'Ghost', spriteKey: 'arrow_ghost', cost: 3200 },
	{ id: 'apex', name: 'Apex', spriteKey: 'arrow_nova', cost: 4200 },
	{ id: 'singularity', name: 'Singularity', spriteKey: 'arrow_phantom', cost: 6000 }
];

export const SW_TRAIL_CATALOG: readonly SwTrailItem[] = [
	{ id: 'solid', name: 'Solid Core', alpha: 0.92, cost: 0 },
	{ id: 'frost', name: 'Frost Beam', alpha: 0.72, cost: 400 },
	{ id: 'vapor', name: 'Vapor Stream', alpha: 0.56, cost: 700 },
	{ id: 'neon', name: 'Bright Neon', alpha: 1.0, cost: 1000 },
	{ id: 'trace', name: 'Ghost Trace', alpha: 0.38, cost: 1400 },
	{ id: 'pulse', name: 'Hyper Pulse', alpha: 0.85, cost: 1800 },
	{ id: 'prism', name: 'Prism Ribbon', alpha: 0.95, cost: 2500 },
	{ id: 'void', name: 'Void Line', alpha: 0.65, cost: 3500 }
];

export const SW_COLOR_CATALOG: readonly SwColorItem[] = [
	{ id: 'cyan', name: 'Glacier Cyan', hex: 0x68c3c9, css: '#68c3c9', cost: 0 },
	{ id: 'white', name: 'Pure White', hex: 0xffffff, css: '#ffffff', cost: 300 },
	{ id: 'cobalt', name: 'Cobalt', hex: 0x4f86c6, css: '#4f86c6', cost: 450 },
	{ id: 'indigo', name: 'Indigo', hex: 0x6c7ae0, css: '#6c7ae0', cost: 600 },
	{ id: 'emerald', name: 'Emerald', hex: 0x22c55e, css: '#22c55e', cost: 750 },
	{ id: 'amber', name: 'Amber', hex: 0xf59e0b, css: '#f59e0b', cost: 900 },
	{ id: 'crimson', name: 'Crimson', hex: 0xe05a55, css: '#e05a55', cost: 1100 },
	{ id: 'violet', name: 'Violet', hex: 0xa855f7, css: '#a855f7', cost: 1400 },
	{ id: 'rose', name: 'Rose', hex: 0xf43f5e, css: '#f43f5e', cost: 1700 },
	{ id: 'teal', name: 'Deep Teal', hex: 0x14b8a6, css: '#14b8a6', cost: 2000 },
	{ id: 'gold', name: 'Solar Gold', hex: 0xffd700, css: '#ffd700', cost: 3000 },
	{ id: 'platinum', name: 'Platinum', hex: 0xdbeafe, css: '#dbeafe', cost: 4500 }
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

export function findCatalogCost(category: ShopCategory, itemId: string): number | null {
	if (category === 'arrows') return SW_ARROW_CATALOG.find((x) => x.id === itemId)?.cost ?? null;
	if (category === 'trails') return SW_TRAIL_CATALOG.find((x) => x.id === itemId)?.cost ?? null;
	return SW_COLOR_CATALOG.find((x) => x.id === itemId)?.cost ?? null;
}

export function purchaseOrEquipCosmetic(
	state: SpaceWavesSaveData,
	category: ShopCategory,
	itemId: string
): SpaceWavesSaveData | null {
	const cost = findCatalogCost(category, itemId);
	if (cost === null) return null;

	const ownedList = state.ownedSkins[category];
	const alreadyOwned = ownedList.includes(itemId);
	if (!alreadyOwned && state.diamonds < cost) return null;

	const equipKey = category === 'arrows' ? 'arrow' : category === 'trails' ? 'trail' : 'color';
	return {
		...state,
		diamonds: alreadyOwned ? state.diamonds : state.diamonds - cost,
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

export function unlockSpecialWorld(
	state: SpaceWavesSaveData,
	worldId: string
): SpaceWavesSaveData | null {
	if (worldId !== SPECIAL_WORLD_ID) return null;
	if (state.unlockedWorlds.includes(worldId)) return state;
	if (state.diamonds < SPECIAL_WORLD_COST) return null;
	return {
		...state,
		diamonds: state.diamonds - SPECIAL_WORLD_COST,
		unlockedWorlds: [...state.unlockedWorlds, worldId]
	};
}

export function createDefaultSaveData(): SpaceWavesSaveData {
	return {
		schemaVersion: 1,
		diamonds: 0,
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
			musicVol: 0.7,
			sfxVol: 0.8,
			reducedFlash: false
		}
	};
}
