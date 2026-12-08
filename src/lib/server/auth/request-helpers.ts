import {
	CAR_SPECS,
	HANDLING_PRESETS,
	LIVERIES,
	type CarId,
	type HandlingPresetId,
	type LiveryId
} from '#lib/games/kerb-racing/physics/catalog.js';
import type { SessionMode } from '#lib/games/kerb-racing/progression/types.js';
import type { SubmitKerbRecordPayload } from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export async function readJsonRecord(request: Request): Promise<Record<string, unknown> | null> {
	try {
		const raw: unknown = await request.json();
		return isPlainRecord(raw) ? raw : null;
	} catch {
		return null;
	}
}

export function parseAuthCredentials(
	body: Record<string, unknown> | null
): { readonly handle: string; readonly password: string } | null {
	if (!body) return null;
	if (typeof body.handle !== 'string' || typeof body.password !== 'string') return null;
	return { handle: body.handle, password: body.password };
}

export function parseSubmitKerbRecord(
	body: Record<string, unknown> | null
): SubmitKerbRecordPayload | null {
	if (!body) return null;
	if (typeof body.trackId !== 'string' || typeof body.lapTimeSeconds !== 'number') {
		return null;
	}

	const mode: SessionMode = body.mode === 'time-trial' ? 'time-trial' : 'race';
	const carId: CarId = CAR_SPECS.some((c) => c.id === body.carId) ? (body.carId as CarId) : 'gt3';
	const liveryId: LiveryId = LIVERIES.some((l) => l.id === body.liveryId)
		? (body.liveryId as LiveryId)
		: 'crimson';
	const handling: HandlingPresetId = HANDLING_PRESETS.some((h) => h.id === body.handling)
		? (body.handling as HandlingPresetId)
		: 'sport';
	const playerPosition =
		typeof body.playerPosition === 'number' &&
		Number.isInteger(body.playerPosition) &&
		body.playerPosition >= 1 &&
		body.playerPosition <= 8
			? body.playerPosition
			: undefined;

	return {
		trackId: body.trackId,
		mode,
		carId,
		liveryId,
		handling,
		lapTimeSeconds: body.lapTimeSeconds,
		playerPosition
	};
}
