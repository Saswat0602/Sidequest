import {
	SURFACE_PHYSICS,
	TORQUE_BOTTOM_OUT_RATIO,
	TORQUE_SPEED_CAP_PX,
	TORQUE_TURBO_SPEED_MULT,
	TORQUE_TURBO_TORQUE_MULT,
	TORQUE_WINGS_GRAVITY_MULT
} from '#lib/games/torque-trials/game/constants.js';
import {
	clamp,
	surfaceParticleKind,
	type TorqueFxPools
} from '#lib/games/torque-trials/game/sim-helpers.js';
import { querySurfaceAt } from '#lib/games/torque-trials/game/terrain.js';
import type {
	ChassisState,
	RuntimePlank,
	RuntimeProp,
	RuntimeSeesaw,
	TerrainHit,
	TerrainPoint,
	TorqueBiomeId,
	TorqueFrameEvents,
	TorqueInputState,
	VehicleProfile,
	WheelRuntime
} from '#lib/games/torque-trials/game/types.js';
import { getFrontWheelRadius, getRearWheelRadius } from '#lib/games/torque-trials/game/vehicles.js';

export interface RigPhysicsContext {
	readonly chassis: ChassisState;
	veh: VehicleProfile;
	readonly terrain: TerrainPoint[];
	readonly planks: RuntimePlank[];
	readonly seesaws: RuntimeSeesaw[];
	readonly props: RuntimeProp[];
	readonly hitScratch: TerrainHit;
	readonly events: TorqueFrameEvents;
	readonly fx: TorqueFxPools;
	biome: TorqueBiomeId;
	gravity: number;
	elapsedSec: number;
	turboOn: boolean;
	landingSquash: number;
	headAngle: number;
	headAngVel: number;
	wingsEquipped: boolean;
	wingsDeployed: boolean;
	input: TorqueInputState;
	subDt: number;
}

export interface SubstepSlopes {
	rearSlope: number | null;
	frontSlope: number | null;
	groundedCount: number;
}

export function syncWheelTransforms(c: ChassisState, veh: VehicleProfile): void {
	const cos = Math.cos(c.angle);
	const sin = Math.sin(c.angle);
	const rearDrop = veh.wheelMountY + veh.suspensionRestLength - c.rear.compression;
	const frontDrop = veh.wheelMountY + veh.suspensionRestLength - c.front.compression;
	c.rear.worldX = c.x - cos * veh.wheelBaseHalf - sin * rearDrop;
	c.rear.worldY = c.y - sin * veh.wheelBaseHalf + cos * rearDrop;
	c.front.worldX = c.x + cos * veh.wheelBaseHalf - sin * frontDrop;
	c.front.worldY = c.y + sin * veh.wheelBaseHalf + cos * frontDrop;
}

export function capturePrevChassisPose(c: ChassisState): void {
	c.prevX = c.x;
	c.prevY = c.y;
	c.prevAngle = c.angle;
	c.rear.prevWorldX = c.rear.worldX;
	c.rear.prevWorldY = c.rear.worldY;
	c.rear.prevRot = c.rear.rot;
	c.front.prevWorldX = c.front.worldX;
	c.front.prevWorldY = c.front.worldY;
	c.front.prevRot = c.front.rot;
}

export function solveChassisSuspensionAndDrive(
	ctx: RigPhysicsContext,
	outSlopes: SubstepSlopes
): void {
	const c = ctx.chassis;
	const veh = ctx.veh;
	const subDt = ctx.subDt;
	if (c.boostTimer > 0) c.boostTimer = Math.max(0, c.boostTimer - subDt);
	const airborne = !c.rear.grounded && !c.front.grounded;
	const glideOn = airborne && ctx.wingsEquipped && ctx.input.gas && ctx.input.brake;
	ctx.wingsDeployed = glideOn;
	const gravMult = glideOn && c.vy > 0 ? TORQUE_WINGS_GRAVITY_MULT : 1.0;
	c.vy += ctx.gravity * gravMult * subDt;
	if (glideOn) {
		c.angVel += -Math.atan2(Math.sin(c.angle), Math.cos(c.angle)) * 6.5 * subDt;
		c.angVel *= Math.pow(0.18, subDt);
	}

	const rearR = getRearWheelRadius(veh);
	const frontR = getFrontWheelRadius(veh);
	const rearSlope = solveWheel(ctx, c.rear, -veh.wheelBaseHalf, rearR);
	const frontSlope = solveWheel(ctx, c.front, veh.wheelBaseHalf, frontR);
	outSlopes.rearSlope = rearSlope;
	outSlopes.frontSlope = frontSlope;
	outSlopes.groundedCount = (c.rear.grounded ? 1 : 0) + (c.front.grounded ? 1 : 0);
}

