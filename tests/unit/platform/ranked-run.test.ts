import { expect, it, vi } from 'vitest';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import type { GameScoreSubmission } from '#lib/platform/progression/types.js';

function setup() {
	const first = Promise.withResolvers<string | null>();
	const second = Promise.withResolvers<string | null>();
	const client = {
		user: { id: 'player' },
		requestRunToken: vi
			.fn<() => Promise<string | null>>()
			.mockReturnValueOnce(first.promise)
			.mockReturnValueOnce(second.promise),
		submitGameScore: vi
			.fn<(slug: string, score: GameScoreSubmission) => Promise<void>>()
			.mockResolvedValue(undefined)
	};
	const run = createRankedRun('shooter', 'player', client);
	return { first, second, client, run };
}

const score: GameScoreSubmission = {
	boardKey: 'foundry',
	direction: 'desc',
	value: 12,
	formattedValue: '12'
};

it.each(['foundry', 'yard'])(
	'ignores a delayed token from an abandoned attempt on %s',
	async (board) => {
		const { first, second, client, run } = setup();
		run.start(board);
		run.start(score.boardKey);
		second.resolve('new');
		first.resolve('old');
		await run.finish({ ...score, boardKey: 'wrong' });
		await run.finish(score);
		await run.finish(score);
		expect(client.submitGameScore).toHaveBeenCalledExactlyOnceWith('shooter', {
			...score,
			runToken: 'new'
		});
	}
);

it('pairs completed results with their own pending tokens across a restart', async () => {
	const { first, second, client, run } = setup();
	run.start('foundry');
	const earlier = run.finish(score);
	run.start('foundry');
	const later = run.finish({ ...score, value: 20, formattedValue: '20' });
	second.resolve('new');
	await later;
	first.resolve('old');
	await earlier;
	expect(
		client.submitGameScore.mock.calls.map(([, result]) => [result.value, result.runToken])
	).toEqual([
		[20, 'new'],
		[12, 'old']
	]);
});

it.each(['exit', 'account change', 'offline', 'failure'])(
	'keeps results local after %s',
	async (reason) => {
		const { first, client, run } = setup();
		run.start('foundry');
		const pending = run.finish(score);
		if (reason === 'exit') run.dispose();
		if (reason === 'account change') client.user.id = 'other';
		if (reason === 'failure') first.reject(new Error('unavailable'));
		else first.resolve(reason === 'offline' ? null : 'token');
		await pending;
		expect(client.submitGameScore).not.toHaveBeenCalled();
	}
);
