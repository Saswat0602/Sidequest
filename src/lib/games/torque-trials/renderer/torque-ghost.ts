import { TORQUE_GHOST_MAX_SAMPLES } from '#lib/games/torque-trials/game/constants.js';
import { getResilientSessionStorage, isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { loadReplayRecord, saveReplayRecord } from '#lib/platform/storage/replay-db.js';

export const TORQUE_GHOST_SCHEMA_VERSION = 1;
const MAX_GHOST_VALUES = TORQUE_GHOST_MAX_SAMPLES * 3;
const GUEST_MEMORY_FALLBACK = new Map<string, number[]>();

interface GuestGhostEnvelope {
	readonly schemaVersion: number;
	readonly stageId: string;
	readonly bestTimeSec: number;
	readonly samples: readonly number[];
}

function buildGuestKey(ownerId: string | null, stageId: string): string {
	return `sq_tt_ghost_v${TORQUE_GHOST_SCHEMA_VERSION}_${ownerId ?? 'guest'}_${stageId}`;
}

function isValidGhostSamples(raw: unknown): raw is number[] {
	if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_GHOST_VALUES) return false;
	for (let i = 0; i < raw.length; i += 1) {
		const n: unknown = raw[i];
		if (typeof n !== 'number' || !Number.isFinite(n)) return false;
	}
	return true;
}

export function parseGuestGhost(raw: unknown, expectedStageId: string): number[] | null {
	if (!isPlainRecord(raw)) return null;
	if (raw.schemaVersion !== TORQUE_GHOST_SCHEMA_VERSION) return null;
	if (raw.stageId !== expectedStageId) return null;
	if (!isValidGhostSamples(raw.samples)) return null;
	return raw.samples;
}

/**
 * Loads best-run ghost samples adhering to Side Quest Rule 10:
 * - Signed-in users: IndexedDB (`replay-db.ts`) scoped by `ownerId`.
 * - Guests: ephemeral `sessionStorage` with owner-scoped in-memory tab fallback.
 */
export async function loadTorqueGhost(
	ownerId: string | null,
	stageId: string
): Promise<number[] | null> {
	if (ownerId) {
		const rec = await loadReplayRecord<number>(ownerId, 'torque-trials', stageId, (samples) =>
			isValidGhostSamples(samples)
		);
		return rec ? [...rec.samples] : null;
	}
	const key = buildGuestKey(null, stageId);
	try {
		const raw = getResilientSessionStorage()?.getItem(key);
		if (raw) {
			const parsed = parseGuestGhost(JSON.parse(raw), stageId);
			if (parsed) return parsed;
		}
	} catch {
		// Fall through to in-tab memory fallback when storage getters throw or parse fails.
	}
	const mem = GUEST_MEMORY_FALLBACK.get(key);
	return mem ? [...mem] : null;
}

export async function saveTorqueGhost(
	ownerId: string | null,
	stageId: string,
	bestTimeSec: number,
	samples: readonly number[]
): Promise<void> {
	if (!isValidGhostSamples(samples) || !Number.isFinite(bestTimeSec) || bestTimeSec <= 0) return;
	const clipped =
		samples.length > MAX_GHOST_VALUES ? samples.slice(0, MAX_GHOST_VALUES) : [...samples];
	if (ownerId) {
		await saveReplayRecord<number>({
			ownerId,
			gameSlug: 'torque-trials',
			boardKey: stageId,
			lapTimeSeconds: bestTimeSec,
			samples: clipped
		});
		return;
	}
	const key = buildGuestKey(null, stageId);
	GUEST_MEMORY_FALLBACK.set(key, clipped);
	const payload: GuestGhostEnvelope = {
		schemaVersion: TORQUE_GHOST_SCHEMA_VERSION,
		stageId,
		bestTimeSec,
		samples: clipped
	};
	try {
		getResilientSessionStorage()?.setItem(key, JSON.stringify(payload));
	} catch {
		// Quota/denied storage keeps the in-tab fallback without throwing.
	}
}

export function clearGuestTorqueGhosts(): void {
	GUEST_MEMORY_FALLBACK.clear();
}
