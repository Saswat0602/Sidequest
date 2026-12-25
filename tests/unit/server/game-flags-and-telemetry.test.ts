import type { Collection } from 'mongodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { GameFlagDoc, GameTelemetryDailyDoc } from '#lib/server/repositories/types.js';

vi.mock('$app/env/private', () => ({
	NODE_ENV: 'development',
	VERCEL: '',
	VERCEL_ENV: '',
	ENABLE_RUNTIME_INDEX_SYNC: '',
	APP_ORIGIN: '',
	MONGODB_URI: '',
	MONGODB_DB_NAME: 'side_quest_test',
	AUTH_SESSION_SECRET: 's'.repeat(32),
	AUTH_ENCRYPTION_KEY: 'e'.repeat(32),
	GOOGLE_CLIENT_ID: '',
	GOOGLE_CLIENT_SECRET: '',
	TURNSTILE_SECRET_KEY: '',
	SMTP_HOST: '',
	SMTP_PORT: '587',
	SMTP_USER: '',
	SMTP_PASS: '',
	SMTP_FROM: '',
	LEGAL_OPERATOR_NAME: '',
	LEGAL_CONTACT_EMAIL: '',
	LEGAL_GOVERNING_LAW: '',
	SENTRY_DSN: '',
	APP_VERSION: '0.0.1',
	DISABLED_GAMES: ''
}));

const { checkGameAvailability, resetGameFlagsCache, resolveAvailableGamePlugin } =
	await import('#lib/server/games/availability.js');
const { recordCookielessGameTelemetry, validateGameTelemetryPayload } =
	await import('#lib/server/observability/game-telemetry-service.js');

const OFFLINE_CONFIG: ServerAuthConfig = {
	mongoUri: '',
	mongoDbName: 'side_quest_test',
	sessionSecret: 's'.repeat(32),
	encryptionKey: 'e'.repeat(32),
	googleClientId: '',
	googleClientSecret: '',
	disabledGames: []
};

const ONLINE_CONFIG: ServerAuthConfig = {
	...OFFLINE_CONFIG,
	mongoUri: 'mongodb://127.0.0.1:27017/side_quest_test'
};

