import { randomUUID } from 'node:crypto';
import { signCookieValue, verifySignedCookieValue } from '#lib/server/auth/crypto.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export interface SignedRunClaims {
	readonly runId: string;
	readonly userId: string;
	readonly gameSlug: string;
	readonly startedAtMs: number;
	readonly expiresAtMs: number;
}

const DEFAULT_RUN_TTL_MS = 4 * 60 * 60 * 1000;
const MAX_TRACKED_RUNS = 10_000;
const consumedRunIds = new Set<string>();

function markRunConsumed(runId: string): boolean {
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
 * Issues a compact HMAC-SHA256 signed run-session token bound to user and game slug.
 */
export function issueRunToken(
	userId: string,
	gameSlug: string,
	secret: string,
	nowMs: number = Date.now(),
	ttlMs: number = DEFAULT_RUN_TTL_MS
): string {
	const claims: SignedRunClaims = {
		runId: randomUUID(),
		userId,
		gameSlug,
		startedAtMs: nowMs,
		expiresAtMs: nowMs + ttlMs
	};
	return signCookieValue(JSON.stringify(claims), secret);
}

export type RunVerificationResult =
	| { readonly ok: true; readonly claims: SignedRunClaims }
	| { readonly ok: false; readonly reason: string };

/**
 * Verifies a signed runToken against user identity, game slug, expiry,
 * minimum plausible run duration, and single-use consumption.
 */
export function verifyRunToken(
	token: unknown,
	userId: string,
	gameSlug: string,
	secret: string,
	minDurationMs: number,
	options?: { readonly nowMs?: number; readonly consume?: boolean }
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

	const { runId, userId: claimUser, gameSlug: claimSlug, startedAtMs, expiresAtMs } = raw;
	if (
		typeof runId !== 'string' ||
		typeof claimUser !== 'string' ||
		typeof claimSlug !== 'string' ||
		typeof startedAtMs !== 'number' ||
		typeof expiresAtMs !== 'number'
	) {
		return { ok: false, reason: 'Incomplete run session claims.' };
	}

	if (claimUser !== userId || claimSlug !== gameSlug) {
		return { ok: false, reason: 'Run token does not match current account or game.' };
	}

	const nowMs = options?.nowMs ?? Date.now();
	if (nowMs > expiresAtMs) {
		return { ok: false, reason: 'Run session token has expired.' };
	}

	if (nowMs - startedAtMs < Math.max(0, minDurationMs)) {
		return { ok: false, reason: 'Run completed faster than physical minimum duration.' };
	}

	if (options?.consume !== false && !markRunConsumed(runId)) {
		return { ok: false, reason: 'Run session token was already submitted.' };
	}

	return {
		ok: true,
		claims: { runId, userId: claimUser, gameSlug: claimSlug, startedAtMs, expiresAtMs }
	};
}

