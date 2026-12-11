import { expect, it, vi } from 'vitest';
import {
	clearQueuedScoresForUser,
	flushGameScores,
	queueGameScore
} from '#lib/platform/progression/score-outbox.js';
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
		expect(fetch).toHaveBeenCalledTimes(2);
		const [firstUrl, firstInit] = fetch.mock.calls[0] ?? [];
		const [url, init] = fetch.mock.lastCall ?? [];
		expect(firstUrl).toBe('/api/games/kerb-racing/scores');
		expect(url).toBe('/api/games/kerb-racing/scores');
		const firstBody = JSON.parse(typeof firstInit?.body === 'string' ? firstInit.body : '{}') as {
			submissionId?: string;
		};
		const retryBody = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
			submissionId?: string;
		};
		expect(typeof firstBody.submissionId).toBe('string');
		expect(firstBody.submissionId?.length).toBeGreaterThanOrEqual(8);
		expect(retryBody.submissionId).toBe(firstBody.submissionId);
		expect(new Headers(init?.headers).get('X-Sidequest-Account')).toBe('driver-a');
	} finally {
		fetch.mockRestore();
	}

	// Clearing driver-a outbox wipes only driver-a queued records
	queueGameScore('driver-a', 'kerb-racing', score, storage);
	queueGameScore('driver-b', 'kerb-racing', score, storage);
	expect(entries.size).toBe(2);
	clearQueuedScoresForUser('driver-a', storage);
	expect(entries.size).toBe(1);
	expect([...entries.keys()][0]).toContain('driver-b');
});
