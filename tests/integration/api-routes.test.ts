import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import { createInMemoryServerStore } from './in-memory-server-store.js';

const store = createInMemoryServerStore();
let dbOnline = true;
let mongoPingStatus: 'disabled' | 'connected' | 'unreachable' = 'connected';

vi.mock('#lib/server/config/env.js', () => ({
	getServerConfig: (): ServerAuthConfig => store.config,
	isGoogleOAuthConfigured: (cfg: ServerAuthConfig = store.config) =>
		Boolean(cfg.googleClientId && cfg.googleClientSecret),
	isMongoConfigured: (cfg: ServerAuthConfig = store.config) => Boolean(cfg.mongoUri),
	isRuntimeIndexSyncEnabled: () => false,
	resolveTrustedAppOrigin: (_cfg: ServerAuthConfig, reqOrigin: string) => reqOrigin
}));

vi.mock('#lib/server/db/container.js', () => ({
	getServerRepositories: () =>
		dbOnline ? Promise.resolve(store.repositories) : Promise.resolve(null)
}));

vi.mock('#lib/server/db/mongo.js', () => ({
	pingMongoDatabase: () => Promise.resolve(mongoPingStatus),
	getTelemetryCollection: () => Promise.resolve(null),
	getMongoCollections: () =>
		Promise.resolve({ gameFlags: { find: () => ({ toArray: () => Promise.resolve([]) }) } })
}));

vi.mock('#lib/server/email/mailer.js', () => ({
	createSmtpMailer: () => store.mailer
}));

vi.mock('$app/env/private', () => ({ CRON_SECRET: 'local-test-account-deletion-secret' }));

const { handle } = await import('../../src/hooks.server.js');
const { resetGameFlagsCache } = await import('#lib/server/games/availability.js');
const { clearConsumedRunsForTest } = await import('#lib/server/games/anti-cheat.js');
const { clearMemoryRateLimitsForTest } = await import('#lib/server/auth/rate-limit.js');

const routes = {
	register: await import('../../src/routes/api/auth/register/+server.js'),
	login: await import('../../src/routes/api/auth/login/+server.js'),
	me: await import('../../src/routes/api/auth/me/+server.js'),
	logout: await import('../../src/routes/api/auth/logout/+server.js'),
	forgotPassword: await import('../../src/routes/api/auth/forgot-password/+server.js'),
	resetPassword: await import('../../src/routes/api/auth/reset-password/+server.js'),
	verifyEmailRequest: await import('../../src/routes/api/auth/verify-email/request/+server.js'),
	verifyEmailConfirm: await import('../../src/routes/api/auth/verify-email/confirm/+server.js'),
	googleStart: await import('../../src/routes/api/auth/google/+server.js'),
	googleCallback: await import('../../src/routes/api/auth/google/callback/+server.js'),
	account: await import('../../src/routes/api/account/+server.js'),
	accountDeletionJob: await import('../../src/routes/api/cron/account-deletions/+server.js'),
	accountProfile: await import('../../src/routes/api/account/profile/+server.js'),
	accountPassword: await import('../../src/routes/api/account/password/+server.js'),
	accountOverview: await import('../../src/routes/api/account/overview/+server.js'),
	accountExport: await import('../../src/routes/api/account/export/+server.js'),
	gameSession: await import('../../src/routes/api/games/[slug]/session/+server.js'),
	gameState: await import('../../src/routes/api/games/[slug]/state/+server.js'),
	gameScores: await import('../../src/routes/api/games/[slug]/scores/+server.js'),
	globalLeaderboard: await import('../../src/routes/api/leaderboards/global/+server.js'),
	support: await import('../../src/routes/api/support/+server.js'),
	telemetry: await import('../../src/routes/api/telemetry/game/+server.js'),
	health: await import('../../src/routes/api/health/+server.js')
};

interface RecordedCookie {
	readonly value: string;
	readonly opts: Record<string, unknown>;
}

