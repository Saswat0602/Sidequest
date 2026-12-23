import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signCookieValue } from '#lib/server/auth/crypto.js';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';

const TEST_SESSION_SECRET = 'test-session-secret-must-be-32-chars!!';

const mockConfig = {
	mongoUri: 'mongodb://127.0.0.1:27017/side_quest_test',
	mongoDbName: 'side_quest_test',
	sessionSecret: TEST_SESSION_SECRET,
	encryptionKey: 'test-encryption-key-must-be-32-chars!!',
	googleClientId: '',
	googleClientSecret: ''
};

const getServerRepositoriesMock = vi.fn();
const resolveUserBySessionTokenMock = vi.fn();

vi.mock('#lib/server/config/env.js', () => ({
	getServerConfig: () => mockConfig,
	isGoogleOAuthConfigured: () => false,
	isMongoConfigured: (cfg = mockConfig) => cfg.mongoUri.length > 0
}));

vi.mock('#lib/server/db/container.js', () => ({
	getServerRepositories: getServerRepositoriesMock
}));

vi.mock('#lib/server/services/auth-service.js', () => ({
	resolveUserBySessionToken: resolveUserBySessionTokenMock
}));

function createMockEvent(
	cookieValue?: string,
	urlStr = 'http://localhost/'
): RequestEvent & {
	locals: { user: PublicUser | null; dbOnline: boolean; googleEnabled: boolean };
} {
	const store = new Map<string, string>();
	if (cookieValue !== undefined) {
		store.set('sq_session', cookieValue);
	}
	return {
		cookies: {
			get: (name: string) => store.get(name)
		},
		locals: {
			user: null,
			dbOnline: false,
			googleEnabled: false
		},
		request: new Request(urlStr),
		url: new URL(urlStr)
	} as unknown as RequestEvent & {
		locals: { user: PublicUser | null; dbOnline: boolean; googleEnabled: boolean };
	};
}

describe('hooks.server.ts lazy DB session resolution and handleError', () => {
	beforeEach(() => {
		mockConfig.mongoUri = 'mongodb://127.0.0.1:27017/side_quest_test';
		getServerRepositoriesMock.mockReset();
		resolveUserBySessionTokenMock.mockReset();
	});

	it('skips getServerRepositories on anonymous requests with no sq_session cookie', async () => {
		const { handle } = await import('../../../src/hooks.server.js');
		const event = createMockEvent(undefined, 'http://localhost/');
		const resolve = vi.fn(() => Promise.resolve(new Response('ok')));

		await handle({ event, resolve });

		expect(getServerRepositoriesMock).not.toHaveBeenCalled();
		expect(event.locals.dbOnline).toBe(true);
		expect(event.locals.user).toBeNull();
		expect(resolve).toHaveBeenCalledOnce();
	});

	it('skips getServerRepositories when sq_session fails HMAC verification', async () => {
		const { handle } = await import('../../../src/hooks.server.js');
		const event = createMockEvent('forged-session-token.invalid-sig');
		const resolve = vi.fn(() => Promise.resolve(new Response('ok')));

		await handle({ event, resolve });

		expect(getServerRepositoriesMock).not.toHaveBeenCalled();
		expect(event.locals.user).toBeNull();
	});

	it('connects to DB and resolves user only when signed sq_session cookie is valid', async () => {
		const { handle } = await import('../../../src/hooks.server.js');
		const fakeUser = { id: 'u1', handle: 'driver' } as unknown as PublicUser;
		getServerRepositoriesMock.mockResolvedValue({ users: {} });
		resolveUserBySessionTokenMock.mockResolvedValue(fakeUser);

		const signedCookie = signCookieValue('raw-token-123', TEST_SESSION_SECRET);
		const event = createMockEvent(signedCookie);
		const resolve = vi.fn(() => Promise.resolve(new Response('ok')));

		const response = await handle({ event, resolve });

		expect(getServerRepositoriesMock).toHaveBeenCalledOnce();
		expect(resolveUserBySessionTokenMock).toHaveBeenCalledWith({}, 'raw-token-123');
		expect(event.locals.dbOnline).toBe(true);
		expect(event.locals.user).toEqual(fakeUser);
		expect(response.headers.get('X-Frame-Options')).toBe('DENY');
		expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
		expect(response.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
	});

	it.each(['throw', 'timeout'])(
		'preserves guest access and blocks mutations on a warm session %s',
		async (mode) => {
			const { handle } = await import('../../../src/hooks.server.js');
			const cookie = signCookieValue('valid-session', TEST_SESSION_SECRET);
			getServerRepositoriesMock.mockResolvedValue({ users: {} });
			vi.useFakeTimers();
			try {
				const late = Promise.withResolvers<PublicUser | null>();
				if (mode === 'timeout') resolveUserBySessionTokenMock.mockReturnValue(late.promise);
				else resolveUserBySessionTokenMock.mockRejectedValue(new Error('database offline'));
				const resolve = vi.fn(() => Promise.resolve(new Response('ok')));
				const page = createMockEvent(cookie, 'http://localhost/games/neon-dash');
				const write = createMockEvent(cookie, 'http://localhost/api/games/neon-dash/state');
				Object.assign(write, { request: new Request(write.url, { method: 'PUT' }) });
				const responses = Promise.all([
					handle({ event: page, resolve }),
					handle({ event: write, resolve })
				]);
				await vi.advanceTimersByTimeAsync(2001);
				const [guest, mutation] = await responses;
				expect(guest.status).toBe(200);
				expect(page.locals).toMatchObject({ dbOnline: false, user: null });
				expect(mutation.status).toBe(503);
				expect(mutation.headers.get('Retry-After')).toBe('5');
				expect(mutation.headers.get('Cache-Control')).toBe('no-store');
				expect(resolve).toHaveBeenCalledOnce();
				late.resolve({ id: 'late' } as PublicUser);
				resolveUserBySessionTokenMock.mockResolvedValue({ id: 'restored' });
				const restored = createMockEvent(cookie);
				await handle({ event: restored, resolve });
				expect(restored.locals.user?.id).toBe('restored');
				expect(write.locals.user).toBeNull();
			} finally {
				vi.useRealTimers();
			}
		}
	);

	it('applies no-referrer on reset-password and HSTS over HTTPS', async () => {
		const { handle } = await import('../../../src/hooks.server.js');
		const event = createMockEvent(undefined, 'https://sidequest.example/reset-password?token=abc');
		const resolve = vi.fn(() => Promise.resolve(new Response('ok')));

		const response = await handle({ event, resolve });

		expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
		expect(response.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
	});

	it('sanitizes unexpected exceptions in handleError without leaking secrets or stacks', async () => {
		const { handleError } = await import('../../../src/hooks.server.js');
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const event = createMockEvent(undefined, 'https://example.com/verify-email?token=secret123');

		const result = handleError({
			kind: 'unknown',
			error: new Error('mongodb+srv://admin:supersecret@cluster.example/db failed'),
			event
		});

		expect(result).toEqual({ message: 'An unexpected server error occurred.' });
		expect(errorSpy).toHaveBeenCalledOnce();
		const parsed = JSON.parse(String(errorSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
		const loggedPayload = JSON.stringify(parsed);
		expect(parsed.source).toBe('server');
		expect(loggedPayload).not.toContain('supersecret');
		expect(loggedPayload).not.toContain('token=secret123');
		expect(loggedPayload).toContain('/verify-email');
		errorSpy.mockRestore();
	});
});
