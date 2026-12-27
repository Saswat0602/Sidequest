import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { PurchaseRequest } from '#lib/platform/progression/economy.js';
import { BLADE_PROFILES, isBladeId } from '#lib/games/flip-slice/game/blades.js';
import { FLIP_SLICE_MAX_SCORE } from '#lib/games/flip-slice/game/constants.js';
import {
	computeFlipSliceMaxPlausibleScore,
	computeMinFlipSliceRunMs,
	evaluateFlipSliceMedal
} from '#lib/games/flip-slice/game/rules.js';
import {
	extractFlipSliceMetrics,
	FLIP_SLICE_SAVE_SCHEMA_VERSION,
	flipSliceSaveDescriptor,
	mergeFlipSliceSaves,
	parseFlipSliceSave,
	purchaseBladeLocal
} from '#lib/games/flip-slice/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	if (raw.boardKey !== 'endless' && raw.boardKey !== 'campaign') return null;
	if (
		typeof raw.value !== 'number' ||
		!Number.isFinite(raw.value) ||
		raw.value < 0 ||
		raw.value > FLIP_SLICE_MAX_SCORE
	) {
		return null;
	}
	const score = Math.floor(raw.value);
	const meta = isPlainRecord(raw.meta) ? raw.meta : {};
	const mode = raw.boardKey;
	const stage = Math.max(
		1,
		Math.min(
			100,
			Math.floor(typeof meta.stage === 'number' && Number.isFinite(meta.stage) ? meta.stage : 1)
		)
	);
	const slices = Math.max(
		0,
		Math.min(
			400,
			Math.floor(typeof meta.slices === 'number' && Number.isFinite(meta.slices) ? meta.slices : 0)
		)
	);
	const maxCombo = Math.max(
		0,
		Math.min(
			400,
			Math.floor(
				typeof meta.maxCombo === 'number' && Number.isFinite(meta.maxCombo) ? meta.maxCombo : 0
			)
		)
	);
	const gateMultiplier = Math.max(
		1,
		Math.min(
			20,
			Math.floor(
				typeof meta.gateMultiplier === 'number' && Number.isFinite(meta.gateMultiplier)
					? meta.gateMultiplier
					: 1
			)
		)
	);
	const finishMultiplier = Math.max(
		1,
		Math.min(
			10,
			Math.floor(
				typeof meta.finishMultiplier === 'number' && Number.isFinite(meta.finishMultiplier)
					? meta.finishMultiplier
					: 1
			)
		)
	);
	const durationMs = Math.max(
		0,
		Math.min(
			3_600_000,
			Math.floor(
				typeof meta.durationMs === 'number' && Number.isFinite(meta.durationMs)
					? meta.durationMs
					: 0
			)
		)
	);
	if (durationMs < computeMinFlipSliceRunMs(stage - 1, mode)) return null;

	const maxPlausible = computeFlipSliceMaxPlausibleScore(
		slices,
		gateMultiplier,
		finishMultiplier,
		durationMs
	);
	if (score > maxPlausible) return null;

	const blade = isBladeId(meta.blade) ? meta.blade : 'tactical_tanto';
	const medal = evaluateFlipSliceMedal(score, mode);
	return {
		boardKey: mode,
		direction: 'desc',
		value: score,
		formattedValue: `${score.toLocaleString('en-US')} pts`,
		pointsEarned: Math.min(240, Math.floor(score / 180) + stage * 4),
		meta: { stage, slices, maxCombo, gateMultiplier, finishMultiplier, blade, medal }
	};
}

export const flipSliceServerPlugin: GameServerPlugin = {
	slug: 'flip-slice',
	schemaVersion: FLIP_SLICE_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseFlipSliceSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: flipSliceSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeFlipSliceSaves(parseFlipSliceSave(incoming), parseFlipSliceSave(existing));
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: flipSliceSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractFlipSliceMetrics(parseFlipSliceSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		const stage = typeof validated.meta.stage === 'number' ? validated.meta.stage : 1;
		const mode = validated.boardKey === 'endless' ? 'endless' : 'campaign';
		return computeMinFlipSliceRunMs(stage - 1, mode);
	},

	validatePurchase(state: Record<string, unknown>, request: PurchaseRequest, _now: Date) {
		void _now;
		if (request.kind !== 'item' || !isBladeId(request.itemId)) {
			return { ok: false, status: 400, error: 'Invalid blade request.' };
		}
		const current = parseFlipSliceSave(state);
		const spec = BLADE_PROFILES[request.itemId];
		if (current.unlockedBlades.includes(spec.id)) {
			return { ok: false, status: 409, error: 'Blade already owned.' };
		}
		const updated = purchaseBladeLocal(current, spec.id);
		if (!updated) {
			return { ok: false, status: 400, error: 'Not enough Coins.' };
		}
		return {
			ok: true,
			duplicate: false,
			coinsSpent: spec.costCoins,
			wallet: {
				xp: 0,
				level: 1,
				coins: updated.coins,
				lifetimeCoins: updated.coins + spec.costCoins,
				recentPurchaseIds: [request.purchaseId]
			},
			state: updated as unknown as Record<string, unknown>,
			resumeSummary: flipSliceSaveDescriptor.summarize(updated)
		};
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		for (const s of scores) {
			arcadePoints += Math.min(240, Math.floor(s.value / 250));
		}
		return { arcadePoints, raceWins: 0 };
	}
};
