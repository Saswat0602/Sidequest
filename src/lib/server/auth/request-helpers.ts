import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const MAX_SCORE_BODY_BYTES = 8 * 1024;
export const MAX_STATE_BODY_BYTES = 64 * 1024;

export type BoundedJsonResult =
	| { readonly ok: true; readonly text: string; readonly parsed: unknown }
	| { readonly ok: false; readonly status: 400 | 413 | 415; readonly error: string };

/**
 * Enforces `application/json` Content-Type and byte-size ceiling before JSON parsing.
 */
export async function readBoundedJsonBody(
	request: Request,
	maxBytes: number
): Promise<BoundedJsonResult> {
	const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
	if (!contentType.includes('application/json')) {
		return {
			ok: false,
			status: 415,
			error: 'Unsupported Content-Type. Expected application/json.'
		};
	}

	const rawLen = request.headers.get('content-length');
	if (rawLen !== null) {
		const declaredBytes = Number(rawLen);
		if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
			return {
				ok: false,
				status: 413,
				error: `Payload exceeds ${Math.round(maxBytes / 1024)} KB limit.`
			};
		}
	}

	let text: string;
	try {
		text = await request.text();
	} catch {
		return { ok: false, status: 400, error: 'Unable to read request body.' };
	}

	if (Buffer.byteLength(text, 'utf8') > maxBytes) {
		return {
			ok: false,
			status: 413,
			error: `Payload exceeds ${Math.round(maxBytes / 1024)} KB limit.`
		};
	}

	try {
		const parsed: unknown = JSON.parse(text);
		return { ok: true, text, parsed };
	} catch {
		return { ok: false, status: 400, error: 'Invalid JSON payload.' };
	}
}

export async function readJsonRecord(request: Request): Promise<Record<string, unknown> | null> {
	try {
		const raw: unknown = await request.json();
		return isPlainRecord(raw) ? raw : null;
	} catch {
		return null;
	}
}

export function parseAuthCredentials(
	body: Record<string, unknown> | null
): { readonly handle: string; readonly password: string } | null {
	if (!body) return null;
	if (typeof body.handle !== 'string' || typeof body.password !== 'string') return null;
	return { handle: body.handle, password: body.password };
}

/**
 * Normalizes post-auth internal redirects, blocking protocol-relative, backslash, and control chars.
 */
export function sanitizeRedirectPath(rawNext: string | null | undefined): string {
	if (!rawNext) return '/';
	const trimmed = rawNext.trim();
	if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
		return '/';
	}
	for (let i = 0; i < trimmed.length; i += 1) {
		const code = trimmed.charCodeAt(i);
		if (code <= 31 || code === 127) {
			return '/';
		}
	}
	return trimmed;
}
