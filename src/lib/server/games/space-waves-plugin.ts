import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { DifficultyTier, GameMode } from '#lib/games/space-waves/game/types.js';
import {
	computeMinClassicRunMs,
	computeMinEndlessRunMs,
	SW_BOARD_CLASSIC,
	SW_BOARD_ENDLESS,
	SW_BOARD_RACE,
	SW_MAX_CLASSIC_PCT,
	SW_MAX_ENDLESS_METERS
} from '#lib/games/space-waves/game/rules.js';
import {
	applyRunXpAndUnlocks,
	computeClassicRunReward,
	findCatalogItem,
	purchaseOrEquipCosmetic
} from '#lib/games/space-waves/progression/economy.js';
import {
	computeXpForRun,
	levelFromXp,
	type RaceDifficulty
} from '#lib/games/space-waves/progression/leveling.js';
import {
	extractSpaceWavesMetrics,
	mergeSpaceWavesSaves,
	parseSpaceWavesSave,
	SPACE_WAVES_SAVE_SCHEMA_VERSION,
	spaceWavesSaveDescriptor
} from '#lib/games/space-waves/progression/save.js';
import type { ShopCategory, SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

const VALID_CATEGORIES = new Set<ShopCategory>(['arrows', 'trails', 'colors']);
const VALID_RACE_DIFFS = new Set<RaceDifficulty>(['easy', 'medium', 'hard']);

function hasSpoofedV2Fields(raw: Record<string, unknown>): boolean {
	if (raw.xp !== undefined) {
		if (typeof raw.xp !== 'number' || !Number.isFinite(raw.xp) || raw.xp < 0) return true;
	}
	if (raw.playerLevel !== undefined) {
		if (
			typeof raw.playerLevel !== 'number' ||
			!Number.isFinite(raw.playerLevel) ||
			raw.playerLevel < 1
		) {
			return true;
		}
		if (typeof raw.xp === 'number' && Number.isFinite(raw.xp) && raw.xp >= 0) {
			const expected = levelFromXp(raw.xp).level;
			if (Math.floor(raw.playerLevel) > expected) return true;
		}
	}
	if (raw.raceDifficulty !== undefined) {
		if (
			typeof raw.raceDifficulty !== 'string' ||
			!VALID_RACE_DIFFS.has(raw.raceDifficulty as RaceDifficulty)
		) {
			return true;
		}
	}
	return false;
}

/**
 * Server-authoritative purchase validator: enforces exact catalog pricing, blocks
 * level-only skins from diamond purchase, and prevents duplicate ownership charges.
 */
export function validateSpaceWavesPurchase(
	rawState: unknown,
	category: unknown,
	itemId: unknown
): { readonly state: SpaceWavesSaveData; readonly cost: number } | null {
	if (typeof category !== 'string' || !VALID_CATEGORIES.has(category as ShopCategory)) return null;
	if (typeof itemId !== 'string' || !itemId) return null;
	const cat = category as ShopCategory;
	const item = findCatalogItem(cat, itemId);
	if (!item || item.source === 'level') return null;

	const state = parseSpaceWavesSave(rawState);
	if (state.ownedSkins[cat].includes(itemId)) return null;
	const updated = purchaseOrEquipCosmetic(state, cat, itemId);
	if (!updated) return null;
	return { state: updated, cost: item.cost };
}

export interface ServerRunRewardInput {
	readonly mode: GameMode;
	readonly levelId: string;
	readonly difficulty: DifficultyTier;
	readonly progressPct: number;
	readonly meters: number;
	readonly diamondsPicked: number;
	readonly starCoinsPicked?: number;
	readonly won: boolean;
	readonly racePlace?: number;
}

/**
 * Server-authoritative run reward calculator: computes XP, level-up milestone unlocks,
 * and anti-farm PB-delta diamonds cleanly (strictly rejecting Practice runs).
 */
export function computeAndApplySpaceWavesRunReward(
	rawState: unknown,
	input: ServerRunRewardInput
): {
	readonly state: SpaceWavesSaveData;
	readonly diamondsEarned: number;
	readonly xpGained: number;
	readonly leveledUp: boolean;
} | null {
	if (input.mode === 'practice') return null;
	const state = parseSpaceWavesSave(rawState);
	const prevBest = state.classicBestPct[input.levelId] ?? 0;
	const safePct = Math.max(0, Math.min(SW_MAX_CLASSIC_PCT, Math.floor(input.progressPct)));
	const safeMeters = Math.max(0, Math.min(SW_MAX_ENDLESS_METERS, Math.floor(input.meters)));
	const safeDiamonds = Math.max(0, Math.min(20, Math.floor(input.diamondsPicked)));
	const safeCoins = Math.max(0, Math.min(5, Math.floor(input.starCoinsPicked ?? 0)));

	let pbDiamonds = 0;
	let nextClassicBest = state.classicBestPct;
	let nextClean = state.classicCleanClear;
	let nextEndlessBest = state.endlessBestMeters;

	if (input.mode === 'classic') {
		pbDiamonds = computeClassicRunReward(prevBest, safePct, input.difficulty);
		nextClassicBest = { ...state.classicBestPct, [input.levelId]: Math.max(prevBest, safePct) };
		if (input.won && safePct === 100) {
			nextClean = { ...state.classicCleanClear, [input.levelId]: true };
		}
	} else if (input.mode === 'endless') {
		nextEndlessBest = Math.max(state.endlessBestMeters, safeMeters);
	}

	const pickupDiamonds = safeDiamonds * 10 + safeCoins * 25;
	const diamondsEarned = pbDiamonds + pickupDiamonds;
	const xpGained = computeXpForRun({
		mode: input.mode,
		difficulty: input.difficulty,
		progressPct: safePct,
		meters: safeMeters,
		diamondsPicked: safeDiamonds,
		starCoinsPicked: safeCoins,
		won: input.won,
		racePlace: input.racePlace,
		raceDifficulty: state.raceDifficulty,
		isNewPb: input.mode === 'classic' && safePct > prevBest
	});

	const xpOutcome = applyRunXpAndUnlocks(
		{
			...state,
			diamonds: state.diamonds + diamondsEarned,
			classicBestPct: nextClassicBest,
			classicCleanClear: nextClean,
			endlessBestMeters: nextEndlessBest
		},
		xpGained
	);

	return {
		state: xpOutcome.state,
		diamondsEarned,
		xpGained,
		leveledUp: xpOutcome.nextLevel > xpOutcome.prevLevel
	};
}

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	const boardKey = typeof raw.boardKey === 'string' ? raw.boardKey : '';
	const value = raw.value;
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;

	const metaRaw = isPlainRecord(raw.meta) ? raw.meta : {};
	// Reject Practice runs on all ranked boards.
	if (metaRaw.mode === 'practice' || metaRaw.practice === true) return null;

	if (boardKey === SW_BOARD_ENDLESS) {
		const meters = Math.floor(value);
		if (meters <= 0 || meters > SW_MAX_ENDLESS_METERS) return null;
		return {
			boardKey,
			direction: 'desc',
			value: meters,
			formattedValue: `${meters}m`,
			pointsEarned: Math.min(200, Math.floor(meters / 10)),
			meta: { mode: 'endless' }
		};
	}

	if (boardKey === SW_BOARD_CLASSIC) {
		const pct = Math.floor(value);
		if (pct <= 0 || pct > SW_MAX_CLASSIC_PCT) return null;
		const levelId =
			typeof metaRaw.levelId === 'string' && /^[a-z0-9_-]{1,32}$/i.test(metaRaw.levelId)
				? metaRaw.levelId
				: 'unknown';
		return {
			boardKey,
			direction: 'desc',
			value: pct,
			formattedValue: `${pct}%`,
			pointsEarned: pct === 100 ? 60 : Math.floor(pct * 0.4),
			meta: { mode: 'classic', levelId, clean: metaRaw.clean === true }
		};
	}

	if (boardKey === SW_BOARD_RACE) {
		const place = Math.floor(value);
		if (place < 1 || place > 6) return null;
		return {
			boardKey,
			direction: 'asc',
			value: place,
			formattedValue: `#${place}`,
			pointsEarned: place === 1 ? 80 : Math.max(10, (7 - place) * 10),
			meta: { mode: 'race' }
		};
	}

	return null;
}

export const spaceWavesServerPlugin: GameServerPlugin = {
	slug: 'space-waves',
	schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		if (hasSpoofedV2Fields(raw)) return null;
		const parsed = parseSpaceWavesSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: spaceWavesSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeSpaceWavesSaves(
			parseSpaceWavesSave(incoming),
			parseSpaceWavesSave(existing)
		);
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: spaceWavesSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractSpaceWavesMetrics(parseSpaceWavesSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		if (validated.boardKey === SW_BOARD_ENDLESS) {
			return computeMinEndlessRunMs(validated.value);
		}
		if (validated.boardKey === SW_BOARD_CLASSIC) {
			return computeMinClassicRunMs(validated.value);
		}
		return 1500;
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		let raceWins = 0;
		for (const s of scores) {
			if (s.boardKey === SW_BOARD_ENDLESS) {
				arcadePoints += Math.min(250, Math.floor(s.value / 4));
			} else if (s.boardKey === SW_BOARD_CLASSIC) {
				arcadePoints += Math.min(100, s.value);
			} else if (s.boardKey === SW_BOARD_RACE && s.value === 1) {
				raceWins += 1;
				arcadePoints += 50;
			}
		}
		return { arcadePoints, raceWins };
	}
};
