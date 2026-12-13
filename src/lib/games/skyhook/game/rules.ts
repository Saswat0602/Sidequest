import {
	getSkyhookCourse,
	type SkyhookAnchorNode,
	type SkyhookCourseDefinition,
	type SkyhookCourseId,
	type SkyhookMedal,
	type SkyhookParTimes
} from '#lib/games/skyhook/game/courses.js';

export type SkyhookPhase = 'menu' | 'playing' | 'paused' | 'cleared' | 'crashed';

export const SKYHOOK_MAX_SPEED_MPS = 28;
export const SKYHOOK_SWING_PUMP_ACCEL = 11.5;

export interface AnchorSelectionResult {
	readonly anchor: SkyhookAnchorNode;
	readonly distance: number;
}

export function evaluateSkyhookMedal(timeSeconds: number, parTimes: SkyhookParTimes): SkyhookMedal {
	if (!Number.isFinite(timeSeconds) || timeSeconds <= 0) return 'none';
	if (timeSeconds <= parTimes.gold) return 'gold';
	if (timeSeconds <= parTimes.silver) return 'silver';
	if (timeSeconds <= parTimes.bronze) return 'bronze';
	return 'none';
}

export function formatSkyhookTime(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '--.--s';
	return `${seconds.toFixed(2)}s`;
}

export function computeSkyhookArcPoints(medal: SkyhookMedal, hookChains: number): number {
	const base = medal === 'gold' ? 300 : medal === 'silver' ? 200 : medal === 'bronze' ? 120 : 60;
	return base + Math.min(20, Math.max(0, hookChains)) * 5;
}

export function selectBestAnchorCandidate(
	course: SkyhookCourseDefinition,
	px: number,
	py: number,
	vx: number
): AnchorSelectionResult | null {
	let best: AnchorSelectionResult | null = null;
	let bestScore = Number.POSITIVE_INFINITY;
	const maxRangeSq = course.hookRange * course.hookRange;

	for (const anchor of course.anchors) {
		const dx = anchor.x - px;
		const dy = anchor.y - py;
		const distSq = dx * dx + dy * dy;
		if (distSq > maxRangeSq) continue;
		if (dx < -4.5 && vx > 2) continue;

		const dist = Math.sqrt(distSq);
		const forwardBias = dx >= 0 ? -2.2 : 3.2;
		const score = dist + forwardBias;
		if (score < bestScore) {
			bestScore = score;
			best = { anchor, distance: dist };
		}
	}
	return best;
}

export function computeMinimumCourseDurationMs(courseId: SkyhookCourseId): number {
	const course = getSkyhookCourse(courseId);
	const spanMeters = Math.max(20, course.finishX - course.start.x - course.finishRadius);
	const theoreticalFastestMs = (spanMeters / SKYHOOK_MAX_SPEED_MPS) * 1000;
	return Math.max(2_200, Math.floor(theoreticalFastestMs * 0.85));
}

export function isPlausibleCourseClearTime(
	courseId: SkyhookCourseId,
	timeSeconds: number
): boolean {
	if (!Number.isFinite(timeSeconds) || timeSeconds <= 0 || timeSeconds > 600) return false;
	return Math.round(timeSeconds * 1000) >= computeMinimumCourseDurationMs(courseId);
}
