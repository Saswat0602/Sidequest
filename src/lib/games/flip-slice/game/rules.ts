import {
	FLIP_SLICE_MAX_SCORE,
	FLIP_SLICE_MIN_RUN_MS
} from '#lib/games/flip-slice/game/constants.js';
import type {
	FlipSliceMedal,
	FlipSliceMode,
	FlipSliceRank
} from '#lib/games/flip-slice/game/types.js';

export function evaluateFlipSliceRank(
	slicesCount: number,
	totalTargets: number,
	maxCombo: number,
	finishMultiplier: number
): FlipSliceRank {
	const ratio = totalTargets > 0 ? Math.min(1, slicesCount / totalTargets) : 0;
	const comboPts = Math.min(25, maxCombo * 3.5);
	const towerPts = finishMultiplier >= 10 ? 25 : finishMultiplier >= 5 ? 18 : 8;
	const score = ratio * 50 + comboPts + towerPts;
	if (score >= 82) return 'S';
	if (score >= 62) return 'A';
	if (score >= 42) return 'B';
	return 'C';
}

export function evaluateFlipSliceMedal(score: number, mode: FlipSliceMode): FlipSliceMedal {
	const gold = mode === 'endless' ? 28_000 : 18_000;
	const silver = mode === 'endless' ? 14_000 : 9_000;
	const bronze = mode === 'endless' ? 5_000 : 3_000;
	if (score >= gold) return 'gold';
	if (score >= silver) return 'silver';
	if (score >= bronze) return 'bronze';
	return 'none';
}

export function computeMinFlipSliceRunMs(stageIndex: number, mode: FlipSliceMode): number {
	const safeStage = Math.max(0, Math.min(100, Math.floor(stageIndex)));
	if (mode === 'endless') return FLIP_SLICE_MIN_RUN_MS;
	return FLIP_SLICE_MIN_RUN_MS + Math.min(safeStage, 11) * 500;
}

export function computeFlipSliceMaxPlausibleScore(
	slicesCount: number,
	gateMultiplier: number,
	finishMultiplier: number,
	durationMs: number
): number {
	const safeSlices = Math.max(0, Math.min(400, Math.floor(slicesCount)));
	const safeGate = Math.max(1, Math.min(100, gateMultiplier));
	const safeTower = Math.max(1, Math.min(10, finishMultiplier));
	// Worst-case: every target is an Armored Core (450) in Fever (2x) with high combo + time margin
	const maxPerSlice = 900 * Math.min(18, 1 + safeSlices * 0.45);
	const raw =
		(safeSlices * maxPerSlice + (durationMs / 1000) * 600 + 2_000) *
		Math.min(20, safeGate) *
		safeTower;
	return Math.min(FLIP_SLICE_MAX_SCORE, Math.ceil(raw));
}

export function formatFlipSliceScore(score: number): string {
	return Math.max(0, Math.floor(score)).toLocaleString('en-US');
}
