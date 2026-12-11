import { describe, expect, it, vi } from 'vitest';
import {
	scrubSensitiveText,
	summarizeSafeError
} from '#lib/platform/observability/error-sanitizer.js';
import { parseSentryDsn, reportServerError } from '#lib/server/observability/error-reporter.js';
import { handleError as handleClientError } from '../../../src/hooks.client.js';

describe('error sanitization and observability reporting', () => {
	it('scrubs DB credentials, Bearer tokens, query secrets, and email PII', () => {
		const raw =
			'mongodb+srv://testuser:synthetic-pass-99@cluster.example.invalid/sidequest Bearer synthetic.token.123 /verify?token=tok_abc driver@example.com';
		const scrubbed = scrubSensitiveText(raw);

		expect(scrubbed).not.toContain('synthetic-pass-99');
		expect(scrubbed).not.toContain('synthetic.token.123');
		expect(scrubbed).not.toContain('tok_abc');
		expect(scrubbed).not.toContain('driver@example.com');
		expect(scrubbed).toContain('[REDACTED]');
		expect(scrubbed).toContain('[REDACTED_EMAIL]');

		const summary = summarizeSafeError(new TypeError(raw));
		expect(summary.errorType).toBe('TypeError');
		expect(summary.message).not.toContain('synthetic-pass-99');
	});

	it('parses valid Sentry DSNs into envelope endpoints and rejects invalid inputs', () => {
		expect(parseSentryDsn('')).toBeNull();
		expect(parseSentryDsn('not-a-url')).toBeNull();
		expect(parseSentryDsn('https://public@sentry.example')).toBeNull();

		expect(parseSentryDsn('https://abc123@o45.ingest.sentry.example/9988')).toEqual({
			endpoint: 'https://o45.ingest.sentry.example/api/9988/envelope/',
			publicKey: 'abc123'
		});
	});

	it('emits structured JSON error log and forwards Sentry envelope without throwing', () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));

		reportServerError({
			errorId: '11111111-2222-3333-4444-555555555555',
			kind: 'unexpected',
			method: 'POST',
			path: '/api/auth/login?token=secret123',
			error: new Error('Failed for driver@example.com'),
			config: {
				sentryDsn: 'https://pub@o1.ingest.sentry.example/42',
				appVersion: '1.2.3'
			},
			fetchImpl: fetchMock
		});

		expect(errSpy).toHaveBeenCalledOnce();
		const logged = JSON.parse(String(errSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
		expect(logged).toMatchObject({
			level: 'error',
			source: 'server',
			method: 'POST',
			release: '1.2.3'
		});
		expect(JSON.stringify(logged)).not.toContain('secret123');
		expect(JSON.stringify(logged)).not.toContain('driver@example.com');

		expect(fetchMock).toHaveBeenCalledOnce();
		const [endpoint, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(endpoint).toBe('https://o1.ingest.sentry.example/api/42/envelope/');
		expect(typeof init.body === 'string' ? init.body : '').toContain('"release":"1.2.3"');
		errSpy.mockRestore();
	});

	it('sanitizes unexpected errors in hooks.client.ts and keeps framework 404 navigation quiet', () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const mockEvent = {
			params: {},
			route: { id: null },
			url: new URL('https://sidequest.example/verify-email?token=raw-token')
		} as unknown as Parameters<typeof handleClientError>[0]['event'];

		const notFound = handleClientError({
			kind: 'framework',
			error: { status: 404, message: 'Not found' },
			event: mockEvent
		});
		expect(notFound).toEqual({ message: 'Page not found.' });
		expect(errSpy).not.toHaveBeenCalled();

		const crash = handleClientError({
			kind: 'unknown',
			error: new Error('Boom for player@example.com'),
			event: mockEvent
		});
		expect(crash).toEqual({
			message: 'Something went wrong. Please reload or return to the Hub.'
		});
		expect(errSpy).toHaveBeenCalledOnce();
		expect(String(errSpy.mock.calls[0]?.[0])).not.toContain('player@example.com');
		errSpy.mockRestore();
	});
});

describe('GET /api/health endpoint', () => {
	it('returns 200 with Cache-Control: no-store when DB is disabled or connected, and 503 when unreachable', async () => {
		vi.resetModules();
		const pingMock = vi.fn();
		vi.doMock('#lib/server/config/env.js', () => ({
			getServerConfig: () => ({ appVersion: '0.9.0' })
		}));
		vi.doMock('#lib/server/db/mongo.js', () => ({
			pingMongoDatabase: pingMock
		}));

		const { GET } = await import('../../../src/routes/api/health/+server.js');
		const dummyEvent = {} as Parameters<typeof GET>[0];

		pingMock.mockResolvedValueOnce('disabled');
		const disabledRes = await GET(dummyEvent);
		expect(disabledRes.status).toBe(200);
		expect(disabledRes.headers.get('Cache-Control')).toBe('no-store');
		expect(await disabledRes.json()).toMatchObject({
			ok: true,
			db: 'disabled',
			version: '0.9.0'
		});

		pingMock.mockResolvedValueOnce('connected');
		const okRes = await GET(dummyEvent);
		expect(okRes.status).toBe(200);
		expect(await okRes.json()).toMatchObject({ ok: true, db: 'connected' });

		pingMock.mockResolvedValueOnce('unreachable');
		const downRes = await GET(dummyEvent);
		expect(downRes.status).toBe(503);
		expect(downRes.headers.get('Cache-Control')).toBe('no-store');
		expect(await downRes.json()).toMatchObject({ ok: false, db: 'unreachable' });
		vi.doUnmock('#lib/server/config/env.js');
		vi.doUnmock('#lib/server/db/mongo.js');
	});
});
