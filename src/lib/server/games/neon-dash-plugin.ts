import { isStageId } from '#lib/games/neon-dash/game/stages.js';
import {
	dashSaveDescriptor,
	extractDashMetrics,
	type DashSave
} from '#lib/games/neon-dash/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin } from './types.js';

function envelope(state: DashSave) {
	return { state, resumeSummary: dashSaveDescriptor.summarize(state) };
}

export const neonDashPlugin: GameServerPlugin = {
	slug: dashSaveDescriptor.slug,
	schemaVersion: dashSaveDescriptor.schemaVersion,
	validateState: (raw) => (isPlainRecord(raw) ? envelope(dashSaveDescriptor.parse(raw)) : null),
	mergeStates: (incoming, existing) =>
		envelope(
			dashSaveDescriptor.merge(
				dashSaveDescriptor.parse(incoming),
				dashSaveDescriptor.parse(existing)
			)
		),
	affectsGlobalRanking: false,
	extractMetrics: (state) => extractDashMetrics(dashSaveDescriptor.parse(state)),
	validateScore: (raw) => {
		if (!isPlainRecord(raw) || !isPlainRecord(raw.meta)) return null;
		const { stageId } = raw.meta;
		const value = raw.value;
		if (
			!isStageId(stageId) ||
			raw.boardKey !== stageId ||
			typeof value !== 'number' ||
			!Number.isInteger(value) ||
			value < 1 ||
			value > 100
		)
			return null;
		return {
			boardKey: stageId,
			direction: 'desc',
			value,
			formattedValue: `${value}%`,
			pointsEarned: 0,
			meta: { stageId }
		};
	},
	getMinRunDurationMs: (validated) => Math.floor((validated.value / 100) * 4_000),
	computeRankingContribution: () => ({ arcadePoints: 0 })
};
