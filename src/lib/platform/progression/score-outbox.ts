import type { RunRewardSummary } from '#lib/platform/progression/economy.js';
import type { GameScoreSubmission } from '#lib/platform/progression/types.js';
import {
	getBrowserLocalStorage,
	snapshotStorageKeys,
	isPlainRecord,
	readRawStorage,
	removeStorageKey,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

const fallback = new Map<string, string>();
const activeFlushes = new Map<string, Promise<ScoreFlushResult>>();
const SCHEMA_VERSION = 2;
const SCORE_REQUEST_TIMEOUT_MS = 8_000;
const MAX_BACKOFF_MS = 60_000;

interface QueuedScore {
	readonly schemaVersion: 2;
	readonly body: string;
	readonly attempts: number;
	readonly retryAt: number;
}

interface ScoreFlushResult {
	readonly synced: boolean;
	readonly retryAt: number | null;
}

function accountPrefix(userId: string): string {
	return `sq_score_outbox_v1/${encodeURIComponent(userId)}/`;
}

function writeScore(key: string, entry: QueuedScore, storage: StorageLike | null): void {
	const raw = JSON.stringify(entry);
	try {
		if (storage) {
			storage.setItem(key, raw);
			fallback.delete(key);
			return;
		}
	} catch {
		// Keep pending results in memory when storage is blocked or full.
	}
	fallback.set(key, raw);
}

function readScore(key: string, storage: StorageLike | null): QueuedScore | null {
	const raw = fallback.get(key) ?? readRawStorage(key, storage);
	if (raw === null) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!isPlainRecord(parsed)) return null;
		if (parsed.schemaVersion === SCHEMA_VERSION) {
			const { body, attempts, retryAt } = parsed;
			if (
				typeof body !== 'string' ||
				typeof attempts !== 'number' ||
				!Number.isInteger(attempts) ||
				attempts < 0 ||
				typeof retryAt !== 'number' ||
				!Number.isFinite(retryAt)
			)
				return null;
			return { schemaVersion: SCHEMA_VERSION, body, attempts, retryAt };
		}
		if (parsed.schemaVersion !== undefined) return null;
		const submissionId =
			typeof parsed.submissionId === 'string' ? parsed.submissionId : key.split('/').at(-1);
		return {
			schemaVersion: SCHEMA_VERSION,
			body: JSON.stringify({ ...parsed, submissionId }),
			attempts: 0,
			retryAt: 0
		};
	} catch {
		return null;
	}
}

export function queueGameScore(
	userId: string,
	gameSlug: string,
	score: GameScoreSubmission,
	storage: StorageLike | null = getBrowserLocalStorage()
): void {
	if (!userId) return;
	const id =
		score.submissionId ??
		Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) =>
			part.toString(16).padStart(8, '0')
		).join('');
	const key = `${accountPrefix(userId)}${encodeURIComponent(gameSlug)}/${id}`;
	if (readScore(key, storage)) return;
	writeScore(
		key,
		{
			schemaVersion: SCHEMA_VERSION,
			body: JSON.stringify({ ...score, submissionId: id }),
			attempts: 0,
			retryAt: 0
		},
		storage
	);
}

function listKeys(prefix: string, storage: StorageLike | null): string[] {
	return snapshotStorageKeys(storage, fallback).filter((key) => key.startsWith(prefix));
}

function nextAttempt(entry: QueuedScore, retryAfter?: string | null): QueuedScore {
	const now = Date.now();
	const backoff = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** Math.min(entry.attempts, 6));
	const serverTime =
		retryAfter && /^\d+$/.test(retryAfter)
			? now + Number(retryAfter) * 1_000
			: Date.parse(retryAfter ?? '');
	return {
		...entry,
		attempts: Math.min(entry.attempts + 1, 7),
		retryAt: Math.max(now + backoff, Number.isFinite(serverTime) ? serverTime : 0)
	};
}

async function isTerminal(response: Response): Promise<boolean> {
	if (response.status !== 409) return [400, 404, 413, 422].includes(response.status);
	const body: unknown = await response.json().catch(() => null);
	return isPlainRecord(body) && body.retryable === false;
}

function removeScore(key: string, storage: StorageLike | null): void {
	fallback.delete(key);
	removeStorageKey(key, storage);
}

