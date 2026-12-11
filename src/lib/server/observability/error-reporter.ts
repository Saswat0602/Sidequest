import {
	scrubSensitiveText,
	summarizeSafeError
} from '#lib/platform/observability/error-sanitizer.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';

export interface ParsedSentryDsn {
	readonly endpoint: string;
	readonly publicKey: string;
}

export interface ServerErrorReportInput {
	readonly errorId: string;
	readonly kind: string;
	readonly method: string;
	readonly path: string;
	readonly error: unknown;
	readonly config: Pick<ServerAuthConfig, 'sentryDsn' | 'appVersion'>;
	readonly fetchImpl?: typeof fetch;
}

/**
 * Parses a standard Sentry DSN into its ingestion envelope URL without requiring an SDK.
 */
export function parseSentryDsn(rawDsn: string | undefined): ParsedSentryDsn | null {
	const trimmed = (rawDsn ?? '').trim();
	if (!trimmed) return null;

	try {
		const url = new URL(trimmed);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		const publicKey = decodeURIComponent(url.username);
		if (!publicKey) return null;

		const segments = url.pathname.split('/').filter(Boolean);
		const projectId = segments.pop();
		if (!projectId) return null;

		const basePath = segments.length > 0 ? `/${segments.join('/')}` : '';
		return {
			endpoint: `${url.protocol}//${url.host}${basePath}/api/${encodeURIComponent(projectId)}/envelope/`,
			publicKey
		};
	} catch {
		return null;
	}
}

function buildSentryEnvelopeBody(input: {
	readonly eventId: string;
	readonly dsn: ParsedSentryDsn;
	readonly release: string;
	readonly kind: string;
	readonly method: string;
	readonly path: string;
	readonly errorType: string;
	readonly message: string;
}): string {
	const sentAt = new Date().toISOString();
	const envelopeHeader = JSON.stringify({
		event_id: input.eventId,
		sent_at: sentAt
	});
	const itemHeader = JSON.stringify({ type: 'event' });
	const eventPayload = JSON.stringify({
		event_id: input.eventId,
		timestamp: Date.now() / 1000,
		level: 'error',
		platform: 'node',
		release: input.release,
		tags: { kind: input.kind, method: input.method },
		request: { method: input.method, url: input.path },
		exception: {
			values: [{ type: input.errorType, value: input.message }]
		}
	});
	return `${envelopeHeader}\n${itemHeader}\n${eventPayload}`;
}

/**
 * Emits a structured PII-scrubbed JSON error log and optionally dispatches a Sentry envelope.
 */
export function reportServerError(input: ServerErrorReportInput): void {
	const summary = summarizeSafeError(input.error);
	const cleanPath = scrubSensitiveText(input.path);
	const release = input.config.appVersion || '0.0.1';

	console.error(
		JSON.stringify({
			level: 'error',
			source: 'server',
			errorId: input.errorId,
			kind: input.kind,
			method: input.method,
			path: cleanPath,
			errorType: summary.errorType,
			message: summary.message,
			release
		})
	);

	const dsn = parseSentryDsn(input.config.sentryDsn);
	const fetchFn = input.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
	if (!dsn || !fetchFn) return;

	const eventId = input.errorId.replace(/-/g, '').slice(0, 32);
	const body = buildSentryEnvelopeBody({
		eventId,
		dsn,
		release,
		kind: input.kind,
		method: input.method,
		path: cleanPath,
		errorType: summary.errorType,
		message: summary.message
	});

	void fetchFn(dsn.endpoint, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/x-sentry-envelope',
			'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${dsn.publicKey}`
		},
		body,
		signal: AbortSignal.timeout(1500)
	}).catch(() => undefined);
}
