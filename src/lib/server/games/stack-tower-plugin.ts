import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import {
	maxPossibleScoreForHeight,
	MIN_MS_PER_FLOOR
} from '#lib/games/stack-tower/game/constants.js';
import {
	extractStackTowerMetrics,
	mergeStackTowerSaves,
	parseStackTowerSave,
	STACK_TOWER_SAVE_SCHEMA_VERSION,
	stackTowerSaveDescriptor
} from '#lib/games/stack-tower/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

const MAX_HEIGHT = 2000;
const VALID_BOARDS = new Set(['classic', 'rush']);

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	const boardKey = typeof raw.boardKey === 'string' ? raw.boardKey : '';
	const value = typeof raw.value === 'number' ? raw.value : NaN;
	const rawMeta = raw.meta;
	if (!VALID_BOARDS.has(boardKey)) return null;
	if (!Number.isFinite(value) || value < 0) return null;
	const score = Math.floor(value);
	const meta = isPlainRecord(rawMeta) ? rawMeta : {};
	const heightRaw =
		typeof meta.height === 'number' && Number.isFinite(meta.height) ? meta.height : 0;
	const height = Math.floor(heightRaw);
	if (height < 0 || height > MAX_HEIGHT) return null;
	if (score > maxPossibleScoreForHeight(height)) return null;

	const maxComboRaw =
		typeof meta.maxCombo === 'number' && Number.isFinite(meta.maxCombo) ? meta.maxCombo : 0;
	const maxCombo = Math.max(0, Math.min(height, Math.floor(maxComboRaw)));
	const perfectRaw =
		typeof meta.perfectCount === 'number' && Number.isFinite(meta.perfectCount)
			? meta.perfectCount
			: 0;
	const perfectCount = Math.max(0, Math.min(height, Math.floor(perfectRaw)));
	const medal = height >= 50 ? 'gold' : height >= 25 ? 'silver' : height >= 10 ? 'bronze' : 'none';

	return {
		boardKey,
		direction: 'desc',
		value: score,
		formattedValue: `${height}F · ${score}`,
		pointsEarned: Math.min(180, height * 2),
		meta: { mode: boardKey, height, maxCombo, perfectCount, medal }
	};
}

export const stackTowerServerPlugin: GameServerPlugin = {
	slug: 'stack-tower',
	schemaVersion: STACK_TOWER_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseStackTowerSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: stackTowerSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeStackTowerSaves(
			parseStackTowerSave(incoming),
			parseStackTowerSave(existing)
		);
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: stackTowerSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractStackTowerMetrics(parseStackTowerSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		const height =
			typeof validated.meta.height === 'number' && Number.isFinite(validated.meta.height)
				? validated.meta.height
				: 0;
		return Math.max(600, Math.floor(height * MIN_MS_PER_FLOOR));
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		for (const s of scores) {
			const h = typeof s.meta.height === 'number' ? s.meta.height : 0;
			arcadePoints += Math.min(200, h * 3);
		}
		return { arcadePoints, raceWins: 0 };
	}
};