describe('per-game runtime kill-switch (DISABLED_GAMES & cached game_flags)', () => {
	beforeEach(() => {
		resetGameFlagsCache();
	});

	it('returns 404 for unknown slugs and 503 for env-disabled slugs', async () => {
		const unknownRes = await resolveAvailableGamePlugin('nonexistent-title', {
			config: OFFLINE_CONFIG
		});
		expect(unknownRes).toEqual({ ok: false, status: 404, error: 'Unknown game slug.' });

		const disabledRes = await resolveAvailableGamePlugin('ping-pong', {
			config: { ...OFFLINE_CONFIG, disabledGames: ['ping-pong'] }
		});
		expect(disabledRes).toMatchObject({ ok: false, status: 503 });

		const activeRes = await resolveAvailableGamePlugin('kerb-racing', {
			config: { ...OFFLINE_CONFIG, disabledGames: ['ping-pong'] }
		});
		expect(activeRes.ok).toBe(true);
	});

	it('caches Mongo game_flags lookups and applies custom maintenance reasons', async () => {
		const loadDbFlags = vi.fn<() => Promise<readonly GameFlagDoc[]>>().mockResolvedValue([
			{
				_id: 'flag-neon',
				slug: 'neon-dash',
				enabled: false,
				reason: 'Scheduled level balance update.',
				updatedAt: new Date()
			}
		]);

		const first = await checkGameAvailability('neon-dash', {
			config: ONLINE_CONFIG,
			loadDbFlags
		});
		expect(first).toEqual({
			enabled: false,
			reason: 'Scheduled level balance update.',
			source: 'db'
		});

		const second = await checkGameAvailability('ping-pong', {
			config: ONLINE_CONFIG,
			loadDbFlags
		});
		expect(second).toEqual({ enabled: true, reason: '', source: 'none' });
		expect(loadDbFlags).toHaveBeenCalledTimes(1);
	});

	it('shares cold and expired reads, keeps disabled decisions and backs off during outages', async () => {
		vi.useFakeTimers();
		try {
			const disabled = { _id: 'flag', slug: 'neon-dash', enabled: false, updatedAt: new Date() };
			const pending = Promise.withResolvers<readonly GameFlagDoc[]>();
			const loadDbFlags = vi
				.fn<() => Promise<readonly GameFlagDoc[]>>()
				.mockReturnValueOnce(pending.promise)
				.mockRejectedValueOnce(new Error('offline'))
				.mockResolvedValue([]);
			const options = { config: ONLINE_CONFIG, loadDbFlags };
			const burst = () =>
				Promise.all(Array.from({ length: 16 }, () => checkGameAvailability('neon-dash', options)));
			const cold = burst();
			expect(loadDbFlags).toHaveBeenCalledOnce();
			await vi.advanceTimersByTimeAsync(501);
			expect((await cold).every((result) => result.enabled)).toBe(true);
			expect(await resolveAvailableGamePlugin('neon-dash', options)).toMatchObject({
				ok: false,
				status: 503
			});
			expect(loadDbFlags).toHaveBeenCalledOnce();
			pending.resolve([disabled]);
			await vi.advanceTimersByTimeAsync(0);
			expect((await checkGameAvailability('neon-dash', options)).enabled).toBe(false);
			await vi.advanceTimersByTimeAsync(15001);
			expect((await burst()).every((result) => !result.enabled)).toBe(true);
			await burst();
			expect(loadDbFlags).toHaveBeenCalledTimes(2);
			await vi.advanceTimersByTimeAsync(5001);
			expect((await burst()).every((result) => result.enabled)).toBe(true);
			expect(loadDbFlags).toHaveBeenCalledTimes(3);
		} finally {
			vi.useRealTimers();
		}
	});

	it('isolates databases and expires stale decisions after two minutes', async () => {
		vi.useFakeTimers();
		try {
			const loadDbFlags = vi
				.fn<() => Promise<readonly GameFlagDoc[]>>()
				.mockResolvedValueOnce([])
				.mockRejectedValue(new Error('offline'));
			const options = { config: ONLINE_CONFIG, loadDbFlags };
			await checkGameAvailability('ping-pong', options);
			const other = { ...options, config: { ...ONLINE_CONFIG, mongoDbName: 'other' } };
			expect(await resolveAvailableGamePlugin('ping-pong', other)).toMatchObject({
				ok: false,
				status: 503
			});
			await vi.advanceTimersByTimeAsync(120001);
			expect(await resolveAvailableGamePlugin('ping-pong', options)).toMatchObject({
				ok: false,
				status: 503
			});
			expect((await checkGameAvailability('ping-pong', options)).enabled).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it('enforces 503 on /api/games/[slug]/scores when DISABLED_GAMES disables a slug', async () => {
		vi.resetModules();
		vi.doMock('#lib/server/config/env.js', async (importOriginal) => {
			const original = await importOriginal<typeof import('#lib/server/config/env.js')>();
			return {
				...original,
				getServerConfig: () => ({ ...OFFLINE_CONFIG, disabledGames: ['ping-pong'] })
			};
		});

		const { GET } = await import('../../../src/routes/api/games/[slug]/scores/+server.js');
		const res = await GET({
			params: { slug: 'ping-pong' },
			url: new URL('https://sidequest.example/api/games/ping-pong/scores')
		} as Parameters<typeof GET>[0]);

		expect(res.status).toBe(503);
		const resBody = (await res.json()) as { error?: string };
		expect(resBody.error).toContain('maintenance');
		vi.doUnmock('#lib/server/config/env.js');
	});

	it('blocks coming-soon and catalog-disabled slugs in resolveAvailableGamePlugin with 404', async () => {
		vi.resetModules();
		vi.doMock('#lib/platform/game-catalog.js', async (importOriginal) => {
			const original = await importOriginal<typeof import('#lib/platform/game-catalog.js')>();
			const sample = original.GAME_CATALOG[0];
			return {
				...original,
				getGameBySlug: (slug: string) =>
					slug === 'pacman'
						? { ...sample, id: 'pacman', slug: 'pacman', status: 'coming-soon', enabled: true }
						: original.getGameBySlug(slug)
			};
		});

		const { resolveAvailableGamePlugin: mockedResolve } =
			await import('#lib/server/games/availability.js');
		const blocked = await mockedResolve('pacman', { config: OFFLINE_CONFIG });
		expect(blocked).toEqual({ ok: false, status: 404, error: 'Game is not available yet.' });
		vi.doUnmock('#lib/platform/game-catalog.js');
	});

	it('emits public CDN Cache-Control on online leaderboard GETs and no-store when offline', async () => {
		vi.resetModules();
		const offlineGlobal = await import('../../../src/routes/api/leaderboards/global/+server.js');
		const offlineRes = await offlineGlobal.GET({
			url: new URL('https://sidequest.example/api/leaderboards/global')
		} as Parameters<typeof offlineGlobal.GET>[0]);
		expect(offlineRes.headers.get('Cache-Control')).toBe('no-store');

		vi.doMock('#lib/server/db/container.js', () => ({
			getServerRepositories: () =>
				Promise.resolve({
					globalLeaderboard: { getTopRankings: () => Promise.resolve([]) },
					games: { getLeaderboard: () => Promise.resolve([]) }
				})
		}));

		vi.resetModules();
		const onlineGlobal = await import('../../../src/routes/api/leaderboards/global/+server.js');
		const onlineGlobalRes = await onlineGlobal.GET({
			url: new URL('https://sidequest.example/api/leaderboards/global?limit=10')
		} as Parameters<typeof onlineGlobal.GET>[0]);
		expect(onlineGlobalRes.headers.get('Cache-Control')).toBe(
			'public, s-maxage=15, stale-while-revalidate=60'
		);

		const onlineGameScores = await import('../../../src/routes/api/games/[slug]/scores/+server.js');
		const onlineGameRes = await onlineGameScores.GET({
			params: { slug: 'ping-pong' },
			url: new URL('https://sidequest.example/api/games/ping-pong/scores?boardKey=solo')
		} as Parameters<typeof onlineGameScores.GET>[0]);
		expect(onlineGameRes.headers.get('Cache-Control')).toBe(
			'public, s-maxage=15, stale-while-revalidate=60'
		);

		const badPeriodRes = await onlineGameScores.GET({
			params: { slug: 'ping-pong' },
			url: new URL('https://sidequest.example/api/games/ping-pong/scores?period=yearly')
		} as Parameters<typeof onlineGameScores.GET>[0]);
		expect(badPeriodRes.status).toBe(400);

		const privateMeRes = await onlineGameScores.GET({
			params: { slug: 'ping-pong' },
			url: new URL('https://sidequest.example/api/games/ping-pong/scores?includeMe=1'),
			locals: { user: { id: 'u1', handle: 'P1', authProvider: 'local', hasEmail: false } }
		} as Parameters<typeof onlineGameScores.GET>[0]);
		expect(privateMeRes.headers.get('Cache-Control')).toBe('private, no-store');

		vi.doUnmock('#lib/server/db/container.js');
	});
});

describe('cookieless game telemetry validation, aggregation & API route', () => {
	it('validates events, rejects invalid slugs/durations, and scrubs PII from errorType', () => {
		expect(validateGameTelemetryPayload(null)).toBeNull();
		expect(validateGameTelemetryPayload({ gameSlug: 'unknown', event: 'game_start' })).toBeNull();
		expect(
			validateGameTelemetryPayload({ gameSlug: 'ping-pong', event: 'game_load_ms', durationMs: -5 })
		).toBeNull();
		expect(
			validateGameTelemetryPayload({
				gameSlug: 'ping-pong',
				event: 'game_load_ms',
				durationMs: 250.6
			})
		).toEqual({ gameSlug: 'ping-pong', event: 'game_load_ms', durationMs: 251 });

		const crash = validateGameTelemetryPayload({
			gameSlug: 'kerb-racing',
			event: 'game_crash',
			errorType: 'WebGLContextLost for player@example.com'
		});
		expect(crash?.errorType).not.toContain('player@example.com');
		expect(crash?.errorType).toContain('WebGLContextLost');
	});

	it('aggregates daily counters atomically without storing user identifiers', async () => {
		const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
		const updateOne = vi.fn().mockResolvedValue({ acknowledged: true });
		const mockCollection = { updateOne } as unknown as Collection<GameTelemetryDailyDoc>;
		const fixedDate = new Date('2026-12-11T15:30:00.000Z');

		await Promise.all(
			Array.from({ length: 10 }, () =>
				recordCookielessGameTelemetry({
					telemetry: { gameSlug: 'neon-dash', event: 'game_load_ms', durationMs: 340 },
					collection: mockCollection,
					now: fixedDate
				})
			)
		);

		expect(updateOne).toHaveBeenCalledOnce();
		const [filter, update, opts] = updateOne.mock.calls[0] as [
			Record<string, unknown>,
			Record<string, unknown>,
			Record<string, unknown>
		];
		expect(filter).toEqual({ _id: 'neon-dash:2026-12-11' });
		expect(update).toEqual({
			$inc: { loadSamples: 10, totalLoadMs: 3400 },
			$set: { gameSlug: 'neon-dash', day: '2026-12-11', updatedAt: fixedDate }
		});
		expect(opts).toEqual({ upsert: true });

		for (const evt of ['level_up', 'purchase_item', 'unlock_item'] as const) {
			expect(validateGameTelemetryPayload({ gameSlug: 'nebula-dash', event: evt })).toEqual({
				gameSlug: 'nebula-dash',
				event: evt
			});
		}
		updateOne.mockClear();
		await Promise.all([
			recordCookielessGameTelemetry({
				telemetry: { gameSlug: 'nebula-dash', event: 'level_up' },
				collection: mockCollection,
				now: fixedDate
			}),
			recordCookielessGameTelemetry({
				telemetry: { gameSlug: 'nebula-dash', event: 'purchase_item' },
				collection: mockCollection,
				now: fixedDate
			}),
			recordCookielessGameTelemetry({
				telemetry: { gameSlug: 'nebula-dash', event: 'unlock_item' },
				collection: mockCollection,
				now: fixedDate
			})
		]);
		expect(updateOne).toHaveBeenCalledOnce();
		expect(updateOne.mock.calls[0]?.[1]).toEqual({
			$inc: { levelUps: 1, purchases: 1, unlocks: 1 },
			$set: { gameSlug: 'nebula-dash', day: '2026-12-11', updatedAt: fixedDate }
		});
		infoSpy.mockRestore();
	});

	it('handles POST /api/telemetry/game cleanly offline with 202 and Cache-Control: no-store', async () => {
		const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
		const { POST } = await import('../../../src/routes/api/telemetry/game/+server.js');

		const okRes = await POST({
			request: new Request('https://sidequest.example/api/telemetry/game', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ gameSlug: 'kerb-racing', event: 'game_start' })
			})
		} as Parameters<typeof POST>[0]);
		expect(okRes.status).toBe(202);
		expect(okRes.headers.get('Cache-Control')).toBe('no-store');

		const badRes = await POST({
			request: new Request('https://sidequest.example/api/telemetry/game', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ gameSlug: 'kerb-racing', event: 'unknown_event' })
			})
		} as Parameters<typeof POST>[0]);
		expect(badRes.status).toBe(400);
		infoSpy.mockRestore();
	});
});
