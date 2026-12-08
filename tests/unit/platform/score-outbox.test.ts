import { expect, it, vi } from 'vitest';
import { flushGameScores, queueGameScore } from '#lib/platform/progression/score-outbox.js';
import type { StorageLike } from '#lib/platform/storage/json-storage.js';

it('retains transient failures and retries only for the same account', async () => {
	const entries = new Map<string, string>();
	const storage: StorageLike = {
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
	};
	const score = {
		boardKey: 'race',
		direction: 'asc',
		value: 35000,
		formattedValue: '35s'
	} as const;
	const fetch = vi
		.spyOn(globalThis, 'fetch')
		.mockResolvedValueOnce(new Response(null, { status: 503 }));
	try {
		queueGameScore('driver-a', 'kerb-racing', score, storage);
		await flushGameScores('driver-a', storage);
		expect(entries.size).toBe(1);
		await flushGameScores('driver-b', storage);
		expect(fetch).toHaveBeenCalledTimes(1);
		fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
		await flushGameScores('driver-a', storage);
		expect(entries.size).toBe(0);
		const [url, init] = fetch.mock.lastCall ?? [];
		expect(url).toBe('/api/games/kerb-racing/scores');
		expect(new Headers(init?.headers).get('X-Sidequest-Account')).toBe('driver-a');
	} finally {
		fetch.mockRestore();
	}
});
