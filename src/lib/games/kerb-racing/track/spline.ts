export interface Vec3 {
	x: number;
	y: number;
	z: number;
}

export interface SplineSample {
	s: number;
	position: Vec3;
	tangent: Vec3;
	right: Vec3;
	up: Vec3;
	curvature: number;
}

/** Allocates a reusable SplineSample buffer for zero-allocation hot-path sampling. */
export function createEmptySplineSample(): SplineSample {
	return {
		s: 0,
		position: { x: 0, y: 0, z: 0 },
		tangent: { x: 0, y: 0, z: -1 },
		right: { x: 1, y: 0, z: 0 },
		up: { x: 0, y: 1, z: 0 },
		curvature: 0
	};
}

function catmullRomScalar(
	p0: number,
	p1: number,
	p2: number,
	p3: number,
	t: number,
	t2: number,
	t3: number
): number {
	return (
		0.5 *
		(2 * p1 +
			(-p0 + p2) * t +
			(2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
			(-p0 + 3 * p1 - 3 * p2 + p3) * t3)
	);
}

function catmullRomDerivative(
	p0: number,
	p1: number,
	p2: number,
	p3: number,
	t: number,
	t2: number
): number {
	return (
		0.5 *
		(-p0 + p2 + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t2)
	);
}

function catmullRomSecondDerivative(
	p0: number,
	p1: number,
	p2: number,
	p3: number,
	t: number
): number {
	return 0.5 * (2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) + 6 * (-p0 + 3 * p1 - 3 * p2 + p3) * t);
}

function wrapProgress(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

/**
 * Closed 3D Catmull-Rom spline with uniform arc-length parameterization.
 * Positive curvature indicates a right-hand turn; negative indicates a left-hand turn.
 */
export class ClosedSpline {
	private readonly points: readonly Vec3[];
	private readonly cumulativeLengths: Float64Array;
	private readonly lutSteps: number;
	private readonly totalArcLength: number;

	constructor(controlPoints: readonly Vec3[], lutSteps = 1024) {
		if (controlPoints.length < 4) {
			throw new RangeError('ClosedSpline requires at least 4 control points');
		}
		if (!Number.isInteger(lutSteps) || lutSteps < 32) {
			throw new RangeError('lutSteps must be an integer >= 32');
		}

		this.points = controlPoints.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }));
		this.lutSteps = lutSteps;
		this.cumulativeLengths = new Float64Array(lutSteps + 1);
		this.totalArcLength = this.buildArcLengthLut();
		if (!(this.totalArcLength > 0)) {
			throw new RangeError('ClosedSpline control points must not collapse to zero length');
		}
	}

	getTotalLength(): number {
		return this.totalArcLength;
	}

	getControlPointCount(): number {
		return this.points.length;
	}

	/** Evaluates the spline at normalized arc-length s in [0, 1) without allocating. */
	sampleInto(s: number, out: SplineSample): SplineSample {
		const normalizedS = wrapProgress(s);
		const u = this.arcLengthToParameter(normalizedS * this.totalArcLength);
		this.evaluateRaw(u, normalizedS, out);
		return out;
	}

	/** Convenience allocating wrapper for setup and unit tests. */
	sampleAt(s: number): SplineSample {
		return this.sampleInto(s, createEmptySplineSample());
	}

	private buildArcLengthLut(): number {
		const n = this.points.length;
		const tempSample = createEmptySplineSample();
		this.evaluateRaw(0, 0, tempSample);
		let prevX = tempSample.position.x;
		let prevY = tempSample.position.y;
		let prevZ = tempSample.position.z;
		let total = 0;
		this.cumulativeLengths[0] = 0;

		for (let i = 1; i <= this.lutSteps; i += 1) {
			const u = (i / this.lutSteps) * n;
			this.evaluateRaw(u, i / this.lutSteps, tempSample);
			const dx = tempSample.position.x - prevX;
			const dy = tempSample.position.y - prevY;
			const dz = tempSample.position.z - prevZ;
			total += Math.hypot(dx, dy, dz);
			this.cumulativeLengths[i] = total;
			prevX = tempSample.position.x;
			prevY = tempSample.position.y;
			prevZ = tempSample.position.z;
		}
		return total;
	}

	private arcLengthToParameter(targetLength: number): number {
		const n = this.points.length;
		let low = 0;
		let high = this.lutSteps;
		while (low < high) {
			const mid = (low + high) >>> 1;
			if (this.cumulativeLengths[mid] < targetLength) {
				low = mid + 1;
			} else {
				high = mid;
			}
		}
		const idx = Math.max(1, low);
		const prevLen = this.cumulativeLengths[idx - 1];
		const nextLen = this.cumulativeLengths[idx];
		const span = nextLen - prevLen;
		const frac = span > 1e-12 ? (targetLength - prevLen) / span : 0;
		return ((idx - 1 + frac) / this.lutSteps) * n;
	}

	private evaluateRaw(u: number, normalizedS: number, out: SplineSample): void {
		const n = this.points.length;
		const wrappedU = ((u % n) + n) % n;
		const seg = Math.floor(wrappedU) % n;
		const t = wrappedU - Math.floor(wrappedU);
		const t2 = t * t;
		const t3 = t2 * t;

		const p0 = this.points[(seg - 1 + n) % n];
		const p1 = this.points[seg];
		const p2 = this.points[(seg + 1) % n];
		const p3 = this.points[(seg + 2) % n];

		out.s = normalizedS;
		out.position.x = catmullRomScalar(p0.x, p1.x, p2.x, p3.x, t, t2, t3);
		out.position.y = catmullRomScalar(p0.y, p1.y, p2.y, p3.y, t, t2, t3);
		out.position.z = catmullRomScalar(p0.z, p1.z, p2.z, p3.z, t, t2, t3);

		const dx = catmullRomDerivative(p0.x, p1.x, p2.x, p3.x, t, t2);
		const dy = catmullRomDerivative(p0.y, p1.y, p2.y, p3.y, t, t2);
		const dz = catmullRomDerivative(p0.z, p1.z, p2.z, p3.z, t, t2);

		const tangentLen = Math.hypot(dx, dy, dz) || 1;
		const tx = dx / tangentLen;
		const ty = dy / tangentLen;
		const tz = dz / tangentLen;
		out.tangent.x = tx;
		out.tangent.y = ty;
		out.tangent.z = tz;

		// Right-hand orthogonal frame: right = normalize(tangent x worldUp)
		const rxRaw = -tz;
		const rzRaw = tx;
		const rightLen = Math.hypot(rxRaw, rzRaw) || 1;
		const rx = rxRaw / rightLen;
		const rz = rzRaw / rightLen;
		out.right.x = rx;
		out.right.y = 0;
		out.right.z = rz;

		// up = right x tangent
		out.up.x = -rz * ty;
		out.up.y = rz * tx - rx * tz;
		out.up.z = rx * ty;

		const ddx = catmullRomSecondDerivative(p0.x, p1.x, p2.x, p3.x, t);
		const ddz = catmullRomSecondDerivative(p0.z, p1.z, p2.z, p3.z, t);
		const horizSpeedSq = dx * dx + dz * dz;
		const horizDenom = horizSpeedSq * Math.sqrt(horizSpeedSq);
		out.curvature = horizDenom > 1e-9 ? (dx * ddz - dz * ddx) / horizDenom : 0;
	}
}
