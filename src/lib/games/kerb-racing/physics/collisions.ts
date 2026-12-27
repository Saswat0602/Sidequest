import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import { resolveBarrierCollision } from '#lib/games/kerb-racing/physics/vehicle.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import type { TrackProjection } from '#lib/games/kerb-racing/track/types.js';

const SPHERE_LONG_OFFSET = 1.05;
const SPHERE_RADIUS = VEHICLE_CONSTANTS.carHalfWidth;
const MIN_SPHERE_DIST = SPHERE_RADIUS * 2;
const MIN_SPHERE_DIST_SQ = MIN_SPHERE_DIST * MIN_SPHERE_DIST;
const COARSE_CULL_DIST_SQ = 24.0;
const RESTITUTION = 0.24;
const MAX_NORMAL_IMPULSE = 12.0;

function wrapS(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function resolveSpherePair(
	a: VehicleState,
	ax: number,
	az: number,
	b: VehicleState,
	bx: number,
	bz: number
): number {
	const dx = bx - ax;
	const dz = bz - az;
	const distSq = dx * dx + dz * dz;
	if (distSq >= MIN_SPHERE_DIST_SQ) return 0;

	const dist = Math.sqrt(distSq);
	const nx = dist > 1e-4 ? dx / dist : 1;
	const nz = dist > 1e-4 ? dz / dist : 0;
	const overlap = MIN_SPHERE_DIST - dist;

	const halfPush = overlap * 0.5 + 0.005;
	a.x -= nx * halfPush;
	a.z -= nz * halfPush;
	b.x += nx * halfPush;
	b.z += nz * halfPush;

	const rvx = b.vx - a.vx;
	const rvz = b.vz - a.vz;
	const rvn = rvx * nx + rvz * nz;
	if (rvn >= 0) return 0;

	const impulse = clamp(-(1 + RESTITUTION) * 0.5 * rvn, 0, MAX_NORMAL_IMPULSE);
	a.vx -= nx * impulse;
	a.vz -= nz * impulse;
	b.vx += nx * impulse;
	b.vz += nz * impulse;

	a.yawRate *= 0.85;
	b.yawRate *= 0.85;
	a.speed = Math.hypot(a.vx, a.vz);
	b.speed = Math.hypot(b.vx, b.vz);
	return impulse;
}

/**
 * Resolves dual-sphere soft collisions between all vehicles with bounded impulse
 * and barrier re-clamping. Returns peak impact speed involving vehicles[0] (player).
 */
export function resolveCarCollisions(
	vehicles: readonly VehicleState[],
	track: TrackSpatialIndex,
	projectionScratch: TrackProjection,
	finishedFlags?: Uint8Array
): number {
	const count = vehicles.length;
	let playerPeakImpact = 0;

	for (let i = 0; i < count; i += 1) {
		if (finishedFlags && finishedFlags[i] === 1) continue;
		const a = vehicles[i];
		const afx = -Math.sin(a.yaw) * SPHERE_LONG_OFFSET;
		const afz = -Math.cos(a.yaw) * SPHERE_LONG_OFFSET;

		for (let j = i + 1; j < count; j += 1) {
			if (finishedFlags && finishedFlags[j] === 1) continue;
			const b = vehicles[j];
			const centerDx = b.x - a.x;
			const centerDz = b.z - a.z;
			if (centerDx * centerDx + centerDz * centerDz > COARSE_CULL_DIST_SQ) {
				continue;
			}

			const bfx = -Math.sin(b.yaw) * SPHERE_LONG_OFFSET;
			const bfz = -Math.cos(b.yaw) * SPHERE_LONG_OFFSET;

			let pairImpact = 0;
			let separated = false;

			for (let sa = -1; sa <= 1; sa += 2) {
				const ax = a.x + afx * sa;
				const az = a.z + afz * sa;
				for (let sb = -1; sb <= 1; sb += 2) {
					const bx = b.x + bfx * sb;
					const bz = b.z + bfz * sb;
					const dx = bx - ax;
					const dz = bz - az;
					if (dx * dx + dz * dz < MIN_SPHERE_DIST_SQ) {
						separated = true;
						const imp = resolveSpherePair(a, ax, az, b, bx, bz);
						if (imp > pairImpact) pairImpact = imp;
					}
				}
			}

			if (separated) {
				const aHit = a.hitBarrier;
				track.projectPointInto(a.x, a.z, projectionScratch, a.trackS);
				resolveBarrierCollision(a, track, projectionScratch);
				a.hitBarrier = a.hitBarrier || aHit;

				const bHit = b.hitBarrier;
				track.projectPointInto(b.x, b.z, projectionScratch, b.trackS);
				resolveBarrierCollision(b, track, projectionScratch);
				b.hitBarrier = b.hitBarrier || bHit;

				if (i === 0 && pairImpact > playerPeakImpact) {
					playerPeakImpact = pairImpact;
				}
			}
		}
	}

	return playerPeakImpact;
}

/**
 * Computes slipstream intensity [0, 1] when vehicles[targetIndex] trails 3.5m–26m
 * directly behind another car within a 2.4m lateral window.
 */
export function computeSlipstreamFactor(
	targetIndex: number,
	vehicles: readonly VehicleState[],
	trackLength: number,
	finishedFlags?: Uint8Array
): number {
	if (finishedFlags && finishedFlags[targetIndex] === 1) return 0;
	const self = vehicles[targetIndex];
	if (!self || self.forwardSpeed < 10) return 0;

	let best = 0;
	for (let i = 0; i < vehicles.length; i += 1) {
		if (i === targetIndex) continue;
		if (finishedFlags && finishedFlags[i] === 1) continue;
		const other = vehicles[i];
		const aheadMeters = wrapS(other.trackS - self.trackS) * trackLength;
		if (aheadMeters < 3.5 || aheadMeters > 26.0) continue;

		const latGap = Math.abs(other.trackD - self.trackD);
		if (latGap >= 2.4) continue;

		const distRatio = 1 - (aheadMeters - 3.5) / 22.5;
		const latRatio = 1 - latGap / 2.4;
		const candidate = clamp(distRatio * (0.4 + 0.6 * latRatio), 0, 1);
		if (candidate > best) best = candidate;
	}

	return best;
}
