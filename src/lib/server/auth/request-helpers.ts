import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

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
