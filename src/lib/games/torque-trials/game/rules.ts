import {
	TORQUE_MAX_ENDLESS_METERS,
	TORQUE_MIN_RUN_MS
} from '#lib/games/torque-trials/game/constants.js';
import type { TorqueMode } from '#lib/games/torque-trials/game/types.js';

export function computeTorqueStars(
	elapsedSec: number,
	parTimeSec: number,
	goldTimeSec: number,
	usedCheckpoint: boolean,
	flipsLanded: number
): 1 | 2 | 3 {
	if (elapsedSec <= goldTimeSec || (!usedCheckpoint && flipsLanded >= 1)) return 3;
	if (elapsedSec <= parTimeSec) return 2;
	return 1;
}

export function computeMinTorqueRunMs(stageIndex: number, mode: TorqueMode): number {
	const safe = Math.max(0, Math.min(20, Math.floor(stageIndex)));
	if (mode === 'endless') return TORQUE_MIN_RUN_MS;
	return TORQUE_MIN_RUN_MS + safe * 450;
}

export function computeMaxPlausibleMeters(durationMs: number): number {
	// Max sustained horizontal speed ~ 1600 px/s ~= 64 m/s (with generous boost headroom)
	return Math.min(TORQUE_MAX_ENDLESS_METERS, Math.ceil((durationMs / 1000) * 75 + 40));
}

export function formatTorqueTime(sec: number): string {
	return `${Math.max(0, sec).toFixed(2)}s`;
}