export function integrateChassisMotion(ctx: RigPhysicsContext, groundedCount: number): void {
	const c = ctx.chassis;
	const veh = ctx.veh;
	const subDt = ctx.subDt;
	const input = ctx.input;

	if (groundedCount > 0) {
		let drag = 0;
		if (c.rear.grounded) drag += SURFACE_PHYSICS[c.rear.surface].rollingDrag;
		if (c.front.grounded) drag += SURFACE_PHYSICS[c.front.surface].rollingDrag;
		const coastMult = !input.gas && !input.brake ? 3.2 : 1.0;
		drag = (drag / groundedCount) * coastMult;
		c.vx *= Math.max(0, 1 - drag * subDt);
		if (!input.gas && !input.brake && Math.abs(c.vx) < 6) c.vx = 0;
	}

	// Quadratic aerodynamic drag & chassis-normal speed downforce
	const speedSq = c.vx * c.vx + c.vy * c.vy;
	if (speedSq > 25) {
		const speed = Math.sqrt(speedSq);
		const dragA = ((veh.aeroDragCoeff ?? 0.00028) * speedSq) / veh.mass;
		c.vx -= (c.vx / speed) * dragA * subDt;
		c.vy -= (c.vy / speed) * dragA * subDt;
	}
	if (groundedCount > 0 && Math.abs(c.vx) > 90) {
		const downA = ((veh.downforceCoeff ?? 0.0002) * c.vx * c.vx) / veh.mass;
		c.vx += -Math.sin(c.angle) * downA * subDt;
		c.vy += Math.cos(c.angle) * downA * subDt;
	}

	if (ctx.turboOn && input.gas && Math.floor(ctx.elapsedSec * 60) % 2 === 0) {
		ctx.fx.spawnParticle(
			c.x - Math.cos(c.angle) * 48,
			c.y - Math.sin(c.angle) * 48,
			-Math.cos(c.angle) * 180,
			-Math.sin(c.angle) * 180,
			11,
			'flame'
		);
	}

	const angDamp = groundedCount > 0 ? veh.angularDamping * 0.96 : veh.angularDamping;
	c.angVel *= Math.pow(angDamp, subDt * 60);
	c.angVel = clamp(c.angVel, -7.2, 7.2);
	c.vx = clamp(c.vx, -360, TORQUE_SPEED_CAP_PX);
	c.vy = clamp(c.vy, -1050, 1050);
	c.x = Math.max(48, c.x + c.vx * subDt);
	c.y += c.vy * subDt;
	c.angle += c.angVel * subDt;

	const accelImp = (input.gas ? -1.4 : 0) + (input.brake ? 1.2 : 0) - c.angVel * 0.35;
	ctx.headAngVel += (-ctx.headAngle * 42 - ctx.headAngVel * 7.5 + accelImp * 4.5) * subDt;
	ctx.headAngle = clamp(ctx.headAngle + ctx.headAngVel * subDt, -0.55, 0.55);
	if (ctx.landingSquash > 0) ctx.landingSquash = Math.max(0, ctx.landingSquash - subDt * 4.2);

	const rearR = getRearWheelRadius(veh);
	const frontR = getFrontWheelRadius(veh);
	c.rear.rot += (c.vx / rearR) * subDt;
	c.front.rot += (c.vx / frontR) * subDt;
	c.wheelSpeed = c.vx / ((rearR + frontR) * 0.5);
	syncWheelTransforms(c, veh);
}

