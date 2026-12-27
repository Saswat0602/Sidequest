import type {
	GameRunMode,
	MidnightApexSim,
	RankGrade
} from '#lib/games/midnight-apex/game/types.js';
import type { GameScoreSubmission } from '#lib/platform/progression/types.js';

export function buildMidnightApexScoreSubmission(
	sim: MidnightApexSim,
	mode: GameRunMode
): GameScoreSubmission {
	const score = Math.max(0, Math.floor(sim.score));
	const stage = sim.stageIndex + 1;
	const durationMs = Math.max(1_000, Math.round(sim.elapsedSec * 1000));
	const distanceKm = Number(sim.distanceKm.toFixed(2));
	const rank: RankGrade = sim.lastRank;
	return {
		boardKey: mode,
		direction: 'desc',
		value: score,
		formattedValue: `${score.toLocaleString('en-US')} pts`,
		meta: {
			stage,
			distanceKm,
			topSpeed: Math.round(sim.topSpeedKmh),
			takedowns: sim.takedowns,
			nearMisses: sim.nearMissCount,
			carId: sim.carId,
			rank,
			durationMs
		}
	};
}