function parseRunRewardSummary(raw: unknown): RunRewardSummary | null {
	if (!isPlainRecord(raw) || !isPlainRecord(raw.wallet)) return null;
	const { xpEarned, coinsEarned, previousLevel, newLevel, leveledUp, wallet, unlockedMilestones } =
		raw;
	if (
		typeof xpEarned !== 'number' ||
		!Number.isFinite(xpEarned) ||
		typeof coinsEarned !== 'number' ||
		!Number.isFinite(coinsEarned) ||
		typeof previousLevel !== 'number' ||
		!Number.isFinite(previousLevel) ||
		typeof newLevel !== 'number' ||
		!Number.isFinite(newLevel) ||
		typeof leveledUp !== 'boolean' ||
		typeof wallet.xp !== 'number' ||
		!Number.isFinite(wallet.xp) ||
		typeof wallet.level !== 'number' ||
		!Number.isFinite(wallet.level) ||
		typeof wallet.coins !== 'number' ||
		!Number.isFinite(wallet.coins) ||
		typeof wallet.lifetimeCoins !== 'number' ||
		!Number.isFinite(wallet.lifetimeCoins)
	) {
		return null;
	}
	const milestones = Array.isArray(unlockedMilestones)
		? unlockedMilestones.filter((item): item is string => typeof item === 'string')
		: [];
	return {
		xpEarned,
		coinsEarned,
		previousLevel,
		newLevel,
		leveledUp,
		wallet: {
			xp: wallet.xp,
			level: wallet.level,
			coins: wallet.coins,
			lifetimeCoins: wallet.lifetimeCoins
		},
		unlockedMilestones: milestones
	};
}

async function flushPending(
	userId: string,
	storage: StorageLike | null,
	isCurrent: () => boolean,
	onRewards?: (slug: string, rewards: RunRewardSummary) => void
): Promise<ScoreFlushResult> {
	let synced = false;
	let earliestRetry = Infinity;
	const prefix = accountPrefix(userId);
	for (const key of listKeys(prefix, storage)) {
		if (!isCurrent()) return { synced, retryAt: null };
		const entry = readScore(key, storage);
		if (!entry) continue;
		if (entry.retryAt > Date.now()) {
			earliestRetry = Math.min(earliestRetry, entry.retryAt);
			continue;
		}
		const slug = key.slice(prefix.length).split('/')[0];
		let response: Response | null = null;
		try {
			response = await fetch(`/api/games/${slug}/scores`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-Sidequest-Account': userId },
				body: entry.body,
				signal: AbortSignal.timeout(SCORE_REQUEST_TIMEOUT_MS)
			});
		} catch {
			// Retry this entry without leaving the remaining entries unprocessed.
		}
		if (!isCurrent() || response?.status === 401 || response?.status === 403) {
			return { synced, retryAt: null };
		}
		const terminal = response && (response.ok || (await isTerminal(response)));
		const rewardBody: unknown =
			response?.ok && onRewards ? await response.json().catch(() => null) : null;
		if (!isCurrent()) return { synced, retryAt: null };
		if (terminal) {
			if (response?.ok && onRewards && isPlainRecord(rewardBody)) {
				const rewards = parseRunRewardSummary(rewardBody.rewards);
				if (rewards) onRewards(decodeURIComponent(slug), rewards);
			}
			synced ||= response?.ok === true;
			removeScore(key, storage);
			continue;
		}
		if (readScore(key, storage)?.body !== entry.body) continue;
		const deferred = nextAttempt(entry, response?.headers.get('Retry-After'));
		writeScore(key, deferred, storage);
		earliestRetry = Math.min(earliestRetry, deferred.retryAt);
	}
	return { synced, retryAt: Number.isFinite(earliestRetry) ? earliestRetry : null };
}

export function flushGameScores(
	userId: string,
	storage: StorageLike | null = getBrowserLocalStorage(),
	isCurrent: () => boolean = () => true,
	onRewards?: (slug: string, rewards: RunRewardSummary) => void
): Promise<ScoreFlushResult> {
	const previous = activeFlushes.get(userId) ?? Promise.resolve();
	const current = previous.then(() => flushPending(userId, storage, isCurrent, onRewards));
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
		removeScore(key, storage);
	}
}