function solveWheel(
	ctx: RigPhysicsContext,
	wheel: WheelRuntime,
	localMountX: number,
	wheelRadius: number
): number | null {
	const c = ctx.chassis;
	const veh = ctx.veh;
	const subDt = ctx.subDt;
	const hit = ctx.hitScratch;
	const cos = Math.cos(c.angle);
	const sin = Math.sin(c.angle);
	const mountX = c.x + cos * localMountX - sin * veh.wheelMountY;
	const mountY = c.y + sin * localMountX + cos * veh.wheelMountY;

	querySurfaceAt(mountX, mountY, ctx.terrain, ctx.planks, ctx.seesaws, ctx.props, hit);
	wheel.slipping = false;
	const dist = hit.y - mountY;
	if (!hit.hit || dist > veh.suspensionRestLength + wheelRadius) {
		wheel.grounded = false;
		wheel.compression = Math.max(0, wheel.compression - 140 * subDt);
		return null;
	}

	wheel.grounded = true;
	wheel.surface = hit.surface;
	const comp = clamp(veh.suspensionRestLength - (dist - wheelRadius), 0, veh.suspensionMaxTravel);
	const prevComp = wheel.compression;
	wheel.compression = comp;
	const rx = mountX - c.x;
	const ry = mountY - c.y;
	const vComp = -((c.vx - c.angVel * ry) * hit.nx + (c.vy + c.angVel * rx) * hit.ny);
	const springF = clamp(veh.springStiffness * comp + veh.springDamping * vComp, 0, veh.mass * 3200);
	c.vx += ((hit.nx * springF) / veh.mass) * subDt;
	c.vy += ((hit.ny * springF) / veh.mass) * subDt;
	c.angVel += (((rx * hit.ny - ry * hit.nx) * springF) / (veh.momentOfInertia * 0.85)) * subDt;

	if (comp > prevComp + 2.2 && vComp > 120) ctx.events.compress = true;
	if (comp >= veh.suspensionMaxTravel * TORQUE_BOTTOM_OUT_RATIO) {
		if (dist < wheelRadius) c.y -= (wheelRadius - dist) * 0.6;
		if (c.vy > 180) {
			ctx.landingSquash = clamp(c.vy / 720, 0.12, 0.45);
			c.vy *= 0.25;
			ctx.events.bottomOut = true;
			ctx.events.shakeMag = Math.max(ctx.events.shakeMag, 4.5);
			ctx.events.shakeDuration = Math.max(ctx.events.shakeDuration, 0.14);
			ctx.fx.spawnParticle(mountX, hit.y - 2, -60, -110, 4, 'spark');
		}
	}

	applyWheelContactsAndDrive(ctx, wheel, localMountX, mountX, wheelRadius, springF);
	return Math.atan2(hit.nx, -hit.ny);
}

function applyWheelContactsAndDrive(
	ctx: RigPhysicsContext,
	wheel: WheelRuntime,
	localMountX: number,
	mountX: number,
	wheelRadius: number,
	springF: number
): void {
	const c = ctx.chassis;
	const veh = ctx.veh;
	const hit = ctx.hitScratch;
	const subDt = ctx.subDt;
	if (hit.bridgePlankIdx >= 0) {
		const plank = ctx.planks[hit.bridgePlankIdx];
		plank.loadTimer += subDt;
		if (!plank.creaked && plank.loadTimer >= Math.min(0.08, plank.breakDelaySec * 0.2)) {
			plank.creaked = true;
			ctx.events.bridgeCreak = true;
		}
		if (!plank.broken && plank.loadTimer >= plank.breakDelaySec) {
			plank.broken = true;
			plank.vy = 20;
			plank.rotVel = localMountX > 0 ? 1.8 : -1.8;
			ctx.events.bridgeSnap = true;
		}
	}
	if (hit.seesawIdx >= 0) {
		ctx.seesaws[hit.seesawIdx].angVel += hit.seesawArm * springF * 0.00018 * subDt;
	}

	const surf = SURFACE_PHYSICS[wheel.surface];
	const tx = -hit.ny;
	const ty = hit.nx;
	const frontSplit = clamp(veh.driveSplitFront ?? (veh.driveType === 'AWD' ? 0.45 : 0.0), 0, 0.5);
	const axleShare = localMountX < 0 ? 1 - frontSplit : frontSplit;
	const throttle = (ctx.input.gas ? 1 : 0) - (ctx.input.brake ? 1 : 0);
	if (axleShare > 0.001 && throttle !== 0) {
		const maxFwd = veh.maxForwardSpeed * (ctx.turboOn ? TORQUE_TURBO_SPEED_MULT : 1);
		// Calibrated Hill Climb climb-torque curve: Lv.1 feels scrappy on steep grades,
		// rewarding momentum, gas/brake balance, and Engine/Tyre/4WD upgrades.
		const totalScale = veh.driveType === 'AWD' ? 9.6 : 8.2;
		const baseAccel =
			((throttle > 0 ? veh.engineTorque : veh.brakeTorque) / wheelRadius) *
			(totalScale * axleShare) *
			(ctx.turboOn && throttle > 0 ? TORQUE_TURBO_TORQUE_MULT : 1);
		const grip = surf.friction * veh.gripMultiplier;
		const speedAlong = c.vx * tx + c.vy * ty;
		let driveAccel: number;
		if (throttle > 0) {
			const r = clamp(Math.max(0, speedAlong) / Math.max(1, maxFwd), 0, 1);
			const taper = r <= 0.55 ? 1 : clamp(1 - Math.pow((r - 0.55) / 0.45, 1.35), 0.06, 1);
			driveAccel = baseAccel * grip * taper;
			c.angVel -= (localMountX < 0 ? 0.36 : 0.14) * subDt;
		} else if (speedAlong > 24) {
			driveAccel = -baseAccel * 1.48 * grip;
			c.angVel += 0.48 * subDt;
		} else {
			driveAccel = -baseAccel * 0.78 * grip * clamp(1 - Math.max(0, -speedAlong) / 310, 0, 1);
			c.angVel += 0.28 * subDt;
		}
		c.vx += ((tx * driveAccel) / veh.mass) * subDt;
		c.vy += ((ty * driveAccel) / veh.mass) * subDt;
		if (Math.abs(c.vx) > 40 && surf.friction < 0.78) wheel.slipping = true;
		if (Math.abs(c.vx) > 75 && Math.floor(ctx.elapsedSec * 60) % 4 === 0) {
			ctx.fx.spawnParticle(
				mountX - tx * 16,
				hit.y - 4,
				-tx * 65,
				-45,
				8,
				surfaceParticleKind(wheel.surface, ctx.biome)
			);
		}
	}
	if (surf.boostImpulse > 0 && c.boostTimer <= 0) {
		c.vx = Math.min(TORQUE_SPEED_CAP_PX, Math.max(c.vx + tx * surf.boostImpulse, 640));
		c.vy += ty * surf.boostImpulse * 0.35;
		c.boostTimer = 0.52;
		ctx.events.boostPad = true;
		ctx.fx.spawnParticle(mountX - tx * 24, hit.y - 8, -tx * 140, -10, 12, 'flame');
	}
}

