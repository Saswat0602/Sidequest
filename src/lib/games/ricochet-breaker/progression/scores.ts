import type { GameScoreSubmission } from '#lib/platform/progression/types.js';

export function buildRicochetScoreSubmission(
	turn: number,
	score: number,
	maxBalls: number,
	bricksBroken: number,
	runToken: string
): GameScoreSubmission {
	const medal = turn >= 40 ? 'gold' : turn >= 20 ? 'silver' : turn >= 10 ? 'bronze' : 'none';
	return {
		boardKey: 'endless',
		value: Math.max(0, Math.floor(score)),
		formattedValue: `T${Math.floor(turn)} · ${Math.floor(score)}`,
		direction: 'desc',
		runToken,
		meta: {
			turn: Math.floor(turn),
			maxBalls: Math.floor(maxBalls),
			bricksBroken: Math.floor(bricksBroken),
			medal
		}
	};
}
