import type { GameScoreSubmission } from '#lib/platform/progression/types.js';
import {
	getBrowserLocalStorage,
	readRawStorage,
	removeStorageKey,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

const fallback = new Map<string, string>();
const activeFlushes = new Map<string, Promise<boolean>>();

function accountPrefix(userId: string): string {
	return `sq_score_outbox_v1/${encodeURIComponent(userId)}/`;
}

export function queueGameScore(
	userId: string,
	gameSlug: string,
	score: GameScoreSubmission,
	storage: StorageLike | null = getBrowserLocalStorage()
): void {
	const id =
		score.submissionId ??
		Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) =>
			part.toString(16).padStart(8, '0')
		).join('');
	const key = `${accountPrefix(userId)}${encodeURIComponent(gameSlug)}/${id}`;
	const body = JSON.stringify({ ...score, submissionId: id });
	try {
		if (storage) {
			storage.setItem(key, body);
			return;
		}
	} catch {
		// Keep pending results in memory when storage is blocked or full.
	}
	fallback.set(key, body);
}

function listKeys(prefix: string, storage: StorageLike | null): string[] {
	const keys = Array.from(fallback.keys()).filter((key) => key.startsWith(prefix));
	try {
		const length = storage?.length ?? 0;
		for (let index = 0; index < length; index += 1) {
			const key = storage?.key?.(index);
			if (key?.startsWith(prefix)) keys.push(key);
		}
	} catch {
		// The in-memory queue can still be retried.
	}
	return keys;
}

async function flushPending(userId: string, storage: StorageLike | null): Promise<boolean> {
	let synced = false;
	const prefix = accountPrefix(userId);
	for (const key of listKeys(prefix, storage)) {
		const body = fallback.get(key) ?? readRawStorage(key, storage);
		if (body === null) continue;
		const slug = key.slice(prefix.length).split('/')[0];
		try {
			const response = await fetch(`/api/games/${slug}/scores`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-Sidequest-Account': userId },
				body
			});
			if (!response.ok && ![400, 404, 413, 422].includes(response.status)) return synced;
			synced ||= response.ok;
			fallback.delete(key);
			removeStorageKey(key, storage);
		} catch {
			return synced;
		}
	}
	return synced;
}

export function flushGameScores(
	userId: string,
	storage: StorageLike | null = getBrowserLocalStorage()
): Promise<boolean> {
	const previous = activeFlushes.get(userId) ?? Promise.resolve(false);
	const current = previous.then(() => flushPending(userId, storage));
	activeFlushes.set(userId, current);
	return current.finally(() => {
		if (activeFlushes.get(userId) === current) activeFlushes.delete(userId);
	});
}

/** Removes all pending score submissions queued for a specific user account. */
export function clearQueuedScoresForUser(
	userId: string,
	storage: StorageLike | null = getBrowserLocalStorage()
): void {
	if (!userId) return;
	const prefix = accountPrefix(userId);
	for (const key of listKeys(prefix, storage)) {
		fallback.delete(key);
		removeStorageKey(key, storage);
	}
}
