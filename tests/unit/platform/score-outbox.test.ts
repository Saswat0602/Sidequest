import { afterEach, expect, it, vi } from 'vitest';
import {
	clearQueuedScoresForUser,
	flushGameScores,
	queueGameScore
} from '#lib/platform/progression/score-outbox.js';
import type { StorageLike } from '#lib/platform/storage/json-storage.js';

const score = { boardKey: 'race', direction: 'asc', value: 35000, formattedValue: '35s' } as const;

function createStorage(): { storage: StorageLike; entries: Map<string, string> } {
	const entries = new Map<string, string>();
	return {
		entries,
		storage: {
			getItem: (key) => entries.get(key) ?? null,
			setItem: (key, value) => {
				entries.set(key, value);
			},
			removeItem: (key) => {
				entries.delete(key);
			},
			get length() {
				return entries.size;
			},
			key: (index) => [...entries.keys()][index] ?? null
		}
	};
}

afterEach(() => vi.restoreAllMocks());

it('keeps transient results account-scoped and preserves the submission ID across retries', async () => {
	const { storage, entries } = createStorage();
	const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
	const fetch = vi
		.spyOn(globalThis, 'fetch')
		.mockResolvedValueOnce(new Response(null, { status: 503 }));
	queueGameScore('driver-a', 'kerb-racing', score, storage);
	expect(await flushGameScores('driver-a', storage)).toEqual({ synced: false, retryAt: 11_000 });
	expect(entries.size).toBe(1);
	await flushGameScores('driver-b', storage);
	await flushGameScores('driver-a', storage);
	expect(fetch).toHaveBeenCalledTimes(1);
	now.mockReturnValue(11_000);
	fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
	expect(await flushGameScores('driver-a', storage)).toEqual({ synced: true, retryAt: null });
	expect(entries.size).toBe(0);
	const [firstUrl, firstInit] = fetch.mock.calls[0] ?? [];
	const [url, init] = fetch.mock.lastCall ?? [];
	expect(firstUrl).toBe('/api/games/kerb-racing/scores');
	expect(url).toBe(firstUrl);
	expect(init?.body).toBe(firstInit?.body);
	expect(new Headers(init?.headers).get('X-Sidequest-Account')).toBe('driver-a');

	queueGameScore('driver-a', 'kerb-racing', score, storage);
	queueGameScore('driver-b', 'kerb-racing', score, storage);
	clearQueuedScoresForUser('driver-a', storage);
	expect(entries.size).toBe(1);
	expect([...entries.keys()][0]).toContain('driver-b');
});

it('continues after terminal conflicts, rate limits, game outages and network errors', async () => {
	const { storage, entries } = createStorage();
	const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
	const fetch = vi
		.spyOn(globalThis, 'fetch')
		.mockResolvedValueOnce(Response.json({ retryable: false }, { status: 409 }))
		.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '12' } }))
		.mockResolvedValueOnce(
			new Response(null, {
				status: 503,
				headers: { 'Retry-After': new Date(32_000).toUTCString() }
			})
		)
		.mockRejectedValueOnce(new TypeError('Network error'))
		.mockResolvedValueOnce(new Response(null, { status: 200 }));
	for (const slug of ['kerb-racing', 'neon-dash', 'skyhook', 'nebula-dash', 'pacman']) {
		queueGameScore('mixed-driver', slug, { ...score, submissionId: `attempt-${slug}` }, storage);
	}
	expect(await flushGameScores('mixed-driver', storage)).toEqual({ synced: true, retryAt: 11_000 });
	expect(fetch).toHaveBeenCalledTimes(5);
	expect([...entries.keys()]).toEqual([
		'sq_score_outbox_v1/mixed-driver/neon-dash/attempt-neon-dash',
		'sq_score_outbox_v1/mixed-driver/skyhook/attempt-skyhook',
		'sq_score_outbox_v1/mixed-driver/nebula-dash/attempt-nebula-dash'
	]);
	now.mockReturnValue(11_000);
	fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
	expect(await flushGameScores('mixed-driver', storage)).toEqual({ synced: true, retryAt: 22_000 });
	expect(fetch.mock.lastCall?.[0]).toBe('/api/games/nebula-dash/scores');
	now.mockReturnValue(22_000);
	fetch.mockResolvedValueOnce(Response.json({ retryable: true }, { status: 409 }));
	expect(await flushGameScores('mixed-driver', storage)).toEqual({
		synced: false,
		retryAt: 24_000
	});
	expect(fetch.mock.lastCall?.[0]).toBe('/api/games/neon-dash/scores');
});

it('keeps legacy entries and starts no more requests after the owning session ends', async () => {
	const { storage, entries } = createStorage();
	const key = 'sq_score_outbox_v1/signed-out/kerb-racing/legacy-attempt';
	storage.setItem(key, JSON.stringify(score));
	queueGameScore('signed-out', 'neon-dash', score, storage);
	let current = true;
	const response = Promise.withResolvers<Response>();
	const started = Promise.withResolvers<void>();
	const fetch = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
		started.resolve();
		return response.promise;
	});
	const pending = flushGameScores('signed-out', storage, () => current);
	await started.promise;
	current = false;
	response.resolve(new Response(null, { status: 200 }));
	await pending;
	expect(fetch).toHaveBeenCalledTimes(1);
	expect(entries.size).toBe(2);
	const headers = new Headers(fetch.mock.lastCall?.[1]?.headers);
	expect(headers.get('X-Sidequest-Account')).toBe('signed-out');
	expect(fetch.mock.lastCall?.[1]?.body).toContain('"submissionId":"legacy-attempt"');
	await flushGameScores('other', storage);
	expect(fetch).toHaveBeenCalledTimes(1);
	current = true;
	fetch
		.mockResolvedValueOnce(new Response(null, { status: 200 }))
		.mockResolvedValueOnce(new Response(null, { status: 200 }));
	await flushGameScores('signed-out', storage, () => current);
	expect(entries.size).toBe(0);
});
