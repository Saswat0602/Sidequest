import {
	extractPongMetrics,
	mergeSave,
	parseSave,
	summarize,
	type PongSave
} from '#lib/games/ping-pong/progression/state.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin } from './types.js';
function envelope(state: PongSave) {
	return { state, resumeSummary: summarize(state) };
}
export const pingPongPlugin: GameServerPlugin = {
	slug: 'ping-pong',
	schemaVersion: 1,
	validateState: (raw) => (isPlainRecord(raw) ? envelope(parseSave(raw)) : null),
	mergeStates: (incoming, existing) =>
		envelope(mergeSave(parseSave(incoming), parseSave(existing))),
	validateScore: () => null,
	extractMetrics: (state) => extractPongMetrics(parseSave(state)),
	computeRankingContribution: () => ({ arcadePoints: 0 })
};
