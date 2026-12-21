import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

export interface GhostSample {
	time: number;
	s: number;
	x: number;
	y: number;
	z: number;
	yaw: number;
	steerAngle: number;
	wheelRotation: number;
}

function wrapAngleDiff(target: number, current: number): number {
	const diff = target - current;
	return Math.atan2(Math.sin(diff), Math.cos(diff));
}

const GHOST_SAMPLE_INTERVAL = 1 / 15;
const SAMPLE_WIDTH = 8;
export const MAX_GHOST_SECONDS = 600;
export const MAX_GHOST_SAMPLES = Math.ceil(MAX_GHOST_SECONDS / GHOST_SAMPLE_INTERVAL) + 2;

const POSE_KEYS = ['s', 'x', 'y', 'z', 'yaw', 'steerAngle', 'wheelRotation'] as const;

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

export function isValidGhostReplay(
	samples: unknown,
	lapTimeSeconds = MAX_GHOST_SECONDS
): samples is readonly GhostSample[] {
	if (
		!isFiniteNumber(lapTimeSeconds) ||
		lapTimeSeconds <= 0 ||
		lapTimeSeconds > MAX_GHOST_SECONDS ||
		!Array.isArray(samples) ||
		samples.length < 2 ||
		samples.length > MAX_GHOST_SAMPLES
	)
		return false;

	let previous = -1;
	for (const raw of samples as readonly unknown[]) {
		if (!raw || typeof raw !== 'object') return false;
		const sample = raw as Partial<GhostSample>;
		if (
			!isFiniteNumber(sample.time) ||
			sample.time < 0 ||
			sample.time <= previous ||
			sample.time > lapTimeSeconds
		)
			return false;
		if (!POSE_KEYS.every((key) => isFiniteNumber(sample[key]))) return false;
		previous = sample.time;
	}
	return true;
}

function writeSample(
	buffer: Float64Array,
	index: number,
	time: number,
	s: number,
	pose: Omit<GhostSample, 'time' | 's'>
): void {
	const offset = index * SAMPLE_WIDTH;
	buffer[offset] = time;
	buffer[offset + 1] = s;
	buffer[offset + 2] = pose.x;
	buffer[offset + 3] = pose.y;
	buffer[offset + 4] = pose.z;
	buffer[offset + 5] = pose.yaw;
	buffer[offset + 6] = pose.steerAngle;
	buffer[offset + 7] = pose.wheelRotation;
}

function samplePose(buffer: Float64Array, count: number, time: number, out: VehicleState): void {
	let low = 0;
	let high = count - 1;
	if (time <= buffer[0]) high = low;
	else if (time >= buffer[high * SAMPLE_WIDTH]) low = high;
	while (low + 1 < high) {
		const mid = (low + high) >> 1;
		if (buffer[mid * SAMPLE_WIDTH] <= time) low = mid;
		else high = mid;
	}
	const a = low * SAMPLE_WIDTH;
	const b = high * SAMPLE_WIDTH;
	const span = buffer[b] - buffer[a];
	const t = span > 1e-6 ? (time - buffer[a]) / span : 0;
	out.x = buffer[a + 2] + (buffer[b + 2] - buffer[a + 2]) * t;
	out.y = buffer[a + 3] + (buffer[b + 3] - buffer[a + 3]) * t;
	out.z = buffer[a + 4] + (buffer[b + 4] - buffer[a + 4]) * t;
	out.yaw = buffer[a + 5] + wrapAngleDiff(buffer[b + 5], buffer[a + 5]) * t;
	out.steerAngle = buffer[a + 6] + (buffer[b + 6] - buffer[a + 6]) * t;
	out.wheelRotation = buffer[a + 7] + (buffer[b + 7] - buffer[a + 7]) * t;
}

/** Keeps the active lap and personal-best pose history in fixed-size packed buffers. */
export class LapGhostRecorder {
	private current: Float64Array;
	private best: Float64Array;
	private currentCount = 0;
	private bestCount = 0;
	private sampleTimer = 0;
	private truncated = false;

	constructor(enabled = true) {
		const size = enabled ? MAX_GHOST_SAMPLES * SAMPLE_WIDTH : 0;
		this.current = new Float64Array(size);
		this.best = new Float64Array(size);
	}

	record(elapsedLapTime: number, state: VehicleState, dt: number): void {
		if (this.truncated || this.current.length === 0) return;
		if (elapsedLapTime > MAX_GHOST_SECONDS || this.currentCount >= MAX_GHOST_SAMPLES) {
			this.truncated = true;
			return;
		}
		this.sampleTimer += dt;
		if (this.currentCount > 0 && this.sampleTimer < GHOST_SAMPLE_INTERVAL) return;
		writeSample(this.current, this.currentCount, elapsedLapTime, state.trackS, state);
		this.currentCount += 1;
		this.sampleTimer = 0;
	}

	truncateAfterTime(elapsedLapTime: number): void {
		while (
			this.currentCount > 0 &&
			this.current[(this.currentCount - 1) * SAMPLE_WIDTH] > elapsedLapTime
		) {
			this.currentCount -= 1;
		}
		this.truncated = elapsedLapTime > MAX_GHOST_SECONDS || this.currentCount >= MAX_GHOST_SAMPLES;
		this.sampleTimer = GHOST_SAMPLE_INTERVAL;
	}

	completeBestLap(lapTimeSeconds: number, state: VehicleState): boolean {
		const complete =
			!this.truncated &&
			lapTimeSeconds <= MAX_GHOST_SECONDS &&
			this.currentCount > 0 &&
			this.currentCount < MAX_GHOST_SAMPLES &&
			lapTimeSeconds > this.current[(this.currentCount - 1) * SAMPLE_WIDTH];
		if (complete) {
			writeSample(this.current, this.currentCount, lapTimeSeconds, state.trackS, state);
			const previousBest = this.best;
			this.best = this.current;
			this.bestCount = this.currentCount + 1;
			this.current = previousBest;
		}
		this.resetCurrentLap();
		return complete;
	}

	resetCurrentLap(): void {
		this.currentCount = 0;
		this.sampleTimer = 0;
		this.truncated = false;
	}

	resetAll(): void {
		this.resetCurrentLap();
		this.bestCount = 0;
	}

	hasBestGhost(): boolean {
		return this.bestCount > 1;
	}

	exportBestSamples(): GhostSample[] {
		const samples: GhostSample[] = [];
		for (let i = 0; i < this.bestCount * SAMPLE_WIDTH; i += SAMPLE_WIDTH) {
			samples.push({
				time: this.best[i],
				s: this.best[i + 1],
				x: this.best[i + 2],
				y: this.best[i + 3],
				z: this.best[i + 4],
				yaw: this.best[i + 5],
				steerAngle: this.best[i + 6],
				wheelRotation: this.best[i + 7]
			});
		}
		return samples;
	}

	loadBestSamples(samples: readonly GhostSample[]): void {
		if (this.best.length === 0 || !isValidGhostReplay(samples)) return;
		for (let i = 0; i < samples.length; i += 1) {
			const sample = samples[i];
			writeSample(this.best, i, sample.time, sample.s, sample);
		}
		this.bestCount = samples.length;
	}

	sampleBestInto(elapsedLapTime: number, outState: VehicleState): boolean {
		if (!this.hasBestGhost()) return false;
		samplePose(this.best, this.bestCount, elapsedLapTime, outState);
		return true;
	}
}
