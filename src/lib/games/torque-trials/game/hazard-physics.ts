import type { TorqueFxPools } from '#lib/games/torque-trials/game/sim-helpers.js';
import type {
	ChassisState,
	RuntimeProp,
	TerrainPoint,
	TorqueFrameEvents,
	VehicleProfile
} from '#lib/games/torque-trials/game/types.js';

export function sampleCeilingY(
	ceiling: readonly TerrainPoint[] | undefined,
	x: number
): number | null {
	if (!ceiling || ceiling.length < 2) return null;
	if (x < ceiling[0].x || x > ceiling[ceiling.length - 1].x) return null;
	let lo = 0;
	let hi = ceiling.length - 1;
	while (lo + 1 < hi) {
		const mid = (lo + hi) >> 1;
		if (ceiling[mid].x <= x) lo = mid;
		else hi = mid;
	}
	const a = ceiling[lo];
	const b = ceiling[hi];
	const span = b.x - a.x;
	if (span <= 0.001) return Math.min(a.y, b.y);
	const t = (x - a.x) / span;
	return a.y + (b.y - a.y) * t;
}

export interface HazardCheckResult {
	hitFatal: boolean;
	fatalKind: 'crashed' | null;
}

export function stepHazardsAndCeiling(
	chassis: ChassisState,
	veh: VehicleProfile,
	props: readonly RuntimeProp[],
	ceiling: readonly TerrainPoint[] | undefined,
	events: TorqueFrameEvents,
	fx: TorqueFxPools,
	subDt: number,
	onConsumeSave: (x: number, y: number) => boolean,
	out: HazardCheckResult
): void {
	out.hitFatal = false;
	out.fatalKind = null;

	// Surface hazard checks: oil slick spin-out & lava pit lethal heat
	for (let i = 0; i < props.length; i += 1) {
		const pr = props[i];
		if (!pr.active) continue;
		if (pr.type !== 'oil' && pr.type !== 'lava') continue;
		const dx = Math.abs(chassis.x - pr.x);
		const dy = Math.abs(chassis.y - pr.y);
		if (pr.type === 'oil' && dx < 62 && dy < 72) {
			chassis.rear.slipping = true;
			chassis.front.slipping = true;
			chassis.angVel += (Math.sin(chassis.x * 0.08) >= 0 ? 1 : -1) * 2.2 * subDt;
			chassis.vx *= Math.max(0, 1 - 0.35 * subDt);
		} else if (pr.type === 'lava' && dx < 58 && dy < 74) {
			if (onConsumeSave(pr.x, pr.y)) {
				pr.active = false;
				continue;
			}
			events.barrelExplode = true;
			events.shakeMag = 9;
			events.shakeDuration = 0.28;
			fx.spawnParticle(chassis.x, chassis.y, 0, -40, 44, 'ring');
			fx.spawnPopup(chassis.x, chassis.y - 54, 'LAVA!', '#e05a55');
			out.hitFatal = true;
			out.fatalKind = 'crashed';
			return;
		}
	}

	// Cave low-ceiling roof check (rollcage/shield saveable)
	const cos = Math.cos(chassis.angle);
	const sin = Math.sin(chassis.angle);
	const hx = chassis.x + cos * veh.helmetOffset[0] - sin * veh.helmetOffset[1];
	const hy = chassis.y + sin * veh.helmetOffset[0] + cos * veh.helmetOffset[1];
	const ceilY = sampleCeilingY(ceiling, hx);
	if (ceilY !== null && hy - 14 <= ceilY) {
		chassis.y += ceilY + 18 - hy;
		chassis.vy = Math.max(chassis.vy, 110);
		if (onConsumeSave(hx, ceilY)) return;
		events.shakeMag = 7;
		events.shakeDuration = 0.22;
		fx.spawnParticle(hx, ceilY + 4, 0, 80, 12, 'spark');
		out.hitFatal = true;
		out.fatalKind = 'crashed';
	}
}
