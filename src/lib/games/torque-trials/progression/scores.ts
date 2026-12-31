import type { GameScoreSubmission } from '#lib/platform/progression/types.js';
import type { TorqueHudSnapshot } from '#lib/games/torque-trials/game/types.js';

export function buildTorqueScoreSubmission(
	snap: TorqueHudSnapshot,
	runToken: string | null
): GameScoreSubmission {
	if (snap.mode === 'endless') {
		return {
			boardKey: 'endless',
			direction: 'desc',
			value: Math.max(0, Math.floor(snap.meters)),
			formattedValue: `${Math.max(0, Math.floor(snap.meters))}m`,
			runToken: runToken ?? undefined,
			meta: {
				stage: 1,
				flips: snap.flipsLanded,
				coins: Math.max(0, Math.floor(snap.coins)),
				durationMs: Math.round(snap.elapsedSec * 1000),
				vehicle: snap.selectedVehicleId
			}
		};
	}
	return {
		boardKey: 'campaign',
		direction: 'desc',
		value: snap.starsEarned * 10_000 + Math.max(0, Math.round(5_000 - snap.elapsedSec * 30)),
		formattedValue: `${snap.starsEarned}★ · ${snap.elapsedSec.toFixed(2)}s`,
		runToken: runToken ?? undefined,
		meta: {
			stage: snap.stageIndex + 1,
			stars: snap.starsEarned,
			flips: snap.flipsLanded,
			coins: Math.max(0, Math.floor(snap.coins)),
			durationMs: Math.round(snap.elapsedSec * 1000),
			vehicle: snap.selectedVehicleId
		}
	};
}
