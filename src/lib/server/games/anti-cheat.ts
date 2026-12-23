import { randomUUID } from 'node:crypto';
import { signCookieValue, verifySignedCookieValue } from '#lib/server/auth/crypto.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { RunTokenRepository } from '#lib/server/repositories/types.js';

export interface SignedRunClaims {
	readonly runId: string;
	readonly userId: string;
	readonly gameSlug: string;
	readonly boardKey?: string;
	readonly simulationVersion?: number;
	readonly startedAtMs: number;
	readonly expiresAtMs: number;
}

export const DEFAULT_RUN_TTL_MS = 30 * 60 * 1000;
const MAX_TRACKED_RUNS = 10_000;
const consumedRunIds = new Set<string>();

function markRunConsumedInMemory(runId: string): boolean {
	if (consumedRunIds.has(runId)) return false;
	if (consumedRunIds.size >= MAX_TRACKED_RUNS) {
		const oldest = consumedRunIds.values().next().value;
		if (oldest !== undefined) consumedRunIds.delete(oldest);
	}
	consumedRunIds.add(runId);
	return true;
}

export function clearConsumedRunsForTest(): void {
	consumedRunIds.clear();
}

/**
 * Issues a compact HMAC-SHA256 signed run-session token bound to user, game slug, and optional boardKey.
 */
export function issueRunToken(
	userId: string,
	gameSlug: string,
	secret: string,
	nowMs: number = Date.now(),
	ttlMs: number = DEFAULT_RUN_TTL_MS,
	boardKey?: string,
	simulationVersion?: number
): string {
	const normalizedBoardKey = boardKey?.trim();
	const claims: SignedRunClaims = {
		runId: randomUUID(),
		simulationVersion,
		userId,
		gameSlug,
		...(normalizedBoardKey ? { boardKey: normalizedBoardKey } : {}),
		startedAtMs: nowMs,
		expiresAtMs: nowMs + ttlMs
	};
	return signCookieValue(JSON.stringify(claims), secret);
}

export type RunVerificationResult =
	| { readonly ok: true; readonly claims: SignedRunClaims }
	| { readonly ok: false; readonly reason: string };

/**
 * Verifies a signed runToken against user identity, game slug, optional boardKey,
 * expiry, minimum plausible run duration, and optional single-use consumption.
 */
export function verifyRunToken(
	token: unknown,
	userId: string,
	gameSlug: string,
	secret: string,
	minDurationMs: number,
	options?: {
		readonly nowMs?: number;
		readonly consume?: boolean;
		readonly expectedBoardKey?: string;
	}
): RunVerificationResult {
	if (typeof token !== 'string' || token.length < 16) {
		return { ok: false, reason: 'Missing or invalid run session token.' };
	}

	const decoded = verifySignedCookieValue(token, secret);
	if (!decoded) {
		return { ok: false, reason: 'Run session signature verification failed.' };
	}

	let raw: unknown;
	try {
		raw = JSON.parse(decoded);
	} catch {
		return { ok: false, reason: 'Malformed run session token.' };
	}

	if (!isPlainRecord(raw)) {
		return { ok: false, reason: 'Invalid run session claims.' };
	}

	const {
		runId,
		userId: claimUser,
		gameSlug: claimSlug,
		boardKey: claimBoardKey,
		simulationVersion,
		startedAtMs,
		expiresAtMs
	} = raw;
	if (
		typeof runId !== 'string' ||
		(simulationVersion !== undefined && typeof simulationVersion !== 'number') ||
		typeof claimUser !== 'string' ||
		typeof claimSlug !== 'string' ||
		(claimBoardKey !== undefined && typeof claimBoardKey !== 'string') ||
		typeof startedAtMs !== 'number' ||
		typeof expiresAtMs !== 'number'
	) {
		return { ok: false, reason: 'Incomplete run session claims.' };
	}

	if (claimUser !== userId || claimSlug !== gameSlug) {
		return { ok: false, reason: 'Run token does not match current account or game.' };
	}

	if (
		claimBoardKey !== undefined &&
		options?.expectedBoardKey !== undefined &&
		claimBoardKey !== options.expectedBoardKey
	) {
		return { ok: false, reason: 'Run token does not match submitted leaderboard board.' };
	}

	const nowMs = options?.nowMs ?? Date.now();
	if (nowMs > expiresAtMs) {
		return { ok: false, reason: 'Run session token has expired.' };
	}

	if (nowMs - startedAtMs < Math.max(0, minDurationMs)) {
		return { ok: false, reason: 'Run completed faster than physical minimum duration.' };
	}

	if (options?.consume !== false && !markRunConsumedInMemory(runId)) {
		return { ok: false, reason: 'Run session token was already submitted.' };
	}

	return {
		ok: true,
		claims: {
			runId,
			userId: claimUser,
			simulationVersion,
			gameSlug: claimSlug,
			...(claimBoardKey !== undefined ? { boardKey: claimBoardKey } : {}),
			startedAtMs,
			expiresAtMs
		}
	};
}

/**
 * Claims single-use consumption of a verified run token via MongoDB TTL store (with memory fallback for tests).
 */
export async function consumeRunToken(
	claims: SignedRunClaims,
	runTokenRepo?: RunTokenRepository
): Promise<boolean> {
	if (runTokenRepo) {
		return runTokenRepo.consumeRunIdOnce({
			runId: claims.runId,
			userId: claims.userId,
			gameSlug: claims.gameSlug,
			expiresAt: new Date(claims.expiresAtMs)
		});
	}
	return markRunConsumedInMemory(claims.runId);
}

/**
 * Releases an uncommitted run token claim when a pre-commit OCC conflict aborts before score write.
 */
export async function releaseRunToken(
	runId: string,
	runTokenRepo?: RunTokenRepository
): Promise<void> {
	if (runTokenRepo) {
		await runTokenRepo.releaseRunId?.(runId);
		return;
	}
	consumedRunIds.delete(runId);
}