function createCookieJar() {
	const jar = new Map<string, RecordedCookie>();
	const cookies: Cookies = {
		get: (name) => jar.get(name)?.value,
		getAll: () => Array.from(jar.entries(), ([name, rec]) => ({ name, value: rec.value })),
		set: (name, value, opts) => {
			jar.set(name, { value, opts: opts as unknown as Record<string, unknown> });
		},
		delete: (name) => {
			jar.delete(name);
		},
		parse: (header) => {
			const [name = '', value = ''] = header.split('=', 2);
			return { name: name.trim(), value };
		},
		serialize: (name, value) => `${name}=${value}`
	};
	return { jar, cookies };
}

type CookieJar = ReturnType<typeof createCookieJar>;

async function callEndpoint<THandler extends (event: never) => Promise<Response> | Response>(
	handler: THandler,
	jar: CookieJar,
	options: {
		readonly method?: string;
		readonly path?: string;
		readonly params?: Record<string, string>;
		readonly body?: unknown;
		readonly rawBody?: string;
		readonly headers?: Record<string, string>;
		readonly clientIp?: string;
	} = {}
): Promise<Response> {
	const method = options.method ?? 'GET';
	const urlStr = `https://sidequest.example${options.path ?? '/'}`;
	const headers = new Headers(options.headers);
	const bodyText =
		options.rawBody !== undefined
			? options.rawBody
			: options.body !== undefined
				? JSON.stringify(options.body)
				: undefined;
	if (options.body !== undefined && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const request = new Request(urlStr, {
		method,
		headers,
		...(bodyText !== undefined ? { body: bodyText } : {})
	});

	const event: RequestEvent = {
		cookies: jar.cookies,
		fetch: globalThis.fetch,
		getClientAddress: () => options.clientIp ?? '203.0.113.10',
		locals: { user: null, dbOnline: false, googleEnabled: false },
		params: options.params ?? {},
		platform: undefined,
		request,
		route: { id: null },
		setHeaders: () => {},
		url: new URL(urlStr),
		isDataRequest: false,
		isSubRequest: false,
		isRemoteRequest: false,
		tracing: {} as RequestEvent['tracing']
	};

	return handle({
		event,
		resolve: async () => await Promise.resolve(handler(event as Parameters<typeof handler>[0]))
	});
}

function assertSecurityHeaders(res: Response): void {
	expect(res.headers.get('X-Frame-Options')).toBe('DENY');
	expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
	expect(res.headers.get('Permissions-Policy')).toContain('camera=()');
	expect(res.headers.get('Referrer-Policy')).toBeTruthy();
	expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
}

async function readJson<T = Record<string, unknown>>(res: Response): Promise<T> {
	return (await res.json()) as T;
}

async function registerPlayer(jar: CookieJar, handle: string, email?: string): Promise<string> {
	const regRes = await callEndpoint(routes.register.POST, jar, {
		method: 'POST',
		path: '/api/auth/register',
		body: {
			handle,
			password: 'StrongPassword9!',
			...(email ? { email } : {}),
			ageConfirmed: true,
			termsAccepted: true
		}
	});
	expect(regRes.status).toBe(201);
	const payload = await readJson<{ user: { id: string } }>(regRes);
	return payload.user.id;
}

function createKerbScorePayload(runToken: string, value = 62_000) {
	return {
		boardKey: 'club-circuit:time-trial',
		value,
		runToken,
		meta: { trackId: 'club-circuit', mode: 'time-trial', carId: 'gt3', liveryId: 'crimson' }
	};
}

describe('API route handlers integrated with hooks.server.ts & repository store', () => {
	beforeEach(() => {
		store.reset();
		dbOnline = true;
		mongoPingStatus = 'connected';
		store.config.mongoUri = 'mongodb://127.0.0.1:27017/side_quest_integration';
		store.config.googleClientId = '';
		store.config.googleClientSecret = '';
		store.config.disabledGames = [];
		resetGameFlagsCache();
		clearConsumedRunsForTest();
		clearMemoryRateLimitsForTest();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('enforces registration consent, cookie flags, duplicate handles, and email verification tokens', async () => {
		const jar = createCookieJar();
		const badConsent = await callEndpoint(routes.register.POST, jar, {
			method: 'POST',
			path: '/api/auth/register',
			body: { handle: 'RacerOne', password: 'StrongPassword9!', email: 'racer@example.com' }
		});
		expect(badConsent.status).toBe(400);
		assertSecurityHeaders(badConsent);

		await registerPlayer(jar, 'RacerOne', 'racer@example.com');
		expect(jar.jar.get('sq_session')?.opts).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			secure: true,
			path: '/'
		});

		const dupRes = await callEndpoint(routes.register.POST, createCookieJar(), {
			method: 'POST',
			path: '/api/auth/register',
			body: {
				handle: 'racerone',
				password: 'StrongPassword9!',
				ageConfirmed: true,
				termsAccepted: true
			}
		});
		expect(dupRes.status).toBe(409);

		const meRes = await callEndpoint(routes.me.GET, jar, { path: '/api/auth/me' });
		expect(await readJson(meRes)).toMatchObject({
			online: true,
			user: { handle: 'RacerOne', hasEmail: true, emailVerified: false }
		});

		const verifyReqRes = await callEndpoint(routes.verifyEmailRequest.POST, jar, {
			method: 'POST',
			path: '/api/auth/verify-email/request'
		});
		expect(verifyReqRes.status).toBe(200);
		const verifyMail = store.sentEmails
			.filter((m) => m.subject.toLowerCase().includes('verify'))
			.at(-1);
		const verifyToken = verifyMail?.text.match(/token=([a-zA-Z0-9_-]+)/)?.[1] ?? '';
		expect(verifyToken.length).toBeGreaterThan(10);

		expect(
			(
				await callEndpoint(routes.verifyEmailConfirm.POST, jar, {
					method: 'POST',
					path: '/api/auth/verify-email/confirm',
					body: { token: verifyToken }
				})
			).status
		).toBe(200);
		expect(
			(
				await callEndpoint(routes.verifyEmailConfirm.POST, jar, {
					method: 'POST',
					path: '/api/auth/verify-email/confirm',
					body: { token: verifyToken }
				})
			).status
		).toBe(400);
	});

	it('covers profile, password rotation, forgot/reset password, support, GDPR export & cascade delete', async () => {
		const jar = createCookieJar();
		await registerPlayer(jar, 'RacerOne', 'racer@example.com');

		expect(
			(await callEndpoint(routes.accountProfile.GET, jar, { path: '/api/account/profile' })).status
		).toBe(200);
		expect(
			(
				await callEndpoint(routes.accountProfile.PUT, jar, {
					method: 'PUT',
					path: '/api/account/profile',
					body: { handle: 'RacerPrime', bio: 'Clean laps only' }
				})
			).status
		).toBe(200);
		expect(
			(
				await callEndpoint(routes.accountPassword.PUT, jar, {
					method: 'PUT',
					path: '/api/account/password',
					body: { currentPassword: 'StrongPassword9!', newPassword: 'BetterPassword99!' }
				})
			).status
		).toBe(200);

		const forgotRes = await callEndpoint(routes.forgotPassword.POST, createCookieJar(), {
			method: 'POST',
			path: '/api/auth/forgot-password',
			body: { identifier: 'racer@example.com' }
		});
		expect(forgotRes.status).toBe(200);
		const resetMail = store.sentEmails.find((m) => m.subject.toLowerCase().includes('reset'));
		const resetToken = resetMail?.text.match(/token=([a-zA-Z0-9_-]+)/)?.[1] ?? '';

		expect(
			(
				await callEndpoint(routes.resetPassword.POST, createCookieJar(), {
					method: 'POST',
					path: '/api/auth/reset-password',
					body: { token: resetToken, newPassword: 'RecoveredPass123!' }
				})
			).status
		).toBe(200);

		const loginJar = createCookieJar();
		expect(
			(
				await callEndpoint(routes.login.POST, loginJar, {
					method: 'POST',
					path: '/api/auth/login',
					body: { handle: 'RacerPrime', password: 'RecoveredPass123!' }
				})
			).status
		).toBe(200);

		expect(
			(
				await callEndpoint(routes.support.POST, loginJar, {
					method: 'POST',
					path: '/api/support',
					body: {
						category: 'Bug Report',
						subject: 'Telemetry check',
						replyEmail: 'racer@example.com',
						message: 'Everything works cleanly across integration checks.'
					}
				})
			).status
		).toBe(201);

		const exportRes = await callEndpoint(routes.accountExport.GET, loginJar, {
			path: '/api/account/export'
		});
		expect(exportRes.status).toBe(200);
		expect(exportRes.headers.get('Cache-Control')).toBe('no-store');
		expect(exportRes.headers.get('Content-Disposition')).toContain('sidequest-RacerPrime-export');

		expect(
			(
				await callEndpoint(routes.account.DELETE, loginJar, {
					method: 'DELETE',
					path: '/api/account',
					body: { confirmHandle: 'WrongHandle' }
				})
			).status
		).toBe(400);
		expect(
			(
				await callEndpoint(routes.account.DELETE, loginJar, {
					method: 'DELETE',
					path: '/api/account',
					body: { confirmHandle: 'RacerPrime' }
				})
			).status
		).toBe(200);
		expect(store.usersMap.size).toBe(0);
		expect(store.sessionsMap.size).toBe(0);
		expect(
			(await callEndpoint(routes.logout.POST, jar, { method: 'POST', path: '/api/auth/logout' }))
				.status
		).toBe(200);
	});

	it('authorizes the scheduled account-deletion recovery job', async () => {
		const jar = createCookieJar();
		const path = '/api/cron/account-deletions';
		const finishPending = vi.spyOn(store.repositories.accountDeletions, 'finishPending');
		const call = (authorization?: string) =>
			callEndpoint(routes.accountDeletionJob.GET, jar, {
				path,
				headers: authorization ? { Authorization: authorization } : undefined
			});
		expect((await call()).status).toBe(401);
		expect((await call('Bearer invalid-test-account-deletion-secret')).status).toBe(401);
		expect(finishPending).not.toHaveBeenCalled();
		finishPending.mockResolvedValueOnce({ deleted: 1, pending: 0 });
		const success = await call('Bearer local-test-account-deletion-secret');
		expect(success.status).toBe(200);
		expect(success.headers.get('Cache-Control')).toBe('no-store');
		expect(await readJson(success)).toEqual({ deleted: 1, pending: 0 });
		finishPending.mockResolvedValueOnce({ deleted: 0, pending: 1 });
		expect((await call('Bearer local-test-account-deletion-secret')).status).toBe(503);
	});

	it('covers Google OAuth state validation, health, telemetry & 401/404/413/415/429/503 gates', async () => {
		const jar = createCookieJar();
		const googleDisabled = await callEndpoint(routes.googleStart.GET, jar, {
			path: '/api/auth/google'
		});
		expect(googleDisabled.status).toBe(302);
		expect(googleDisabled.headers.get('Location')).toBe('/?auth_error=google_unavailable');

		store.config.googleClientId = 'cid';
		store.config.googleClientSecret = 'csecret';
		const oauthJar = createCookieJar();
		const googleStart = await callEndpoint(routes.googleStart.GET, oauthJar, {
			path: '/api/auth/google?next=/profile&consent=1'
		});
		expect(googleStart.status).toBe(302);
		expect(oauthJar.jar.get('sq_oauth')?.opts.httpOnly).toBe(true);
		const badCallback = await callEndpoint(routes.googleCallback.GET, oauthJar, {
			path: '/api/auth/google/callback?code=abc&state=mismatched'
		});
		expect(badCallback.headers.get('Location')).toBe('/?auth_error=oauth_state_invalid');
		expect(badCallback.headers.get('Referrer-Policy')).toBe('no-referrer');

		expect((await callEndpoint(routes.health.GET, jar, { path: '/api/health' })).status).toBe(200);
		mongoPingStatus = 'unreachable';
		expect((await callEndpoint(routes.health.GET, jar, { path: '/api/health' })).status).toBe(503);

		expect(
			(
				await callEndpoint(routes.telemetry.POST, jar, {
					method: 'POST',
					path: '/api/telemetry/game',
					body: { gameSlug: 'kerb-racing', event: 'game_start' }
				})
			).status
		).toBe(202);
		expect(
			(
				await callEndpoint(routes.telemetry.POST, jar, {
					method: 'POST',
					path: '/api/telemetry/game',
					rawBody: '{"gameSlug":"kerb-racing","event":"game_start"}',
					headers: { 'Content-Type': 'text/plain' }
				})
			).status
		).toBe(415);
		expect(
			(
				await callEndpoint(routes.telemetry.POST, jar, {
					method: 'POST',
					path: '/api/telemetry/game',
					body: { gameSlug: 'kerb-racing', event: 'game_crash', errorType: 'x'.repeat(2500) }
				})
			).status
		).toBe(413);

		expect(
			(
				await callEndpoint(routes.gameSession.POST, jar, {
					method: 'POST',
					path: '/api/games/kerb-racing/session',
					params: { slug: 'kerb-racing' }
				})
			).status
		).toBe(401);
		expect(
			(
				await callEndpoint(routes.gameScores.GET, jar, {
					path: '/api/games/unknown-title/scores',
					params: { slug: 'unknown-title' }
				})
			).status
		).toBe(404);
		store.config.disabledGames = ['ping-pong'];
		expect(
			(
				await callEndpoint(routes.gameState.GET, jar, {
					path: '/api/games/ping-pong/state',
					params: { slug: 'ping-pong' }
				})
			).status
		).toBe(503);

		for (let i = 0; i < 10; i += 1) {
			expect(
				(
					await callEndpoint(routes.login.POST, createCookieJar(), {
						method: 'POST',
						path: '/api/auth/login',
						body: { handle: 'nobody', password: 'WrongPassword1!' },
						clientIp: '198.51.100.77'
					})
				).status
			).toBe(401);
		}
		const throttled = await callEndpoint(routes.login.POST, createCookieJar(), {
			method: 'POST',
			path: '/api/auth/login',
			body: { handle: 'nobody', password: 'WrongPassword1!' },
			clientIp: '198.51.100.77'
		});
		expect(throttled.status).toBe(429);
	});

	it('covers run tokens, anti-cheat duration, state sync, period leaderboards, overview & 503 outage', async () => {
		const jar = createCookieJar();
		const userId = await registerPlayer(jar, 'TelemetryAce');

		expect(
			(
				await callEndpoint(routes.gameState.PUT, jar, {
					method: 'PUT',
					path: '/api/games/kerb-racing/state',
					params: { slug: 'kerb-racing' },
					headers: { 'X-Sidequest-Account': 'different-user-id' },
					body: { schemaVersion: 1 }
				})
			).status
		).toBe(403);
		expect(
			(
				await callEndpoint(routes.gameState.PUT, jar, {
					method: 'PUT',
					path: '/api/games/kerb-racing/state',
					params: { slug: 'kerb-racing' },
					body: { pad: 'a'.repeat(70_000) }
				})
			).status
		).toBe(413);
		expect(
			(
				await callEndpoint(routes.gameState.PUT, jar, {
					method: 'PUT',
					path: '/api/games/kerb-racing/state',
					params: { slug: 'kerb-racing' },
					headers: { 'X-Sidequest-Save-Revision': 'test-save-revision-1' },
					body: { schemaVersion: 1, selectedCarId: 'gt3', selectedLiveryId: 'crimson' }
				})
			).status
		).toBe(200);
		const storedRevision = [...store.gameStatesMap.values()][0]?.revision;
		expect(
			[...store.rateLimitsMap.keys()].some((key) => key.startsWith('game_state:' + userId))
		).toBe(true);
		const repeated = await callEndpoint(routes.gameState.PUT, jar, {
			method: 'PUT',
			path: '/api/games/kerb-racing/state',
			params: { slug: 'kerb-racing' },
			headers: { 'X-Sidequest-Save-Revision': 'test-save-revision-1' },
			body: { schemaVersion: 1, selectedCarId: 'gt3', selectedLiveryId: 'crimson' }
		});
		expect(repeated.status).toBe(200);
		expect(await readJson(repeated)).toMatchObject({
			envelope: { saveRevision: 'test-save-revision-1' }
		});
		expect([...store.gameStatesMap.values()][0]?.revision).toBe(storedRevision);
		expect(
			(
				await callEndpoint(routes.gameState.GET, jar, {
					path: '/api/games/kerb-racing/state',
					params: { slug: 'kerb-racing' }
				})
			).status
		).toBe(200);

		const baseNow = Date.now();
		vi.spyOn(Date, 'now').mockReturnValue(baseNow);
		const sessionRes = await callEndpoint(routes.gameSession.POST, jar, {
			method: 'POST',
			path: '/api/games/kerb-racing/session',
			params: { slug: 'kerb-racing' },
			body: { boardKey: 'club-circuit:time-trial' }
		});
		const { runToken } = await readJson<{ runToken: string }>(sessionRes);

		expect(
			(
				await callEndpoint(routes.gameScores.POST, jar, {
					method: 'POST',
					path: '/api/games/kerb-racing/scores',
					params: { slug: 'kerb-racing' },
					body: createKerbScorePayload(runToken)
				})
			).status
		).toBe(400);

		vi.spyOn(Date, 'now').mockReturnValue(baseNow + 70_000);
		expect(
			(
				await callEndpoint(routes.gameScores.POST, jar, {
					method: 'POST',
					path: '/api/games/kerb-racing/scores',
					params: { slug: 'kerb-racing' },
					body: createKerbScorePayload(runToken)
				})
			).status
		).toBe(200);
		const replay = await callEndpoint(routes.gameScores.POST, jar, {
			method: 'POST',
			path: '/api/games/kerb-racing/scores',
			params: { slug: 'kerb-racing' },
			body: createKerbScorePayload(runToken, 61_000)
		});
		expect(replay.status).toBe(409);
		expect(await readJson(replay)).toMatchObject({ retryable: false });

		const dailyRequest = {
			path: '/api/games/kerb-racing/scores?boardKey=club-circuit:time-trial&period=daily&includeMe=1',
			params: { slug: 'kerb-racing' }
		};
		const guestDaily = await callEndpoint(routes.gameScores.GET, createCookieJar(), dailyRequest);
		expect(guestDaily.headers.get('Cache-Control')).toBe('private, no-store');
		const dailyMe = await callEndpoint(routes.gameScores.GET, jar, dailyRequest);
		expect(dailyMe.headers.get('Cache-Control')).toBe('private, no-store');
		expect(await readJson(dailyMe)).toMatchObject({
			online: true,
			period: 'daily',
			playerRank: { rank: 1, value: 62_000 }
		});

		const personalGlobal = { path: '/api/leaderboards/global?includeMe=1' };
		const guestGlobal = await callEndpoint(
			routes.globalLeaderboard.GET,
			createCookieJar(),
			personalGlobal
		);
		expect(guestGlobal.headers.get('Cache-Control')).toBe('private, no-store');
		const signedGlobal = await callEndpoint(routes.globalLeaderboard.GET, jar, personalGlobal);
		expect(signedGlobal.headers.get('Cache-Control')).toBe('private, no-store');
		expect(await readJson(signedGlobal)).toMatchObject({ playerRank: { rank: 1 } });

		const globalAnon = await callEndpoint(routes.globalLeaderboard.GET, createCookieJar(), {
			path: '/api/leaderboards/global?limit=10'
		});
		expect(globalAnon.headers.get('Cache-Control')).toBe(
			'public, s-maxage=15, stale-while-revalidate=60'
		);
		expect(await readJson<{ entries: { userId: string }[] }>(globalAnon)).toMatchObject({
			entries: [{ userId }]
		});
		expect(
			(
				await callEndpoint(routes.globalLeaderboard.GET, createCookieJar(), {
					path: '/api/leaderboards/global?cursor=not-valid'
				})
			).status
		).toBe(400);

		const overviewRes = await callEndpoint(routes.accountOverview.GET, jar, {
			path: '/api/account/overview'
		});
		expect(await readJson(overviewRes)).toMatchObject({ online: true, user: { id: userId } });

		dbOnline = false;
		expect(
			(
				await callEndpoint(routes.gameScores.POST, jar, {
					method: 'POST',
					path: '/api/games/kerb-racing/scores',
					params: { slug: 'kerb-racing' },
					body: { boardKey: 'club-circuit:time-trial', value: 62_000 }
				})
			).status
		).toBe(503);
	});
});
