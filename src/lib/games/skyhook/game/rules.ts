import {
	getSkyhookCourse,
	type SkyhookAnchorNode,
	type SkyhookCourseDefinition,
	type SkyhookCourseId,
	type SkyhookHazardBeam,
	type SkyhookMedal,
	type SkyhookParTimes
} from '#lib/games/skyhook/game/courses.js';
import type { SkyhookGhostSample } from '#lib/games/skyhook/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const SKYHOOK_GHOST_SAMPLE_INTERVAL_SEC = 1 / 15;
export const MAX_SKYHOOK_GHOST_SAMPLES = 900;

export type SkyhookPhase = 'menu' | 'playing' | 'paused' | 'cleared' | 'crashed';

export const SKYHOOK_MAX_SPEED_MPS = 28;
export const SKYHOOK_SWING_PUMP_ACCEL = 11.5;

export interface AnchorSelectionResult {
	readonly anchor: SkyhookAnchorNode;
	readonly distance: number;
	readonly index: number;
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

export function formatSkyhookSplitDelta(deltaSeconds: number): string {
	const sign = deltaSeconds <= 0 ? '-' : '+';
	return `${sign}${Math.abs(deltaSeconds).toFixed(2)}s`;
}

export function computeSkyhookArcPoints(medal: SkyhookMedal, hookChains: number): number {
	const base = medal === 'gold' ? 300 : medal === 'silver' ? 200 : medal === 'bronze' ? 120 : 60;
	return base + Math.min(20, Math.max(0, hookChains)) * 5;
}

export function evalHazardCenter(
	hazard: SkyhookHazardBeam,
	elapsedSeconds: number,
	out: { x: number; y: number }
): void {
	const freq = hazard.freqHz ?? 0;
	const osc =
		freq > 0 ? Math.sin(2 * Math.PI * freq * elapsedSeconds + (hazard.phaseOffset ?? 0)) : 0;
	out.x = hazard.x + (hazard.ampX ?? 0) * osc;
	out.y = hazard.y + (hazard.ampY ?? 0) * osc;
}

export type HazardPulseState = 'active' | 'warning' | 'off';

export function getHazardPulseState(
	hazard: SkyhookHazardBeam,
	elapsedSeconds: number
): HazardPulseState {
	const cycleSec = hazard.cycleSec ?? 0;
	if (cycleSec <= 0) return 'active';
	const phase = elapsedSeconds + (hazard.cyclePhase ?? 0);
	const u = (((phase % cycleSec) + cycleSec) % cycleSec) / cycleSec;
	const activeRatio = Math.max(0.15, Math.min(0.95, hazard.activeRatio ?? 0.5));
	if (u < activeRatio) return 'active';
	const warnWindow = Math.min(0.2, (1 - activeRatio) * 0.45);
	return u >= 1 - warnWindow ? 'warning' : 'off';
}

export function evalAnchorPosition(
	anchor: SkyhookAnchorNode,
	elapsedSeconds: number,
	out: { x: number; y: number }
): void {
	const freq = anchor.freqHz ?? 0;
	const osc =
		freq > 0 ? Math.sin(2 * Math.PI * freq * elapsedSeconds + (anchor.phaseOffset ?? 0)) : 0;
	out.x = anchor.x + (anchor.ampX ?? 0) * osc;
	out.y = anchor.y + (anchor.ampY ?? 0) * osc;
}

export function getCourseSplitX(course: SkyhookCourseDefinition, splitIndex: 0 | 1): number {
	return course.start.x + ((course.finishX - course.start.x) * (splitIndex + 1)) / 3;
}

export function selectBestAnchorCandidate(
	course: SkyhookCourseDefinition,
	px: number,
	py: number,
	vx: number,
	anchorBrokenMask?: Uint8Array,
	elapsedSeconds = 0
): AnchorSelectionResult | null {
	let best: AnchorSelectionResult | null = null;
	let bestScore = Number.POSITIVE_INFINITY;
	const maxRangeSq = course.hookRange * course.hookRange;

	for (let i = 0; i < course.anchors.length; i += 1) {
		if (anchorBrokenMask && anchorBrokenMask[i] === 1) continue;
		const anchor = course.anchors[i];
		const freq = anchor.freqHz ?? 0;
		const osc =
			freq > 0 ? Math.sin(2 * Math.PI * freq * elapsedSeconds + (anchor.phaseOffset ?? 0)) : 0;
		const ax = anchor.x + (anchor.ampX ?? 0) * osc;
		const ay = anchor.y + (anchor.ampY ?? 0) * osc;
		const dx = ax - px;
		const dy = ay - py;
		const distSq = dx * dx + dy * dy;
		if (distSq > maxRangeSq) continue;
		if (dx < -4.5 && vx > 2) continue;

		const dist = Math.sqrt(distSq);
		const forwardBias = dx >= 0 ? -2.2 : 3.2;
		const score = dist + forwardBias;
		if (score < bestScore) {
			bestScore = score;
			best = { anchor, distance: dist, index: i };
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

export function isValidSkyhookGhost(
	samples: unknown,
	lapTimeSeconds = 600
): samples is readonly SkyhookGhostSample[] {
	if (
		typeof lapTimeSeconds !== 'number' ||
		!Number.isFinite(lapTimeSeconds) ||
		lapTimeSeconds <= 0 ||
		lapTimeSeconds > 600
	) {
		return false;
	}
	if (!Array.isArray(samples) || samples.length < 2 || samples.length > MAX_SKYHOOK_GHOST_SAMPLES) {
		return false;
	}
	let prevT = -1;
	for (let i = 0; i < samples.length; i += 1) {
		const raw: unknown = samples[i];
		if (!isPlainRecord(raw)) return false;
		const { t, x, y } = raw;
		if (
			typeof t !== 'number' ||
			!Number.isFinite(t) ||
			t < 0 ||
			t < prevT ||
			t > lapTimeSeconds + 1e-4 ||
			typeof x !== 'number' ||
			!Number.isFinite(x) ||
			typeof y !== 'number' ||
			!Number.isFinite(y)
		) {
			return false;
		}
		prevT = t;
	}
	return true;
}

function interpolateSplitTime(
	samples: readonly SkyhookGhostSample[],
	targetX: number
): number | null {
	if (samples.length < 2) return null;
	if (samples[0].x >= targetX) return samples[0].t;
	for (let i = 1; i < samples.length; i += 1) {
		const prev = samples[i - 1];
		const curr = samples[i];
		if (curr.x >= targetX) {
			const dx = curr.x - prev.x;
			const frac = dx > 1e-6 ? Math.max(0, Math.min(1, (targetX - prev.x) / dx)) : 1;
			return prev.t + (curr.t - prev.t) * frac;
		}
	}
	return null;
}

export function computePbSplitTimes(
	course: SkyhookCourseDefinition,
	samples: readonly SkyhookGhostSample[]
): [number | null, number | null] {
	return [
		interpolateSplitTime(samples, getCourseSplitX(course, 0)),
		interpolateSplitTime(samples, getCourseSplitX(course, 1))
	];
}
