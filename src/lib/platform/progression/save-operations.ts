import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

interface SavePolicy {
	readonly counters?: readonly string[];
	readonly recordCounter?: string;
	readonly preferences: readonly string[];
}

const POLICIES: Readonly<Record<string, SavePolicy | undefined>> = {
	pacman: {
		counters: ['gamesPlayed', 'totalDotsEaten', 'totalGhostsEaten'],
		preferences: ['muted', 'showAiDebug']
	},
	shooter: {
		recordCounter: 'runs',
		preferences: ['muted', 'selectedArenaId', 'selectedWeaponId', 'fireMode', 'loadout']
	},
	'nebula-dash': {
		recordCounter: 'runs',
		preferences: [
			'muted',
			'selectedShipId',
			'selectedSkinId',
			'selectedFleetShip',
			'selectedDifficulty',
			'autoFire'
		]
	},
	skyhook: { recordCounter: 'clears', preferences: ['muted', 'selectedCourseId'] },
	'kerb-racing': {
		recordCounter: 'completedLaps',
		preferences: [
			'muted',
			'selectedTrackId',
			'selectedCarId',
			'selectedLiveryId',
			'selectedHandling',
			'atmosphere',
			'selectedMode',
			'raceLaps',
			'aiDifficulty',
			'gridRivals',
			'trackDirection',
			'racingLineEnabled',
			'transmission'
		]
	},
	'ping-pong': { preferences: ['muted', 'mode', 'ai', 'rules', 'target'] },
	'neon-dash': { preferences: ['muted', 'color'] }
};

export type SavePreference = string | number | boolean;

export interface SaveOperations {
	readonly streamId: string;
	readonly sequence: number;
	readonly baseRevision?: number;
	readonly counters: Readonly<Record<string, number>>;
	readonly legacyCounters?: Readonly<Record<string, number>>;
	readonly preferences: Readonly<Record<string, SavePreference>>;
}

export function getSavePolicy(slug: string): SavePolicy | undefined {
	return Object.hasOwn(POLICIES, slug) ? POLICIES[slug] : undefined;
}

export function parseSaveOperations(value: unknown): SaveOperations | null {
	if (!isPlainRecord(value)) return null;
	const { streamId, sequence, baseRevision, counters, preferences, legacyCounters } = value;
	const validCounters = (raw: unknown): raw is Record<string, number> =>
		isPlainRecord(raw) &&
		Object.values(raw).every(
			(count) => typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
		);
	if (
		typeof streamId !== 'string' ||
		!/^[a-zA-Z0-9_-]{8,64}$/.test(streamId) ||
		typeof sequence !== 'number' ||
		!Number.isSafeInteger(sequence) ||
		sequence < 1 ||
		(baseRevision !== undefined && !isSaveStateRevision(baseRevision)) ||
		!validCounters(counters) ||
		(legacyCounters !== undefined && !validCounters(legacyCounters)) ||
		!isPlainRecord(preferences) ||
		!Object.values(preferences).every(isSavePreference)
	)
		return null;
	return {
		streamId,
		sequence,
		...(baseRevision !== undefined ? { baseRevision } : {}),
		counters,
		preferences: preferences as Record<string, SavePreference>,
		...(legacyCounters ? { legacyCounters } : {})
	};
}

export function isSaveStateRevision(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isSavePreference(value: unknown): value is SavePreference {
	return (
		typeof value === 'string' ||
		typeof value === 'boolean' ||
		(typeof value === 'number' && Number.isFinite(value))
	);
}

export function readSaveCounters(slug: string, state: unknown): Record<string, number> {
	const policy = getSavePolicy(slug);
	const result: Record<string, number> = {};
	if (!policy || !isPlainRecord(state)) return result;
	for (const key of policy.counters ?? []) {
		const value = state[key];
		if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) result[key] = value;
	}
	if (policy.recordCounter && isPlainRecord(state.records)) {
		for (const [key, record] of Object.entries(state.records)) {
			const value = isPlainRecord(record) ? record[policy.recordCounter] : undefined;
			if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
				result[`records.${key}`] = value;
		}
	}
	return result;
}

export function accumulateSaveOperations(
	slug: string,
	before: unknown,
	after: unknown,
	previous?: SaveOperations,
	legacy?: unknown,
	observedRevision?: number
): SaveOperations | undefined {
	const policy = getSavePolicy(slug);
	if (!policy || !isPlainRecord(before) || !isPlainRecord(after)) return undefined;
	const counters = { ...previous?.counters };
	const baseline = readSaveCounters(slug, before);
	for (const [key, count] of Object.entries(readSaveCounters(slug, after))) {
		const increment = count - (baseline[key] ?? 0);
		if (increment > 0)
			counters[key] = Math.min(Number.MAX_SAFE_INTEGER, (counters[key] ?? 0) + increment);
	}
	const preferences = { ...previous?.preferences };
	for (const key of policy.preferences) {
		const original = before[key];
		if (before[key] !== after[key] && isSavePreference(original)) preferences[key] ??= original;
	}
	const legacyCounters =
		previous?.legacyCounters ?? (legacy ? readSaveCounters(slug, legacy) : undefined);
	const baseRevision = previous ? previous.baseRevision : observedRevision;
	return {
		streamId: previous?.streamId ?? crypto.randomUUID(),
		sequence: (previous?.sequence ?? 0) + 1,
		...(baseRevision !== undefined ? { baseRevision } : {}),
		counters,
		preferences,
		...(legacyCounters ? { legacyCounters } : {})
	};
}