export function stepBridges(
	planks: RuntimePlank[],
	gravity: number,
	subDt: number,
	events: TorqueFrameEvents
): void {
	for (let i = 0; i < planks.length; i += 1) {
		const p = planks[i];
		if (!p.broken) {
			if (p.creaked) {
				p.loadTimer += subDt;
				if (p.loadTimer >= p.breakDelaySec) {
					p.broken = true;
					p.vy = 20;
					p.rotVel = 1.6;
					events.bridgeSnap = true;
				}
			}
			continue;
		}
		p.vy += gravity * 0.85 * subDt;
		p.y += p.vy * subDt;
		p.rot += p.rotVel * subDt;
	}
}

export function stepSeesaws(
	seesaws: RuntimeSeesaw[],
	subDt: number,
	events: TorqueFrameEvents
): void {
	for (let i = 0; i < seesaws.length; i += 1) {
		const s = seesaws[i];
		if (s.hitStopCooldown > 0) s.hitStopCooldown = Math.max(0, s.hitStopCooldown - subDt);
		s.angVel += -s.angle * s.returnStiffness * subDt;
		s.angVel *= Math.pow(0.28, subDt);
		s.angle += s.angVel * subDt;
		if (s.angle > s.maxAngleRad || s.angle < -s.maxAngleRad) {
			s.angle = s.angle > 0 ? s.maxAngleRad : -s.maxAngleRad;
			if (Math.abs(s.angVel) > 0.3 && s.hitStopCooldown <= 0) {
				s.hitStopCooldown = 0.25;
				events.seesawClank = true;
			}
			s.angVel = 0;
		}
	}
}

export function stepWorldProps(
	ctx: RigPhysicsContext,
	onCheckpoint: (x: number, y: number) => void,
	onConsumeShield: (x: number, y: number) => boolean
): void {
	const c = ctx.chassis;
	const veh = ctx.veh;
	for (let i = 0; i < ctx.props.length; i += 1) {
		const pr = ctx.props[i];
		if (!pr.active) continue;
		const dx = c.x - pr.x;
		const dy = c.y - pr.y;
		const r2 = dx * dx + dy * dy;
		if (pr.type === 'checkpoint' && !pr.triggered && Math.abs(dx) < 38 && Math.abs(dy) < 140) {
			pr.triggered = true;
			onCheckpoint(pr.x, pr.y - veh.wheelMountY - veh.suspensionRestLength - veh.wheelRadius);
			ctx.events.checkpoint = true;
			ctx.fx.spawnPopup(pr.x, pr.y - 80, 'CHECKPOINT', '#62b38a');
		} else if (pr.type === 'crate' && r2 < 52 * 52) {
			pr.active = false;
			c.vx *= 0.88;
			ctx.events.crateSmash = true;
			for (let k = 0; k < 6; k += 1) {
				ctx.fx.spawnParticle(pr.x, pr.y, (k - 2.5) * 60, -140 - k * 14, 6, 'spark');
			}
		} else if (pr.type === 'barrel' && r2 < 54 * 54) {
			pr.active = false;
			if (onConsumeShield(pr.x, pr.y)) continue;
			c.vy = Math.min(c.vy, -360);
			c.vx += dx >= 0 ? 190 : -190;
			c.angVel += 4.2;
			ctx.events.barrelExplode = true;
			ctx.events.shakeMag = 9;
			ctx.events.shakeDuration = 0.28;
			ctx.fx.spawnParticle(pr.x, pr.y, 0, 0, 46, 'ring');
			ctx.fx.spawnPopup(pr.x, pr.y - 46, 'BOOM!', '#e05a55');
		}
	}
}
