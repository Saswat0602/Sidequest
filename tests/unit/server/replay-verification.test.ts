import { stages } from '#lib/games/neon-dash/game/stages.js';
import { getGameBySlug } from '#lib/platform/game-catalog.js';
import { it, expect } from 'vitest';
import { clearInputs } from '../../fixtures/neon-dash-replays.js';
import { issueRunToken } from '#lib/server/games/anti-cheat.js';
import { runReplayJob } from '#lib/server/games/replay-verification.js';
import { prepareGameScore } from '#lib/server/services/game-sync-service.js';
import { dashScore } from '#lib/games/neon-dash/progression/save.js';

const user = {
	id: 'worker-test',
	handle: 'Runner',
	authProvider: 'local',
	hasEmail: false
} as const;
const options = {
	secret: 'unit-test-replay-verification-secret',
	requireRunToken: true,
	nowMs: 90000
};
function prepare(events: readonly number[], version = 1, value = 100) {
	const token = issueRunToken(
		user.id,
		'neon-dash',
		options.secret,
		1000,
		undefined,
		'neon-pulse',
		version
	);
	return prepareGameScore(
		user,
		'neon-dash',
		dashScore('neon-pulse', value, token, events),
		options
	);
}

const events = clearInputs[0].flatMap((tick) => [tick * 2 + 1, tick * 2]);
it('derives a ranked clear from a signed stage session and real fixed-step inputs', async () => {
	expect(await prepare(events)).toMatchObject({
		ok: true,
		validated: { value: 100, meta: { verifiedVersion: 1 } }
	});
	expect(await prepare(events, 1, 99)).toMatchObject({ ok: false, status: 400 });
	expect(await prepare(events, 2)).toMatchObject({ ok: false, status: 400 });
});
it('rejects excess events, out-of-range ticks and trailing events', async () => {
	for (const input of [Array<number>(2001).fill(0), [99999999], [...events, 2500], [10, 2]]) {
		expect(await prepare(input)).toMatchObject({ ok: false, status: 400 });
	}
});
it('terminates a worker over budget and releases capacity', async () => {
	const job = { stage: 'neon-pulse', seed: 'attempt', version: 1, events } as const;
	await expect(runReplayJob(job, 0)).rejects.toThrow('timeout');
	await expect(runReplayJob(job)).resolves.toBe(100);
});

it('derives every catalog stage clear in the replay worker', async () => {
	expect(getGameBySlug('neon-dash')?.leaderboard?.primaryOptions).toEqual(
		stages.map((s) => ({ id: s.id, label: s.name }))
	);
	for (const [i, stage] of stages.entries()) {
		const events = clearInputs[i].flatMap((tick) => [tick * 2 + 1, tick * 2]);
		await expect(
			runReplayJob({ stage: stage.id, version: 1, seed: 'attempt', events })
		).resolves.toBe(100);
	}
});
