import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	clearMemoryRateLimitsForTest,
	enforceRateLimit,
	extractTurnstileToken,
	RATE_LIMIT_POLICIES,
	verifyTurnstileToken
} from '#lib/server/auth/rate-limit.js';
import type { RateLimitRepository } from '#lib/server/repositories/types.js';

function createDistributedRateRepo(): RateLimitRepository {
	const counts = new Map<string, number>();
	return {
		consumeSlot: ({ bucketKey, limit, windowMs, nowMs }) => {
			const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
			const key = `${bucketKey}:${windowStartMs}`;
			const count = (counts.get(key) ?? 0) + 1;
			counts.set(key, count);
			return Promise.resolve({
				allowed: count <= limit,
				remaining: Math.max(0, limit - count),
				retryAfterSec: Math.max(1, Math.ceil((windowStartMs + windowMs - nowMs) / 1000))
			});
		}
	};
}

describe('distributed rate limiting and Turnstile bot protection', () => {
	afterEach(() => {
		clearMemoryRateLimitsForTest();
	});

	it('returns HTTP 429 with Retry-After header across shared RateLimitRepository once threshold is exceeded', async () => {
		const rateLimiter = createDistributedRateRepo();
		const policy = RATE_LIMIT_POLICIES.authRegister; // limit 5
		const nowMs = 1_700_000_000_000;

		for (let i = 0; i < policy.limit; i += 1) {
			const res = await enforceRateLimit({
				rateLimiter,
				policy,
				subjectKey: 'ip-hash-1',
				nowMs: nowMs + i * 100
			});
			expect(res).toBeNull();
		}

		const throttled = await enforceRateLimit({
			rateLimiter,
			policy,
			subjectKey: 'ip-hash-1',
			nowMs: nowMs + 1_000
		});
		expect(throttled).not.toBeNull();
		expect(throttled?.status).toBe(429);
		expect(Number(throttled?.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);

		// Different client or next time window recovers cleanly
		const afterWindow = await enforceRateLimit({
			rateLimiter,
			policy,
			subjectKey: 'ip-hash-1',
			nowMs: nowMs + policy.windowMs + 100
		});
		expect(afterWindow).toBeNull();
	});

	it('falls back to bounded memory limiter offline when MongoDB rateLimiter is absent', async () => {
		const policy = RATE_LIMIT_POLICIES.supportTicket;
		const nowMs = 1_700_000_000_000;

		for (let i = 0; i < policy.limit; i += 1) {
			expect(await enforceRateLimit({ policy, subjectKey: 'guest-offline', nowMs })).toBeNull();
		}
		const blocked = await enforceRateLimit({ policy, subjectKey: 'guest-offline', nowMs });
		expect(blocked?.status).toBe(429);
	});

	it('validates Turnstile challenge tokens when TURNSTILE_SECRET_KEY is configured and skips when unset', async () => {
		const skipped = await verifyTurnstileToken({ secretKey: '', token: null });
		expect(skipped.ok).toBe(true);

		const missing = await verifyTurnstileToken({
			secretKey: 'turnstile-live-secret',
			token: null
		});
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(missing.response.status).toBe(400);

		const req = new Request('https://sidequest.example/api/support', {
			method: 'POST',
			headers: { 'X-Turnstile-Token': 'header-tok' }
		});
		expect(extractTurnstileToken(req, { turnstileToken: 'body-tok' })).toBe('body-tok');
		expect(extractTurnstileToken(req, null)).toBe('header-tok');

		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ success: false }), { status: 200 }));

		const passed = await verifyTurnstileToken({
			secretKey: 'turnstile-live-secret',
			token: 'valid-cf-token',
			fetcher: fetchMock
		});
		expect(passed.ok).toBe(true);

		const rejected = await verifyTurnstileToken({
			secretKey: 'turnstile-live-secret',
			token: 'bad-cf-token',
			fetcher: fetchMock
		});
		expect(rejected.ok).toBe(false);
		if (!rejected.ok) expect(rejected.response.status).toBe(403);
	});
});
