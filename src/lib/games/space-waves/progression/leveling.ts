import type { DifficultyTier, GameMode } from '#lib/games/space-waves/game/types.js';

export type RaceDifficulty = 'easy' | 'medium' | 'hard';

export const SW_MAX_PLAYER_LEVEL = 30;
export const SPECIAL_WORLD_UNLOCK_LEVEL = 15;

export interface LevelProgress {
	readonly level: number;
	readonly totalXp: number;
	readonly currentLevelXp: number;
	readonly nextLevelXp: number;
	readonly progress01: number;
	readonly isMaxLevel: boolean;
}

export interface LevelMilestoneUnlock {
	readonly level: number;
	readonly category: 'arrows' | 'trails' | 'colors';
	readonly itemId: string;
	readonly label: string;
}

/** Deterministic milestone cosmetics unlocked automatically when leveling up. */
export const SW_LEVEL_MILESTONES: readonly LevelMilestoneUnlock[] = [
	{ level: 2, category: 'colors', itemId: 'cobalt', label: 'Cobalt Hull' },
	{ level: 3, category: 'trails', itemId: 'dashed', label: 'Dashed Trail' },
	{ level: 5, category: 'arrows', itemId: 'dart', label: 'Dart Arrow' },
	{ level: 7, category: 'trails', itemId: 'double', label: 'Dual Rail Trail' },
	{ level: 10, category: 'arrows', itemId: 'shuriken', label: 'Shuriken Arrow' },
	{ level: 12, category: 'colors', itemId: 'aurora', label: 'Aurora Prism' },
	{ level: 15, category: 'arrows', itemId: 'rocket', label: 'Rocket Arrow' },
	{ level: 18, category: 'trails', itemId: 'plasma', label: 'Plasma Ribbon' },
	{ level: 20, category: 'colors', itemId: 'magma', label: 'Magma Core' },
	{ level: 25, category: 'arrows', itemId: 'spinner', label: 'Spinner Arrow' },
	{ level: 30, category: 'trails', itemId: 'prism', label: 'Rainbow Prism' }
];

/** Cumulative XP required to reach `level` (Lv.1 = 0, gentle early pace). */
export function xpForLevel(level: number): number {
	const safe = Math.max(1, Math.min(SW_MAX_PLAYER_LEVEL, Math.floor(level)));
	if (safe <= 1) return 0;
	let total = 0;
	for (let lv = 2; lv <= safe; lv += 1) {
		total += 120 + (lv - 2) * 55;
	}
	return total;
}

/** Derives player level and intra-level progress cleanly from total XP. */
export function levelFromXp(rawXp: number): LevelProgress {
	const totalXp = Number.isFinite(rawXp) ? Math.max(0, Math.floor(rawXp)) : 0;
	let level = 1;
	while (level < SW_MAX_PLAYER_LEVEL && totalXp >= xpForLevel(level + 1)) {
		level += 1;
	}
	if (level >= SW_MAX_PLAYER_LEVEL) {
		return {
			level: SW_MAX_PLAYER_LEVEL,
			totalXp,
			currentLevelXp: 0,
			nextLevelXp: 0,
			progress01: 1,
			isMaxLevel: true
		};
	}
	const floorXp = xpForLevel(level);
	const ceilXp = xpForLevel(level + 1);
	const span = Math.max(1, ceilXp - floorXp);
	const currentLevelXp = totalXp - floorXp;
	return {
		level,
		totalXp,
		currentLevelXp,
		nextLevelXp: span,
		progress01: Math.max(0, Math.min(1, currentLevelXp / span)),
		isMaxLevel: false
	};
}

function diffXpMultiplier(diff: DifficultyTier): number {
	switch (diff) {
		case 'green':
			return 1;
		case 'yellow':
			return 1.35;
		case 'orange':
			return 1.75;
		case 'red':
			return 2.25;
		case 'purple':
			return 2.75;
	}
}

export interface RunXpInput {
	readonly mode: GameMode;
	readonly difficulty: DifficultyTier;
	readonly progressPct: number;
	readonly meters: number;
	readonly diamondsPicked: number;
	readonly starCoinsPicked?: number;
	readonly won: boolean;
	readonly racePlace?: number;
	readonly raceDifficulty?: RaceDifficulty;
	readonly isNewPb?: boolean;
}

/** Pure XP reward calculator (Practice mode strictly yields 0 XP). */
export function computeXpForRun(input: RunXpInput): number {
	if (input.mode === 'practice') return 0;
	const coinBonus = Math.max(0, input.starCoinsPicked ?? 0) * 25;
	const diamondBonus = Math.max(0, input.diamondsPicked) * 4;

	if (input.mode === 'endless') {
		const distXp = Math.floor(Math.max(0, input.meters) * 0.6);
		return Math.max(5, distXp + coinBonus + diamondBonus);
	}

	if (input.mode === 'race') {
		const diffMult =
			input.raceDifficulty === 'hard' ? 1.6 : input.raceDifficulty === 'medium' ? 1.25 : 1.0;
		const place = Math.max(1, Math.min(6, Math.floor(input.racePlace ?? 6)));
		const base = input.won ? 40 + (7 - place) * 22 : Math.floor(input.progressPct * 0.45);
		return Math.max(5, Math.round(base * diffMult) + coinBonus + diamondBonus);
	}

	const pct = Math.max(0, Math.min(100, Math.floor(input.progressPct)));
	const mult = diffXpMultiplier(input.difficulty);
	const base = Math.round(pct * 0.7 * mult);
	const clearBonus = input.won ? Math.round(80 * mult) : 0;
	const pbBonus = input.isNewPb ? 20 : 0;
	return Math.max(pct > 0 ? 5 : 0, base + clearBonus + pbBonus + coinBonus + diamondBonus);
}

/** Returns every cosmetic milestone newly unlocked when advancing from `prevLevel` to `nextLevel`. */
export function detectLevelUpUnlocks(
	prevLevel: number,
	nextLevel: number
): readonly LevelMilestoneUnlock[] {
	if (nextLevel <= prevLevel) return [];
	return SW_LEVEL_MILESTONES.filter((m) => m.level > prevLevel && m.level <= nextLevel);
}

export function getMilestoneUnlockLevel(
	category: 'arrows' | 'trails' | 'colors',
	itemId: string
): number | null {
	const found = SW_LEVEL_MILESTONES.find((m) => m.category === category && m.itemId === itemId);
	return found ? found.level : null;
}

/** Calibrates Race AI rival deadbands & survival rates from selected difficulty tier. */
export function getRaceDifficultyParams(diff: RaceDifficulty): {
	readonly minDeadband: number;
	readonly maxDeadband: number;
	readonly minSurvival: number;
	readonly maxSurvival: number;
} {
	switch (diff) {
		case 'hard':
			return { minDeadband: 0.12, maxDeadband: 0.24, minSurvival: 0.85, maxSurvival: 0.96 };
		case 'medium':
			return { minDeadband: 0.18, maxDeadband: 0.34, minSurvival: 0.75, maxSurvival: 0.89 };
		default:
			return { minDeadband: 0.26, maxDeadband: 0.45, minSurvival: 0.62, maxSurvival: 0.8 };
	}
}
