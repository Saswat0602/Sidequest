import type { GameServerPlugin } from '#lib/server/games/types.js';
import {
	extractSpaceWavesMetrics,
	mergeSpaceWavesSaves,
	parseSpaceWavesSave,
	SPACE_WAVES_SAVE_SCHEMA_VERSION,
	spaceWavesSaveDescriptor
} from '#lib/games/space-waves/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const spaceWavesServerPlugin: GameServerPlugin = {
	slug: 'space-waves',
	schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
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

	validateScore() {
		// Implemented fully in Phase 4 (Task 15) before public launch.
		return null;
	},

	computeRankingContribution() {
		return { arcadePoints: 0 };
	}
};
