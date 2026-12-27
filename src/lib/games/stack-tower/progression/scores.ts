import type { GameScoreSubmission } from '#lib/platform/progression/types.js';
import type { StackTowerMode } from '#lib/games/stack-tower/game/types.js';

export function buildStackTowerScoreSubmission(
	mode: StackTowerMode,
	height: number,
	score: number,
	maxCombo: number,
	perfectCount: number,
	runToken: string
): GameScoreSubmission {
	const medal = height >= 50 ? 'gold' : height >= 25 ? 'silver' : height >= 10 ? 'bronze' : 'none';
	return {
		boardKey: mode,
		value: Math.max(0, Math.floor(score)),
		formattedValue: `${Math.floor(height)}F · ${Math.floor(score)}`,
		direction: 'desc',
		runToken,
		meta: {
			mode,
			height: Math.floor(height),
			maxCombo: Math.floor(maxCombo),
			perfectCount: Math.floor(perfectCount),
			medal
		}
	};
}
