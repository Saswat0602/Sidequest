import {
	getSavePolicy,
	readSaveCounters,
	type SaveOperations
} from '#lib/platform/progression/save-operations.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import type {
	GamePreferenceWrite,
	GameProgressWrite,
	GameStateDoc
} from '#lib/server/repositories/types.js';

type ValidatedState = NonNullable<ReturnType<GameServerPlugin['validateState']>>;

function writeSaveCounters(
	plugin: GameServerPlugin,
	validated: ValidatedState,
	counters: Readonly<Record<string, number>>
): ValidatedState {
	const keys = Object.keys(counters);
	if (keys.length === 0) return validated;
	const state = { ...validated.state };
	const recordCounter = getSavePolicy(plugin.slug)?.recordCounter;
	const records = recordCounter && isPlainRecord(state.records) ? { ...state.records } : null;
	for (const key of keys) {
		if (!key.startsWith('records.')) {
			state[key] = counters[key];
			continue;
		}
		if (!recordCounter || !records) continue;
		const recordKey = key.slice('records.'.length);
		const record = records[recordKey];
		if (isPlainRecord(record)) records[recordKey] = { ...record, [recordCounter]: counters[key] };
	}
	if (records) state.records = records;
	return plugin.validateState(state) ?? validated;
}

/** Rank reconciliation may establish a best score before the corresponding save is uploaded. */
export function preserveProgressCounters(
	plugin: GameServerPlugin,
	validated: ValidatedState,
	prior: Record<string, unknown>
): ValidatedState {
	return writeSaveCounters(plugin, validated, readSaveCounters(plugin.slug, prior));
}

export function prepareSavePreferences(
	slug: string,
	state: Record<string, unknown>,
	existing: GameStateDoc | null,
	operations: SaveOperations | null
): {
	state: Record<string, unknown>;
	preferenceWriters: Readonly<Record<string, GamePreferenceWrite>>;
} {
	const preferenceWriters = { ...existing?.preferenceWriters };
	const next = { ...state };
	const revision = (existing?.revision ?? 0) + 1;
	for (const key of getSavePolicy(slug)?.preferences ?? []) {
		const current = existing?.state[key];
		if (!operations) {
			if (state[key] !== current) preferenceWriters[key] = { revision };
			continue;
		}
		const writer = preferenceWriters[key];
		const edited = Object.hasOwn(operations.preferences, key);
		const changedSinceRead =
			writer && operations.baseRevision !== undefined && writer.revision > operations.baseRevision;
		const canApply =
			!existing ||
			(!changedSinceRead && current === operations.preferences[key]) ||
			writer?.streamId === operations.streamId;
		if (edited && canApply) {
			if (state[key] !== current)
				preferenceWriters[key] = { revision, streamId: operations.streamId };
		} else if (current !== undefined) next[key] = current;
	}
	return { state: next, preferenceWriters };
}

export function applySaveProgress(
	plugin: GameServerPlugin,
	validated: ValidatedState,
	existing: GameStateDoc | null,
	operations: SaveOperations,
	alreadyApplied: GameProgressWrite | null,
	userId: string
): { merged: ValidatedState; write: GameProgressWrite } {
	const saved = readSaveCounters(plugin.slug, existing?.state);
	const known = readSaveCounters(plugin.slug, validated.state);
	const recordLimits = plugin.progressRecordLimits?.(validated.state);
	const counters: Record<string, number> = {};
	const cumulative: Record<string, number> = {};
	for (const key of Object.keys(known)) {
		const previous = alreadyApplied?.counters[key] ?? 0;
		const submitted = operations.counters[key] ?? 0;
		const priorTotal = saved[key] ?? 0;
		const limit = recordLimits?.[key.slice('records.'.length)] ?? Number.MAX_SAFE_INTEGER;
		const baseline = Math.max(priorTotal, operations.legacyCounters?.[key] ?? 0);
		const delta = Math.max(0, submitted - previous);
		counters[key] = Math.max(priorTotal, Math.min(limit, baseline + delta));
		cumulative[key] = Math.max(previous, submitted);
	}
	return {
		merged: writeSaveCounters(plugin, validated, counters),
		write: {
			userId,
			gameSlug: plugin.slug,
			streamId: operations.streamId,
			sequence: operations.sequence,
			counters: cumulative
		}
	};
}
