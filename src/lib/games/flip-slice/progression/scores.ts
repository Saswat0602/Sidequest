import type { GameScoreSubmission } from '#lib/platform/progression/types.js';
import type { FlipSliceHudSnapshot } from '#lib/games/flip-slice/game/types.js';

export function buildFlipSliceScoreSubmission(
	snap: FlipSliceHudSnapshot,
	runToken: string | null
): GameScoreSubmission {
	return {
		boardKey: snap.mode === 'endless' ? 'endless' : 'campaign',
		direction: 'desc',
		value: Math.max(0, Math.floor(snap.score)),
		formattedValue: `${Math.max(0, Math.floor(snap.score)).toLocaleString('en-US')} pts`,
		runToken: runToken ?? undefined,
		meta: {
			stage: snap.stageIndex + 1,
			slices: snap.slicesCount,
			maxCombo: snap.maxCombo,
			gateMultiplier: snap.gateMultiplier,
			finishMultiplier: snap.finishMultiplier,
			durationMs: Math.round(snap.durationMs),
			blade: snap.equippedBlade,
			rank: snap.rank
		}
	};
}
