import { ClosedSpline, createEmptySplineSample } from '#lib/games/kerb-racing/track/spline.js';
import type {
	KerbSegment,
	SurfaceProperties,
	SurfaceType,
	TrackDefinition,
	TrackProjection,
	TrackValidationResult
} from '#lib/games/kerb-racing/track/types.js';

export const SURFACE_PHYSICS: Record<SurfaceType, SurfaceProperties> = {
	asphalt: { grip: 1.0, drag: 1.0, bumpAmplitude: 0 },
	kerb_flat: { grip: 1.04, drag: 1.0, bumpAmplitude: 0.008 },
	kerb_rumble: { grip: 0.92, drag: 1.15, bumpAmplitude: 0.032 },
	grass: { grip: 0.56, drag: 5.5, bumpAmplitude: 0.02 },
	gravel: { grip: 0.42, drag: 9.5, bumpAmplitude: 0.045 }
};

export function createEmptyTrackProjection(): TrackProjection {
	return {
		s: 0,
		d: 0,
		elevation: 0,
		tangent: { x: 0, y: 0, z: -1 },
		right: { x: 1, y: 0, z: 0 },
		curvature: 0,
		surface: 'asphalt',
		properties: SURFACE_PHYSICS.asphalt,
		withinBarriers: true
	};
}

