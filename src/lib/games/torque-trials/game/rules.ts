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
	// Max sustained speed with Turbo + Rank 5 (~1,320 px/s = 55 m/s) plus generous headroom
	return Math.min(TORQUE_MAX_ENDLESS_METERS, Math.ceil((durationMs / 1000) * 95 + 60));
}

export function computeMaxPlausibleRunCoins(
	durationMs: number,
	meters: number,
	flips: number
): number {
	const sec = Math.max(0, durationMs / 1000);
	const safeMeters = Math.max(0, Math.min(TORQUE_MAX_ENDLESS_METERS, meters));
	const safeFlips = Math.max(0, Math.min(200, flips));
	// Pickups + milestones + flips + stage finish bonus with anti-farm ceiling
	return Math.min(25_000, Math.ceil(safeMeters * 4.5 + safeFlips * 900 + sec * 35 + 800));
}

export function formatTorqueTime(sec: number): string {
	return `${Math.max(0, sec).toFixed(2)}s`;
}
