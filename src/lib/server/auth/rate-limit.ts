import { createHash } from 'node:crypto';
import { json } from '@sveltejs/kit';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { RateLimitRepository, RateLimitResult } from '#lib/server/repositories/types.js';

export interface RateLimitPolicy {
	readonly id: string;
	readonly limit: number;
	readonly windowMs: number;
}

export const RATE_LIMIT_POLICIES = {
	authLogin: { id: 'auth_login', limit: 10, windowMs: 15 * 60_000 },
	authRegister: { id: 'auth_register', limit: 5, windowMs: 60 * 60_000 },
	authRecovery: { id: 'auth_recovery', limit: 5, windowMs: 15 * 60_000 },
	supportTicket: { id: 'support_ticket', limit: 5, windowMs: 60 * 60_000 },
	gameSession: { id: 'game_session', limit: 30, windowMs: 60_000 },
	gameState: { id: 'game_state', limit: 60, windowMs: 60_000 },
	gameScore: { id: 'game_score', limit: 30, windowMs: 60_000 },
	gamePurchase: { id: 'game_purchase', limit: 30, windowMs: 60_000 }
} as const satisfies Record<string, RateLimitPolicy>;

const MAX_MEMORY_BUCKETS = 5_000;
const memoryBuckets = new Map<string, { count: number; expiresAtMs: number }>();

export function clearMemoryRateLimitsForTest(): void {
	memoryBuckets.clear();
}

export function getHashedClientKey(
	getClientAddress: (() => string) | undefined,
	salt: string
): string {
	let raw = 'unknown';
	if (typeof getClientAddress === 'function') {
		try {
			raw = getClientAddress() || 'unknown';
		} catch {
			raw = 'unknown';
		}
	}
	return createHash('sha256').update(`${salt}:${raw}`).digest('base64url').slice(0, 24);
}

function consumeMemorySlot(
	bucketKey: string,
	limit: number,
	windowMs: number,
	nowMs: number
): RateLimitResult {
	const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
	const windowKey = `${bucketKey}:${windowStartMs}`;
	const expiresAtMs = windowStartMs + windowMs;
	const retryAfterSec = Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1000));

	const existing = memoryBuckets.get(windowKey);
	if (!existing || existing.expiresAtMs <= nowMs) {
		if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
			for (const [k, v] of memoryBuckets) {
				if (v.expiresAtMs <= nowMs) memoryBuckets.delete(k);
			}
			while (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
				const oldest = memoryBuckets.keys().next().value;
				if (oldest === undefined) break;
				memoryBuckets.delete(oldest);
			}
		}
		memoryBuckets.set(windowKey, { count: 1, expiresAtMs });
		return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSec };
	}

	existing.count += 1;
	return {
		allowed: existing.count <= limit,
		remaining: Math.max(0, limit - existing.count),
		retryAfterSec
	};
}

/**
 * Checks and consumes a rate-limit slot in the distributed MongoDB store (or bounded memory fallback offline).
 * Returns a ready HTTP 429 Response with `Retry-After` when throttled, or null when allowed.
 */
export async function enforceRateLimit(input: {
	readonly rateLimiter?: RateLimitRepository | null;
	readonly policy: RateLimitPolicy;
	readonly subjectKey: string;
	readonly nowMs?: number;
}): Promise<Response | null> {
	const nowMs = input.nowMs ?? Date.now();
	const bucketKey = `${input.policy.id}:${input.subjectKey}`;
	const result = input.rateLimiter
		? await input.rateLimiter.consumeSlot({
				bucketKey,
				limit: input.policy.limit,
				windowMs: input.policy.windowMs,
				nowMs
			})
		: consumeMemorySlot(bucketKey, input.policy.limit, input.policy.windowMs, nowMs);

	if (result.allowed) return null;

	return json(
		{
			error: 'Too many requests. Please wait before trying again.',
			retryAfterSec: result.retryAfterSec
		},
		{
			status: 429,
			headers: {
				'Retry-After': String(result.retryAfterSec),
				'X-RateLimit-Remaining': '0'
			}
		}
	);
}

export function extractTurnstileToken(
	request: Request,
	body: Record<string, unknown> | null
): string | null {
	const fromBody =
		typeof body?.turnstileToken === 'string'
			? body.turnstileToken
			: typeof body?.['cf-turnstile-response'] === 'string'
				? body['cf-turnstile-response']
				: null;
	const raw = fromBody ?? request.headers.get('X-Turnstile-Token');
	const trimmed = raw?.trim() ?? '';
	return trimmed.length > 0 ? trimmed : null;
}

/**
 * Validates Cloudflare Turnstile challenge tokens when `TURNSTILE_SECRET_KEY` is configured.
 * Skips cleanly when unconfigured so local development and guest CI continue uninterrupted.
 */
export async function verifyTurnstileToken(input: {
	readonly secretKey?: string;
	readonly token: string | null;
	readonly remoteIp?: string;
	readonly fetcher?: typeof fetch;
}): Promise<{ readonly ok: true } | { readonly ok: false; readonly response: Response }> {
	const secret = input.secretKey?.trim() ?? '';
	if (!secret) return { ok: true };

	if (!input.token) {
		return {
			ok: false,
			response: json(
				{ error: 'Please complete the security check and try again.' },
				{ status: 400 }
			)
		};
	}

	const form = new URLSearchParams();
	form.set('secret', secret);
	form.set('response', input.token);
	if (input.remoteIp && input.remoteIp !== 'unknown') {
		form.set('remoteip', input.remoteIp);
	}

	try {
		const fetcher = input.fetcher ?? fetch;
		const res = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: form.toString(),
			signal: AbortSignal.timeout(4000)
		});
		if (!res.ok) {
			return {
				ok: false,
				response: json({ error: 'Security verification failed. Please retry.' }, { status: 403 })
			};
		}
		const payload: unknown = await res.json();
		if (isPlainRecord(payload) && payload.success === true) {
			return { ok: true };
		}
	} catch {
		return {
			ok: false,
			response: json(
				{ error: 'Unable to verify security challenge. Please retry.' },
				{ status: 503 }
			)
		};
	}

	return {
		ok: false,
		response: json({ error: 'Security verification failed. Please retry.' }, { status: 403 })
	};
}
