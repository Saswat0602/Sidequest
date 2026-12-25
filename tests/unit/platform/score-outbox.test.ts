import { afterEach, expect, it, vi } from 'vitest';
import type { RunRewardSummary } from '#lib/platform/progression/economy.js';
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

it('invokes onRewards when POST /scores returns valid rewards and preserves flush return value', async () => {
	const { storage, entries } = createStorage();
	const rewards: RunRewardSummary = {
		xpEarned: 320,
		coinsEarned: 450,
		previousLevel: 1,
		newLevel: 2,
		leveledUp: true,
		wallet: { xp: 320, level: 2, coins: 450, lifetimeCoins: 450 },
		unlockedMilestones: ['Pilot Lv.2', 'Falcon unlocked to buy']
	};
	const fetchSpy = vi
		.spyOn(globalThis, 'fetch')
		.mockResolvedValueOnce(Response.json({ online: true, isNewBest: true, rewards }));
	const onRewards = vi.fn<(slug: string, summary: RunRewardSummary) => void>();

	queueGameScore('pilot-rewards', 'nebula-dash', { ...score, submissionId: 'run-1' }, storage);
	const result = await flushGameScores('pilot-rewards', storage, () => true, onRewards);

	expect(result).toEqual({ synced: true, retryAt: null });
	expect(entries.size).toBe(0);
	expect(fetchSpy).toHaveBeenCalledTimes(1);
	expect(onRewards).toHaveBeenCalledTimes(1);
	expect(onRewards).toHaveBeenCalledWith('nebula-dash', rewards);
});

it.each<{ readonly label: string; readonly response: () => Response }>([
	{ label: 'empty 200 body', response: () => new Response(null, { status: 200 }) },
	{ label: 'invalid JSON', response: () => new Response('{bad-json', { status: 200 }) },
	{ label: 'missing rewards field', response: () => Response.json({ online: true }) },
	{ label: 'null rewards', response: () => Response.json({ online: true, rewards: null }) },
	{
		label: 'missing wallet',
		response: () =>
			Response.json({
				online: true,
				rewards: { xpEarned: 10, coinsEarned: 5, previousLevel: 1, newLevel: 1, leveledUp: false }
			})
	},
	{
		label: 'non-numeric wallet fields',
		response: () =>
			Response.json({
				online: true,
				rewards: {
					xpEarned: '10',
					coinsEarned: 5,
					previousLevel: 1,
					newLevel: 1,
					leveledUp: false,
					wallet: { xp: 10, level: 1, coins: 5, lifetimeCoins: 5 }
				}
			})
	},
	{
		label: 'non-boolean leveledUp',
		response: () =>
			Response.json({
				online: true,
				rewards: {
					xpEarned: 10,
					coinsEarned: 5,
					previousLevel: 1,
					newLevel: 1,
					leveledUp: 'yes',
					wallet: { xp: 10, level: 1, coins: 5, lifetimeCoins: 5 }
				}
			})
	}
])(
	'ignores $label cleanly without throwing while preserving synced return',
	async ({ response }) => {
		const { storage, entries } = createStorage();
		vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response());
		const onRewards = vi.fn();

		queueGameScore('pilot-bad', 'nebula-dash', { ...score, submissionId: 'run-bad' }, storage);
		await expect(flushGameScores('pilot-bad', storage, () => true, onRewards)).resolves.toEqual({
			synced: true,
			retryAt: null
		});
		expect(onRewards).not.toHaveBeenCalled();
		expect(entries.size).toBe(0);
	}
);

it('filters non-string milestones and suppresses onRewards when session expires mid-flight', async () => {
	const { storage } = createStorage();
	const onRewards = vi.fn();
	vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
		Response.json({
			online: true,
			rewards: {
				xpEarned: 50,
				coinsEarned: 80,
				previousLevel: 1,
				newLevel: 1,
				leveledUp: false,
				wallet: { xp: 50, level: 1, coins: 80, lifetimeCoins: 80 },
				unlockedMilestones: ['Valid', 123, null]
			}
		})
	);
	queueGameScore('pilot-filter', 'nebula-dash', { ...score, submissionId: 'run-f' }, storage);
	await expect(flushGameScores('pilot-filter', storage, () => true, onRewards)).resolves.toEqual({
		synced: true,
		retryAt: null
	});
	expect(onRewards).toHaveBeenCalledWith('nebula-dash', {
		xpEarned: 50,
		coinsEarned: 80,
		previousLevel: 1,
		newLevel: 1,
		leveledUp: false,
		wallet: { xp: 50, level: 1, coins: 80, lifetimeCoins: 80 },
		unlockedMilestones: ['Valid']
	});

	let active = true;
	const deferred = Promise.withResolvers<Response>();
	const started = Promise.withResolvers<void>();
	vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
		started.resolve();
		return deferred.promise;
	});
	onRewards.mockClear();
	queueGameScore('pilot-stale', 'nebula-dash', { ...score, submissionId: 'run-s' }, storage);
	const pending = flushGameScores('pilot-stale', storage, () => active, onRewards);
	await started.promise;
	active = false;
	deferred.resolve(
		Response.json({
			online: true,
			rewards: {
				xpEarned: 90,
				coinsEarned: 90,
				previousLevel: 1,
				newLevel: 1,
				leveledUp: false,
				wallet: { xp: 90, level: 1, coins: 90, lifetimeCoins: 90 },
				unlockedMilestones: []
			}
		})
	);
	await expect(pending).resolves.toEqual({ synced: false, retryAt: null });
	expect(onRewards).not.toHaveBeenCalled();
});
