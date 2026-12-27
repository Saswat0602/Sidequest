import {
	FATAL_CORE_RADIUS,
	SPEED_TIERS,
	WAVE_SLOPE,
	WORLD_CEILING_Y,
	WORLD_FLOOR_Y
} from '#lib/games/space-waves/game/constants.js';
import type {
	DifficultyTier,
	EndlessChunkDef,
	LevelDef,
	WaveMode
} from '#lib/games/space-waves/game/types.js';

export const DIFFICULTY_MIN_GAP: Readonly<Record<DifficultyTier, number>> = {
	green: 2.5,
	yellow: 1.9,
	orange: 1.4,
	red: 0.95,
	purple: 0.9
};

export interface LevelLintIssue {
	readonly severity: 'error' | 'warning';
	readonly message: string;
}

export interface LevelLintReport {
	readonly levelId: string;
	readonly ok: boolean;
	readonly blocksPerBeat: number;
	readonly estimatedDurationSec: number;
	readonly minVerticalGap: number;
	readonly turnWindowMs: number;
	readonly flatTunnelMinCps: number;
	readonly issues: readonly LevelLintIssue[];
}

export function computeTurnWindowMs(gapBlocks: number, speedBlocksPerSec: number): number {
	const d = FATAL_CORE_RADIUS * 2;
	return Math.max(0, ((gapBlocks - d * Math.SQRT2) / (2 * speedBlocksPerSec)) * 1000);
}

export function computeFlatTunnelMinCps(gapBlocks: number, speedBlocksPerSec: number): number {
	const d = FATAL_CORE_RADIUS * 2;
	const denom = Math.max(0.05, gapBlocks - d);
	return speedBlocksPerSec / denom;
}

export function computeBlocksPerBeat(speedBlocksPerSec: number, bpm: number): number {
	if (bpm <= 0) return 0;
	return speedBlocksPerSec / (bpm / 60);
}

export function isChunkPairReachable(
	prev: EndlessChunkDef,
	next: EndlessChunkDef,
	gapBlocks: number,
	waveMode: WaveMode = 'normal'
): boolean {
	const k = WAVE_SLOPE[waveMode];
	return Math.abs(next.yEntry - prev.yExit) <= 0.75 * k * gapBlocks;
}

export function lintLevel(level: LevelDef): LevelLintReport {
	const issues: LevelLintIssue[] = [];
	const vx = SPEED_TIERS[level.speedTier];
	const blocksPerBeat = computeBlocksPerBeat(vx, level.bpm);
	const estimatedDurationSec = level.lengthBlocks / vx;

	if (level.lengthBlocks < 40) {
		issues.push({ severity: 'error', message: 'lengthBlocks must be >= 40.' });
	}
	if (level.spawnY <= WORLD_FLOOR_Y || level.spawnY >= WORLD_CEILING_Y) {
		issues.push({ severity: 'error', message: 'spawnY must stay inside floor/ceiling bounds.' });
	}
	if (!level.obstacles.some((o) => o.type === 'finishLine')) {
		issues.push({ severity: 'warning', message: 'No explicit finishLine obstacle placed.' });
	}

	// Estimate narrowest vertical gap between overlapping block/slope columns
	let minGap = WORLD_CEILING_Y - WORLD_FLOOR_Y;
	const solids = level.obstacles.filter((o) => o.type === 'block' || o.type === 'slope45');
	for (let i = 0; i < solids.length; i += 1) {
		const a = solids[i];
		const aMinX = a.x;
		const aMaxX = a.x + (a.w ?? 1);
		const aMinY = a.y;
		const aMaxY = a.y + (a.h ?? 1);

		for (let j = i + 1; j < solids.length; j += 1) {
			const b = solids[j];
			const bMinX = b.x;
			const bMaxX = b.x + (b.w ?? 1);
			if (bMaxX <= aMinX + 0.05 || bMinX >= aMaxX - 0.05) continue;
			const bMinY = b.y;
			const bMaxY = b.y + (b.h ?? 1);
			const gap = Math.max(bMinY - aMaxY, aMinY - bMaxY);
			if (gap > 0 && gap < minGap) {
				minGap = gap;
			}
		}
	}

	const requiredGap = DIFFICULTY_MIN_GAP[level.difficulty];
	if (minGap < requiredGap) {
		issues.push({
			severity: 'error',
			message: `Min vertical gap ${minGap.toFixed(2)} is tighter than ${level.difficulty} floor (${requiredGap}).`
		});
	}

	return {
		levelId: level.id,
		ok: !issues.some((i) => i.severity === 'error'),
		blocksPerBeat,
		estimatedDurationSec,
		minVerticalGap: minGap,
		turnWindowMs: computeTurnWindowMs(minGap, vx),
		flatTunnelMinCps: computeFlatTunnelMinCps(minGap, vx),
		issues
	};
}
