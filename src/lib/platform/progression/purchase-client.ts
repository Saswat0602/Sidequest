import type { PurchaseRequest, PurchaseSuccessPayload } from '#lib/platform/progression/economy.js';

export type ClientPurchaseResult =
	| { readonly ok: true; readonly purchase: PurchaseSuccessPayload }
	| { readonly ok: false; readonly status: number; readonly error: string };

export function createPurchaseId(prefix = 'buy'): string {
	const raw =
		typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
			? crypto.randomUUID().replace(/-/g, '')
			: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
	return `${prefix}_${raw}`.slice(0, 48);
}

/**
 * Calls `POST /api/games/[slug]/purchase` for signed-in accounts.
 * Never fakes a local deduction when offline or when the request fails.
 */
export async function submitServerPurchase(input: {
	readonly slug: string;
	readonly accountId: string;
	readonly request: PurchaseRequest;
	readonly online: boolean;
	readonly fetcher?: typeof fetch;
}): Promise<ClientPurchaseResult> {
	if (!input.online) {
		return { ok: false, status: 0, error: 'Connect to spend Credits.' };
	}
	const fetcher = input.fetcher ?? fetch;
	let res: Response;
	try {
		res = await fetcher(`/api/games/${encodeURIComponent(input.slug)}/purchase`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'X-Sidequest-Account': input.accountId
			},
			body: JSON.stringify(input.request)
		});
	} catch {
		return { ok: false, status: 0, error: 'Network error. Connect to spend Credits.' };
	}

	let payload: unknown;
	try {
		payload = await res.json();
	} catch {
		payload = null;
	}
	const rec = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
	if (!res.ok || !rec || rec.ok !== true || !rec.purchase || typeof rec.purchase !== 'object') {
		const msg =
			typeof rec?.error === 'string' && rec.error.trim().length > 0
				? rec.error
				: res.status === 409
					? 'Balance changed. Please retry purchase.'
					: 'Purchase failed. Please try again.';
		return { ok: false, status: res.status, error: msg };
	}
	return { ok: true, purchase: rec.purchase as PurchaseSuccessPayload };
}