function wrapS(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

function isSInInterval(s: number, startS: number, endS: number): boolean {
	if (startS <= endS) {
		return s >= startS && s <= endS;
	}
	return s >= startS || s <= endS;
}

interface SegmentFit {
	segFrac: number;
	distSq: number;
	qx: number;
	qz: number;
}

/**
 * Spatial lookup index over a closed track spline for 60 Hz zero-allocation
 * nearest-point projection and surface classification.
 */
export class TrackSpatialIndex {
	readonly definition: TrackDefinition;
	readonly spline: ClosedSpline;
	readonly totalLength: number;
	readonly barrierHalfWidth: number;

	private readonly nodeCount: number;
	private readonly px: Float64Array;
	private readonly py: Float64Array;
	private readonly pz: Float64Array;
	private readonly tx: Float64Array;
	private readonly ty: Float64Array;
	private readonly tz: Float64Array;
	private readonly rx: Float64Array;
	private readonly rz: Float64Array;
	private readonly curv: Float64Array;

	constructor(definition: TrackDefinition, nodeCount = 512) {
		this.definition = definition;
		this.spline = new ClosedSpline(definition.controlPoints);
		this.totalLength = this.spline.getTotalLength();
		this.barrierHalfWidth = definition.roadHalfWidth + definition.runoffWidth;
		this.nodeCount = nodeCount;

		this.px = new Float64Array(nodeCount);
		this.py = new Float64Array(nodeCount);
		this.pz = new Float64Array(nodeCount);
		this.tx = new Float64Array(nodeCount);
		this.ty = new Float64Array(nodeCount);
		this.tz = new Float64Array(nodeCount);
		this.rx = new Float64Array(nodeCount);
		this.rz = new Float64Array(nodeCount);
		this.curv = new Float64Array(nodeCount);

		const scratch = createEmptySplineSample();
		for (let i = 0; i < nodeCount; i += 1) {
			this.spline.sampleInto(i / nodeCount, scratch);
			this.px[i] = scratch.position.x;
			this.py[i] = scratch.position.y;
			this.pz[i] = scratch.position.z;
			this.tx[i] = scratch.tangent.x;
			this.ty[i] = scratch.tangent.y;
			this.tz[i] = scratch.tangent.z;
			this.rx[i] = scratch.right.x;
			this.rz[i] = scratch.right.z;
			this.curv[i] = scratch.curvature;
		}
	}

	/** Projects (x, z) onto the track centerline without heap allocations. */
	projectPointInto(x: number, z: number, out: TrackProjection, hintS?: number): TrackProjection {
		const bestIdx = this.findNearestNode(x, z, hintS);
		const prevIdx = (bestIdx - 1 + this.nodeCount) % this.nodeCount;
		const nextIdx = (bestIdx + 1) % this.nodeCount;

		const prevFit = this.fitSegment(x, z, prevIdx, bestIdx);
		const nextFit = this.fitSegment(x, z, bestIdx, nextIdx);

		const useNext = nextFit.distSq <= prevFit.distSq;
		const aIdx = useNext ? bestIdx : prevIdx;
		const bIdx = useNext ? nextIdx : bestIdx;
		const fit = useNext ? nextFit : prevFit;

		const s = wrapS((aIdx + fit.segFrac) / this.nodeCount);
		const frac = fit.segFrac;

		const rx = this.rx[aIdx] + (this.rx[bIdx] - this.rx[aIdx]) * frac;
		const rz = this.rz[aIdx] + (this.rz[bIdx] - this.rz[aIdx]) * frac;
		const rLen = Math.hypot(rx, rz) || 1;
		const rightX = rx / rLen;
		const rightZ = rz / rLen;

		const tx = this.tx[aIdx] + (this.tx[bIdx] - this.tx[aIdx]) * frac;
		const ty = this.ty[aIdx] + (this.ty[bIdx] - this.ty[aIdx]) * frac;
		const tz = this.tz[aIdx] + (this.tz[bIdx] - this.tz[aIdx]) * frac;
		const tLen = Math.hypot(tx, ty, tz) || 1;

		const d = (x - fit.qx) * rightX + (z - fit.qz) * rightZ;
		const surface = this.classifySurface(s, d);

		out.s = s;
		out.d = d;
		out.elevation = this.py[aIdx] + (this.py[bIdx] - this.py[aIdx]) * frac;
		out.tangent.x = tx / tLen;
		out.tangent.y = ty / tLen;
		out.tangent.z = tz / tLen;
		out.right.x = rightX;
		out.right.y = 0;
		out.right.z = rightZ;
		out.curvature = this.curv[aIdx] + (this.curv[bIdx] - this.curv[aIdx]) * frac;
		out.surface = surface;
		out.properties = SURFACE_PHYSICS[surface];
		out.withinBarriers = Math.abs(d) <= this.barrierHalfWidth;
		return out;
	}

	/** Classifies road surface at normalized progress s and lateral offset d. */
	classifySurface(s: number, d: number): SurfaceType {
		const wrappedS = wrapS(s);
		const halfRoad = this.definition.roadHalfWidth;

		const kerb = this.findMatchingKerb(wrappedS, d, halfRoad);
		if (kerb) {
			return kerb.style === 'rumble' ? 'kerb_rumble' : 'kerb_flat';
		}

		if (Math.abs(d) <= halfRoad) {
			return 'asphalt';
		}

		return this.definition.runoffSurface;
	}

	private findMatchingKerb(s: number, d: number, halfRoad: number): KerbSegment | null {
		for (const kerb of this.definition.kerbs) {
			if (!isSInInterval(s, kerb.startS, kerb.endS)) continue;
			if (kerb.side === 'right' && d >= halfRoad && d <= halfRoad + kerb.width) {
				return kerb;
			}
			if (kerb.side === 'left' && d <= -halfRoad && d >= -(halfRoad + kerb.width)) {
				return kerb;
			}
		}
		return null;
	}

	private findNearestNode(x: number, z: number, hintS?: number): number {
		if (hintS !== undefined && Number.isFinite(hintS)) {
			const center = Math.floor(wrapS(hintS) * this.nodeCount) % this.nodeCount;
			const windowRadius = 24;
			let bestIdx = center;
			let bestDistSq = Infinity;

			for (let offset = -windowRadius; offset <= windowRadius; offset += 1) {
				const idx = (center + offset + this.nodeCount) % this.nodeCount;
				const dx = x - this.px[idx];
				const dz = z - this.pz[idx];
				const distSq = dx * dx + dz * dz;
				if (distSq < bestDistSq) {
					bestDistSq = distSq;
					bestIdx = idx;
				}
			}

			const maxHintRadius = Math.max(40, this.barrierHalfWidth * 2.5);
			if (bestDistSq <= maxHintRadius * maxHintRadius) {
				return bestIdx;
			}
		}

		let bestIdx = 0;
		let bestDistSq = Infinity;
		for (let i = 0; i < this.nodeCount; i += 1) {
			const dx = x - this.px[i];
			const dz = z - this.pz[i];
			const distSq = dx * dx + dz * dz;
			if (distSq < bestDistSq) {
				bestDistSq = distSq;
				bestIdx = i;
			}
		}
		return bestIdx;
	}

	private fitSegment(x: number, z: number, aIdx: number, bIdx: number): SegmentFit {
		const ax = this.px[aIdx];
		const az = this.pz[aIdx];
		const abx = this.px[bIdx] - ax;
		const abz = this.pz[bIdx] - az;
		const abLenSq = abx * abx + abz * abz;
		const rawFrac = abLenSq > 1e-12 ? ((x - ax) * abx + (z - az) * abz) / abLenSq : 0;
		const segFrac = rawFrac < 0 ? 0 : rawFrac > 1 ? 1 : rawFrac;
		const qx = ax + abx * segFrac;
		const qz = az + abz * segFrac;
		const dx = x - qx;
		const dz = z - qz;
		return { segFrac, distSq: dx * dx + dz * dz, qx, qz };
	}
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
	const checkPts = [aStart, aEnd, bStart, bEnd];
	for (const p of checkPts) {
		if (isSInInterval(p, aStart, aEnd) && isSInInterval(p, bStart, bEnd)) return true;
	}
	return false;
}

/** Validates closed-loop track geometry, widths, curvature radius, elevation, kerb & grid hygiene. */
export function validateTrackDefinition(definition: TrackDefinition): TrackValidationResult {
	const errors: string[] = [];
	if (definition.roadHalfWidth <= 1) {
		errors.push('roadHalfWidth must be > 1m');
	}
	if (definition.roadHalfWidth < 4.0) {
		errors.push('roadHalfWidth must be >= 4.0m for safe staggered grid lanes');
	}
	if (definition.runoffWidth < 1) {
		errors.push('runoffWidth must be >= 1m');
	}
	if (!Number.isInteger(definition.gridSize) || definition.gridSize < 1) {
		errors.push('gridSize must be an integer >= 1');
	}

	for (let i = 0; i < definition.kerbs.length; i += 1) {
		const kerb = definition.kerbs[i];
		if (kerb.startS < 0 || kerb.startS > 1 || kerb.endS < 0 || kerb.endS > 1) {
			errors.push(`Kerb interval [${kerb.startS}, ${kerb.endS}] out of [0, 1] bounds`);
		}
		if (kerb.width <= 0) {
			errors.push('Kerb width must be positive');
		}
		if (kerb.width > definition.runoffWidth) {
			errors.push(`Kerb width ${kerb.width}m exceeds runoffWidth ${definition.runoffWidth}m`);
		}
		for (let j = i + 1; j < definition.kerbs.length; j += 1) {
			const other = definition.kerbs[j];
			if (
				other.side === kerb.side &&
				intervalsOverlap(kerb.startS, kerb.endS, other.startS, other.endS)
			) {
				errors.push(
					`Overlapping ${kerb.side} kerbs [${kerb.startS}, ${kerb.endS}] and [${other.startS}, ${other.endS}]`
				);
			}
		}
	}

	let spline: ClosedSpline;
	try {
		spline = new ClosedSpline(definition.controlPoints);
	} catch (err) {
		return {
			valid: false,
			errors: [...errors, err instanceof Error ? err.message : 'Invalid spline control points'],
			totalLength: 0,
			minNonAdjacentClearance: 0
		};
	}

	const denseCount = 360;
	const barrierHalfWidth = definition.roadHalfWidth + definition.runoffWidth;
	let maxAbsCurvature = 0;
	let minElevation = Infinity;
	for (let i = 0; i < denseCount; i += 1) {
		const s = spline.sampleAt(i / denseCount);
		const absK = Math.abs(s.curvature);
		if (absK > maxAbsCurvature) maxAbsCurvature = absK;
		if (s.position.y < minElevation) minElevation = s.position.y;
	}
	const minRadius = maxAbsCurvature > 1e-6 ? 1 / maxAbsCurvature : Infinity;
	if (minRadius <= barrierHalfWidth + 0.5) {
		errors.push(
			`Minimum turn radius ${minRadius.toFixed(2)}m must exceed barrierHalfWidth + 0.5m (${(barrierHalfWidth + 0.5).toFixed(2)}m)`
		);
	}
	if (minElevation < -0.05) {
		errors.push(
			`Minimum elevation ${minElevation.toFixed(3)}m dips below ground clearance (-0.05m)`
		);
	}

	const sampleCount = 160;
	const samples = Array.from({ length: sampleCount }, (_, i) => spline.sampleAt(i / sampleCount));
	let minClearance = Infinity;
	const skipWindow = 10;

	for (let i = 0; i < sampleCount; i += 1) {
		for (let j = i + skipWindow; j < sampleCount; j += 1) {
			const wrapDist = sampleCount - j + i;
			if (wrapDist < skipWindow) continue;
			const dist = Math.hypot(
				samples[i].position.x - samples[j].position.x,
				samples[i].position.z - samples[j].position.z
			);
			if (dist < minClearance) {
				minClearance = dist;
			}
		}
	}

	const requiredClearance = barrierHalfWidth * 1.9;
	if (minClearance < requiredClearance) {
		errors.push(
			`Non-adjacent track clearance ${minClearance.toFixed(1)}m is below required ${requiredClearance.toFixed(1)}m`
		);
	}

	return {
		valid: errors.length === 0,
		errors,
		totalLength: spline.getTotalLength(),
		minNonAdjacentClearance: minClearance
	};
}
