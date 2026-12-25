import type { Collection } from 'mongodb';
import { scrubSensitiveText } from '#lib/platform/observability/error-sanitizer.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { isRegisteredGameSlug } from '#lib/server/games/registry.js';
import type { GameTelemetryDailyDoc } from '#lib/server/repositories/types.js';

export type GameTelemetryEventKind =
	'game_start' | 'game_load_ms' | 'game_crash' | 'level_up' | 'purchase_item' | 'unlock_item';

export interface ValidatedGameTelemetry {
	readonly gameSlug: string;
	readonly event: GameTelemetryEventKind;
	readonly durationMs?: number;
	readonly errorType?: string;
}

const VALID_EVENTS = new Set<GameTelemetryEventKind>([
	'game_start',
	'game_load_ms',
	'game_crash',
	'level_up',
	'purchase_item',
	'unlock_item'
]);
const MAX_TELEMETRY_DURATION_MS = 120_000;

/**
 * Validates and scrubs cookieless client game telemetry payloads.
 */
export function validateGameTelemetryPayload(raw: unknown): ValidatedGameTelemetry | null {
	if (!isPlainRecord(raw)) return null;

	const slug = typeof raw.gameSlug === 'string' ? raw.gameSlug.trim().toLowerCase() : '';
	if (!slug || !isRegisteredGameSlug(slug)) return null;

	const rawEvent = typeof raw.event === 'string' ? raw.event.trim() : '';
	if (!VALID_EVENTS.has(rawEvent as GameTelemetryEventKind)) return null;
	const event = rawEvent as GameTelemetryEventKind;

	if (event === 'game_load_ms') {
		if (
			typeof raw.durationMs !== 'number' ||
			!Number.isFinite(raw.durationMs) ||
			raw.durationMs < 0 ||
			raw.durationMs > MAX_TELEMETRY_DURATION_MS
		) {
			return null;
		}
		return { gameSlug: slug, event, durationMs: Math.round(raw.durationMs) };
	}

	if (event === 'game_crash' && typeof raw.errorType === 'string') {
		const cleaned = scrubSensitiveText(raw.errorType)
			.replace(/[^a-zA-Z0-9_.:()/ -]+/g, '')
			.trim()
			.slice(0, 64);
		return {
			gameSlug: slug,
			event,
			...(cleaned ? { errorType: cleaned } : {})
		};
	}

	return { gameSlug: slug, event };
}

interface DailyBatch {
	totals: Record<string, number>;
	flushed: Promise<void>;
}
const batches = new Map<string, DailyBatch>();

/**
 * Atomically increments cookieless daily per-game aggregate telemetry counters.
 */
export async function recordCookielessGameTelemetry(input: {
	readonly telemetry: ValidatedGameTelemetry;
	readonly collection: Collection<GameTelemetryDailyDoc> | null;
	readonly now?: Date;
}): Promise<void> {
	const now = input.now ?? new Date();
	const day = now.toISOString().slice(0, 10);
	const { gameSlug, event, durationMs, errorType } = input.telemetry;

	console.info(
		JSON.stringify({
			level: 'info',
			source: 'telemetry',
			gameSlug,
			event,
			...(durationMs !== undefined ? { durationMs } : {}),
			...(errorType ? { errorType } : {})
		})
	);

	if (!input.collection) return;

	const collection = input.collection;
	const id = gameSlug + ':' + day;
	const key = collection.namespace + ':' + id;
	let batch = batches.get(key);
	if (!batch) {
		const totals: Record<string, number> = {};
		const flushed = new Promise<void>((resolve) => setTimeout(resolve, 40)).then(async () => {
			batches.delete(key);
			await collection.updateOne(
				{ _id: id },
				{ $inc: totals, $set: { gameSlug, day, updatedAt: now } },
				{ upsert: true }
			);
		});
		batch = { totals, flushed };
		batches.set(key, batch);
	}
	const totals = batch.totals;
	if (event === 'game_start') totals.starts = (totals.starts ?? 0) + 1;
	if (event === 'game_crash') totals.crashes = (totals.crashes ?? 0) + 1;
	if (event === 'level_up') totals.levelUps = (totals.levelUps ?? 0) + 1;
	if (event === 'purchase_item') totals.purchases = (totals.purchases ?? 0) + 1;
	if (event === 'unlock_item') totals.unlocks = (totals.unlocks ?? 0) + 1;
	if (event === 'game_load_ms' && durationMs !== undefined) {
		totals.loadSamples = (totals.loadSamples ?? 0) + 1;
		totals.totalLoadMs = (totals.totalLoadMs ?? 0) + durationMs;
	}
	await batch.flushed;
}
