import { createEmptySplineSample, type SplineSample } from '#lib/games/kerb-racing/track/spline.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';

export interface RacingLineSample {
	targetD: number;
	targetSpeed: number;
	curvature: number;
}

export function createEmptyRacingLineSample(): RacingLineSample {
	return {
		targetD: 0,
		targetSpeed: 40,
		curvature: 0
	};
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function wrapS(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

function smoothRing(src: Float64Array, dst: Float64Array): void {
	const n = src.length;
	for (let i = 0; i < n; i += 1) {
		const prev = src[(i - 1 + n) % n];
		const curr = src[i];
		const next = src[(i + 1) % n];
		dst[i] = prev * 0.25 + curr * 0.5 + next * 0.25;
	}
	src.set(dst);
}

export interface RacingLineCarProfile {
	readonly maxStraightSpeed?: number;
	readonly safeLatAccel?: number;
	readonly baseBrakeDecel?: number;
}

/**
 * Pre-computed closed-loop racing line and curvature speed profile for AI drivers.
 * Uses fixed typed arrays so 60 Hz runtime queries allocate zero heap objects.
 */
export class RacingLineProfile {
	readonly binCount: number;
	readonly trackLength: number;

	private readonly curvatures: Float64Array;
	private readonly targetDs: Float64Array;
	private readonly targetSpeeds: Float64Array;

	constructor(trackIndex: TrackSpatialIndex, binCount = 256, carProfile?: RacingLineCarProfile) {
		if (!Number.isInteger(binCount) || binCount < 32) {
			throw new RangeError('binCount must be an integer >= 32');
		}

		this.binCount = binCount;
		this.trackLength = trackIndex.totalLength;
		this.curvatures = new Float64Array(binCount);
		this.targetDs = new Float64Array(binCount);
		this.targetSpeeds = new Float64Array(binCount);

		const slopeYs = new Float64Array(binCount);
		const scratchA = new Float64Array(binCount);
		const sampleScratch: SplineSample = createEmptySplineSample();

		const maxApexOffset = Math.max(0, trackIndex.definition.roadHalfWidth - 1.65) * 0.72;

		for (let i = 0; i < binCount; i += 1) {
			const s = i / binCount;
			trackIndex.spline.sampleInto(s, sampleScratch);
			this.curvatures[i] = sampleScratch.curvature;
			slopeYs[i] = sampleScratch.tangent.y;
			// Positive curvature = right-hand turn (+d is inside); negative = left-hand (-d is inside)
			const apexBias = clamp(sampleScratch.curvature * 135, -1, 1);
			this.targetDs[i] = apexBias * maxApexOffset;
		}

		for (let pass = 0; pass < 4; pass += 1) {
			smoothRing(this.targetDs, scratchA);
		}

		const safeLatAccel = carProfile?.safeLatAccel ?? 14.5;
		const minCornerSpeed = 13.5;
		const maxStraightSpeed = carProfile?.maxStraightSpeed ?? 62.0;

		for (let i = 0; i < binCount; i += 1) {
			const prevK = Math.abs(this.curvatures[(i - 1 + binCount) % binCount]);
			const currK = Math.abs(this.curvatures[i]);
			const nextK = Math.abs(this.curvatures[(i + 1) % binCount]);
			const effectiveK = Math.max(prevK * 0.85, currK, nextK * 0.85);

			const cornerCap = effectiveK > 1e-4 ? Math.sqrt(safeLatAccel / effectiveK) : maxStraightSpeed;
			this.targetSpeeds[i] = clamp(cornerCap, minCornerSpeed, maxStraightSpeed);
		}

		// Two backward passes around the closed ring enforce realistic braking zones before hairpins
		const dsMeters = this.trackLength / binCount;
		const baseBrakeDecel = carProfile?.baseBrakeDecel ?? 15.8;
		for (let pass = 0; pass < 2; pass += 1) {
			for (let i = binCount - 1; i >= 0; i -= 1) {
				const nextIdx = (i + 1) % binCount;
				const nextV = this.targetSpeeds[nextIdx];
				const downhillPenalty = Math.max(0, -slopeYs[i]) * 9.81 * 0.65;
				const effectiveBrake = Math.max(7.5, baseBrakeDecel - downhillPenalty);
				const maxEntryV = Math.sqrt(nextV * nextV + 2 * effectiveBrake * dsMeters);
				if (this.targetSpeeds[i] > maxEntryV) {
					this.targetSpeeds[i] = maxEntryV;
				}
			}
		}
	}

	/** Evaluates racing-line offset and target speed at normalized track progress s. */
	sampleInto(s: number, out: RacingLineSample): RacingLineSample {
		const wrapped = wrapS(s);
		const scaled = wrapped * this.binCount;
		const idxA = Math.floor(scaled) % this.binCount;
		const idxB = (idxA + 1) % this.binCount;
		const frac = scaled - Math.floor(scaled);

		out.targetD = this.targetDs[idxA] + (this.targetDs[idxB] - this.targetDs[idxA]) * frac;
		out.targetSpeed =
			this.targetSpeeds[idxA] + (this.targetSpeeds[idxB] - this.targetSpeeds[idxA]) * frac;
		out.curvature = this.curvatures[idxA] + (this.curvatures[idxB] - this.curvatures[idxA]) * frac;
		return out;
	}
}
