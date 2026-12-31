import {
	SURFACE_PHYSICS,
	TORQUE_BOTTOM_OUT_RATIO,
	TORQUE_CLEAN_LAND_TOLERANCE_RAD,
	TORQUE_FLIP_AIRTIME_MIN_SEC,
	TORQUE_FLIP_RAD_THRESHOLD,
	TORQUE_GHOST_MAX_SAMPLES,
	TORQUE_GHOST_SAMPLE_STRIDE,
	TORQUE_PARTICLE_POOL_CAP,
	TORQUE_PHYSICS_SUBSTEPS,
	TORQUE_PIXELS_PER_METER,
	TORQUE_POPUP_POOL_CAP,
	TORQUE_ROOF_TIMEOUT_SEC,
	TORQUE_ROOF_UPSIDE_DOWN_RAD,
	TORQUE_SPEED_CAP_PX,
	TORQUE_SUB_DT
} from '#lib/games/torque-trials/game/constants.js';
import { computeTorqueStars } from '#lib/games/torque-trials/game/rules.js';
import { querySurfaceAt } from '#lib/games/torque-trials/game/terrain.js';
import type {
	ChassisState,
	RuntimePlank,
	RuntimeProp,
	RuntimeSeesaw,
	TerrainHit,
	TorqueFrameEvents,
	TorqueHudSnapshot,
	TorqueInputState,
	TorqueMode,
	TorqueParticleSlot,
	TorquePhase,
	TorquePopupSlot,
	TorqueStageDef,
	VehicleId,
	VehicleProfile,
	WheelRuntime
} from '#lib/games/torque-trials/game/types.js';
import { VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

function makeWheel(): WheelRuntime {
	return {
		compression: 0,
		worldX: 0,
		worldY: 0,
		prevWorldX: 0,
		prevWorldY: 0,
		rot: 0,
		prevRot: 0,
		grounded: false,
		surface: 'road',
		slipping: false
	};
}

function createEvents(): TorqueFrameEvents {
	return {
		bottomOut: false,
		compress: false,
		scrape: false,
		bridgeCreak: false,
		bridgeSnap: false,
		seesawClank: false,
		crateSmash: false,
		barrelExplode: false,
		boostPad: false,
		checkpoint: false,
		flipComplete: false,
		airtimeWhoosh: false,
		crashed: false,
		finished: false,
		shakeMag: 0,
		shakeDuration: 0
	};
}

function resetEvents(ev: TorqueFrameEvents): void {
	ev.bottomOut = false;
	ev.compress = false;
	ev.scrape = false;
	ev.bridgeCreak = false;
	ev.bridgeSnap = false;
	ev.seesawClank = false;
	ev.crateSmash = false;
	ev.barrelExplode = false;
	ev.boostPad = false;
	ev.checkpoint = false;
	ev.flipComplete = false;
	ev.airtimeWhoosh = false;
	ev.crashed = false;
	ev.finished = false;
	ev.shakeMag = 0;
	ev.shakeDuration = 0;
}

export class TorqueTrialsSimulation {
	public phase: TorquePhase = 'menu';
	public mode: TorqueMode = 'campaign';
	public stage: TorqueStageDef;
	public vehicleId: VehicleId = 'buggy_mk1';
	public readonly chassis: ChassisState = {
		x: 140,
		y: 350,
		prevX: 140,
		prevY: 350,
		vx: 0,
		vy: 0,
		angle: 0,
		prevAngle: 0,
		angVel: 0,
		wheelSpeed: 0,
		rear: makeWheel(),
		front: makeWheel(),
		airtime: 0,
		airAngleAccum: 0,
		pendingFlips: 0,
		upsideDownTimer: 0,
		boostTimer: 0
	};

	public planks: RuntimePlank[] = [];
	public seesaws: RuntimeSeesaw[] = [];
	public props: RuntimeProp[] = [];
	public readonly particles: TorqueParticleSlot[] = [];
	public readonly popups: TorquePopupSlot[] = [];
	public readonly events: TorqueFrameEvents = createEvents();

	public elapsedSec = 0;
	public flipsLanded = 0;
	public headAngle = 0;
	public headAngVel = 0;
	public landingSquash = 0;
	public airtimeBestSec = 0;
	public starsEarned = 0;
	public usedCheckpoint = false;
	public checkpointX = 140;
	public checkpointY = 350;
	public maxMeters = 0;
	public ghostRecord: Float32Array = new Float32Array(TORQUE_GHOST_MAX_SAMPLES * 3);
	public ghostRecordCount = 0;
	public ghostPlayback: readonly number[] | null = null;

	private tickCounter = 0;
	private particleCursor = 0;
	private popupCursor = 0;
	private phaseBeforePause: TorquePhase = 'playing';
	private wasGrounded = true;
	private airborneWhooshed = false;
	private readonly hitScratch: TerrainHit = {
		hit: false,
		y: 0,
		nx: 0,
		ny: -1,
		surface: 'road',
		bridgePlankIdx: -1,
		seesawIdx: -1,
		seesawArm: 0
	};

	constructor(initialStage: TorqueStageDef) {
		this.stage = initialStage;
		for (let i = 0; i < TORQUE_PARTICLE_POOL_CAP; i += 1) {
			this.particles.push({
				active: false,
				x: 0,
				y: 0,
				vx: 0,
				vy: 0,
				size: 4,
				life: 0,
				maxLife: 0.3,
				kind: 'dust'
			});
		}
		for (let i = 0; i < TORQUE_POPUP_POOL_CAP; i += 1) {
			this.popups.push({
				active: false,
				x: 0,
				y: 0,
				vy: -55,
				text: '',
				color: '#f4f4f1',
				life: 0,
				maxLife: 0.85
			});
		}
		this.loadStage(initialStage, 'campaign', 'buggy_mk1', null, 'menu');
	}

	public getVehicle(): VehicleProfile {
		return VEHICLE_PROFILES[this.vehicleId];
	}

	public loadStage(
		stage: TorqueStageDef,
		mode: TorqueMode,
		vehicleId: VehicleId,
		ghostPlayback: readonly number[] | null,
		startPhase: TorquePhase = 'playing'
	): void {
		this.stage = stage;
		this.mode = mode;
		this.vehicleId = vehicleId;
		this.ghostPlayback = ghostPlayback;
		this.phase = startPhase;

		this.planks = [];
		for (let i = 0; i < stage.bridges.length; i += 1) {
			const br = stage.bridges[i];
			const pw = (br.endX - br.startX) / br.plankCount;
			for (let p = 0; p < br.plankCount; p += 1) {
				this.planks.push({
					x1: br.startX + p * pw,
					x2: br.startX + (p + 1) * pw,
					baseY: br.y,
					y: br.y,
					vy: 0,
					rot: 0,
					rotVel: 0,
					loadTimer: 0,
					breakDelaySec: br.breakDelaySec,
					creaked: false,
					broken: false
				});
			}
		}

		this.seesaws = stage.seesaws.map((s) => ({
			id: s.id,
			pivotX: s.pivotX,
			pivotY: s.pivotY,
			halfLength: s.halfLength,
			maxAngleRad: (s.maxAngleDeg * Math.PI) / 180,
			returnStiffness: s.returnStiffness,
			angle: 0,
			angVel: 0,
			hitStopCooldown: 0
		}));

		this.props = stage.props.map((pr) => ({
			type: pr.type,
			x: pr.x,
			y: pr.y,
			angleRad: ((pr.angleDeg ?? 0) * Math.PI) / 180,
			scale: pr.scale ?? 1,
			active: true,
			triggered: false
		}));

		this.checkpointX = stage.spawn[0];
		this.checkpointY = stage.spawn[1];
		this.usedCheckpoint = false;
		this.elapsedSec = 0;
		this.flipsLanded = 0;
		this.headAngle = 0;
		this.headAngVel = 0;
		this.landingSquash = 0;
		this.airtimeBestSec = 0;
		this.starsEarned = 0;
		this.maxMeters = 0;
		this.tickCounter = 0;
		this.ghostRecordCount = 0;
		this.resetChassisAt(this.checkpointX, this.checkpointY);

		for (let i = 0; i < this.particles.length; i += 1) this.particles[i].active = false;
		for (let i = 0; i < this.popups.length; i += 1) this.popups[i].active = false;
		resetEvents(this.events);
	}

	public respawnAtCheckpoint(): void {
		if (this.phase === 'menu' || this.phase === 'finished') return;
		this.phase = 'playing';
		this.resetChassisAt(this.checkpointX, this.checkpointY);
		// Restore broken planks near or ahead of checkpoint so player is never stranded
		for (let i = 0; i < this.planks.length; i += 1) {
			const p = this.planks[i];
			if (p.x2 >= this.checkpointX - 60) {
				p.y = p.baseY;
				p.vy = 0;
				p.rot = 0;
				p.rotVel = 0;
				p.loadTimer = 0;
				p.creaked = false;
				p.broken = false;
			}
		}
	}

	private resetChassisAt(x: number, y: number): void {
		const c = this.chassis;
		const veh = this.getVehicle();
		c.x = x;
		c.y = y;
		c.prevX = x;
		c.prevY = y;
		c.vx = 0;
		c.vy = 0;
		c.angle = 0;
		c.prevAngle = 0;
		c.angVel = 0;
		this.headAngle = 0;
		this.headAngVel = 0;
		this.landingSquash = 0;
		c.wheelSpeed = 0;
		c.airtime = 0;
		c.airAngleAccum = 0;
		c.pendingFlips = 0;
		c.upsideDownTimer = 0;
		c.boostTimer = 0;
		c.rear = makeWheel();
		c.front = makeWheel();
		this.wasGrounded = true;
		this.airborneWhooshed = false;
		// Snap chassis down to static suspension equilibrium so spawns never trampoline-launch
		querySurfaceAt(
			x,
			y,
			this.stage.terrain,
			this.planks,
			this.seesaws,
			this.props,
			this.hitScratch
		);
		if (this.hitScratch.hit) {
			const eqComp = clamp(
				(veh.mass * this.stage.gravity) / (2 * Math.max(1, veh.springStiffness)),
				0,
				veh.suspensionMaxTravel * 0.55
			);
			const targetY =
				this.hitScratch.y - veh.wheelMountY - veh.suspensionRestLength - veh.wheelRadius + eqComp;
			if (Math.abs(targetY - y) < 80) {
				c.y = targetY;
				c.prevY = targetY;
			}
			c.rear.compression = eqComp;
			c.front.compression = eqComp;
		}
		this.syncWheelTransforms(veh);
		this.capturePrevPose();
	}

	private capturePrevPose(): void {
		const c = this.chassis;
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

	public setPaused(paused: boolean): void {
		if (paused && this.phase === 'playing') {
			this.phaseBeforePause = this.phase;
			this.phase = 'paused';
		} else if (!paused && this.phase === 'paused') {
			this.phase = this.phaseBeforePause;
		}
	}

	public step(input: TorqueInputState, dt: number): TorqueFrameEvents {
		resetEvents(this.events);
		if (this.phase === 'paused' || this.phase === 'menu' || this.phase === 'finished') {
			return this.events;
		}
		if (this.phase === 'crashed') {
			this.stepFx(dt);
			return this.events;
		}

		const veh = this.getVehicle();
		this.capturePrevPose();
		this.elapsedSec += dt;
		const subDt = TORQUE_SUB_DT;
		for (let s = 0; s < TORQUE_PHYSICS_SUBSTEPS; s += 1) {
			this.stepSubstep(veh, input, subDt);
			if (this.phase !== 'playing') break;
		}

		const meters = Math.max(0, Math.floor((this.chassis.x - this.stage.spawn[0]) / 24));
		if (meters > this.maxMeters) this.maxMeters = meters;

		if (
			this.phase === 'playing' &&
			this.tickCounter % TORQUE_GHOST_SAMPLE_STRIDE === 0 &&
			this.ghostRecordCount < TORQUE_GHOST_MAX_SAMPLES
		) {
			const base = this.ghostRecordCount * 3;
			this.ghostRecord[base] = this.chassis.x;
			this.ghostRecord[base + 1] = this.chassis.y;
			this.ghostRecord[base + 2] = this.chassis.angle;
			this.ghostRecordCount += 1;
		}
		this.tickCounter += 1;
		this.stepFx(dt);
		return this.events;
	}

	private syncWheelTransforms(veh: VehicleProfile): void {
		const c = this.chassis;
		const cos = Math.cos(c.angle);
		const sin = Math.sin(c.angle);
		const rearDrop = veh.wheelMountY + veh.suspensionRestLength - c.rear.compression;
		const frontDrop = veh.wheelMountY + veh.suspensionRestLength - c.front.compression;
		c.rear.worldX = c.x - cos * veh.wheelBaseHalf - sin * rearDrop;
		c.rear.worldY = c.y - sin * veh.wheelBaseHalf + cos * rearDrop;
		c.front.worldX = c.x + cos * veh.wheelBaseHalf - sin * frontDrop;
		c.front.worldY = c.y + sin * veh.wheelBaseHalf + cos * frontDrop;
	}

	private stepSubstep(veh: VehicleProfile, input: TorqueInputState, subDt: number): void {
		const c = this.chassis;
		if (c.boostTimer > 0) c.boostTimer = Math.max(0, c.boostTimer - subDt);

		// Gravity
		c.vy += this.stage.gravity * subDt;

		const rearGroundSlope = this.solveWheel(veh, c.rear, -veh.wheelBaseHalf, input, subDt);
		const frontGroundSlope = this.solveWheel(veh, c.front, veh.wheelBaseHalf, input, subDt);
		const groundedCount = (c.rear.grounded ? 1 : 0) + (c.front.grounded ? 1 : 0);

		if (groundedCount === 0) {
			const airBack = input.gas ? -veh.airPitchBackTorque * 0.2 : 0;
			const airFwd = input.brake ? veh.airPitchForwardTorque * 0.22 : 0;
			c.angVel += ((airBack + airFwd) / veh.momentOfInertia) * subDt;
			c.airtime += subDt;
			c.airAngleAccum += c.angVel * subDt;
			if (c.airtime > this.airtimeBestSec) this.airtimeBestSec = c.airtime;
			if (c.airtime > 0.55 && !this.airborneWhooshed) {
				this.airborneWhooshed = true;
				this.events.airtimeWhoosh = true;
			}
			const absFlips = Math.floor(Math.abs(c.airAngleAccum) / TORQUE_FLIP_RAD_THRESHOLD);
			if (absFlips > c.pendingFlips) {
				c.pendingFlips = absFlips;
			}
			c.upsideDownTimer = 0;
		} else {
			const avgSlope =
				rearGroundSlope !== null && frontGroundSlope !== null
					? (rearGroundSlope + frontGroundSlope) * 0.5
					: (rearGroundSlope ?? frontGroundSlope ?? 0);
			if (!this.wasGrounded && c.airtime >= TORQUE_FLIP_AIRTIME_MIN_SEC && c.pendingFlips > 0) {
				const normDiff = Math.abs(
					Math.atan2(Math.sin(c.angle - avgSlope), Math.cos(c.angle - avgSlope))
				);
				if (normDiff <= TORQUE_CLEAN_LAND_TOLERANCE_RAD) {
					this.flipsLanded += c.pendingFlips;
					this.events.flipComplete = true;
					this.spawnPopup(
						c.x,
						c.y - 52,
						c.pendingFlips > 1 ? `${c.pendingFlips}× FLIP!` : 'FLIP!',
						'#d4ab4e'
					);
				}
			}
			// Gentle chassis alignment when both wheels are grounded so vehicles climb hills planted
			if (groundedCount === 2) {
				const slopeErr = Math.atan2(Math.sin(avgSlope - c.angle), Math.cos(avgSlope - c.angle));
				if (Math.abs(slopeErr) < 0.85) {
					c.angVel += slopeErr * 28 * subDt;
				}
			}
			c.airtime = 0;
			c.airAngleAccum = 0;
			c.pendingFlips = 0;
			this.airborneWhooshed = false;
		}
		this.wasGrounded = groundedCount > 0;

		// Apply rolling drag ONCE per substep (averaged across grounded wheels) instead of twice!
		if (groundedCount > 0) {
			let dragRate = 0;
			if (c.rear.grounded) dragRate += SURFACE_PHYSICS[c.rear.surface].rollingDrag;
			if (c.front.grounded) dragRate += SURFACE_PHYSICS[c.front.surface].rollingDrag;
			dragRate /= groundedCount;
			const coastBoost = !input.gas && !input.brake ? 1.35 : 1.0;
			c.vx *= Math.max(0, 1 - dragRate * coastBoost * subDt);
		} else {
			c.vx *= Math.max(0, 1 - 0.1 * subDt);
		}

		// Angular damping + speed clamping for rock-solid high-speed feel
		c.angVel *= Math.pow(
			groundedCount > 0 ? veh.angularDamping * 0.96 : veh.angularDamping,
			subDt * 60
		);
		c.angVel = clamp(c.angVel, -7.2, 7.2);
		c.vx = clamp(c.vx, -360, TORQUE_SPEED_CAP_PX);
		c.vy = clamp(c.vy, -1050, 1050);

		c.x = Math.max(48, c.x + c.vx * subDt);
		c.y += c.vy * subDt;
		c.angle += c.angVel * subDt;

		// Spring-damped driver helmet bobble reacts to acceleration & landings
		const accelImpulse = (input.gas ? -1.4 : 0) + (input.brake ? 1.2 : 0) - c.angVel * 0.35;
		this.headAngVel += (-this.headAngle * 42 - this.headAngVel * 7.5 + accelImpulse * 4.5) * subDt;
		this.headAngle = clamp(this.headAngle + this.headAngVel * subDt, -0.55, 0.55);
		if (this.landingSquash > 0) this.landingSquash = Math.max(0, this.landingSquash - subDt * 4.2);

		const wheelDelta = (c.vx / veh.wheelRadius) * subDt;
		c.rear.rot += wheelDelta;
		c.front.rot += wheelDelta;
		c.wheelSpeed = c.vx / veh.wheelRadius;

		this.syncWheelTransforms(veh);
		this.stepBridges(subDt);
		this.stepSeesaws(subDt);
		this.stepProps(veh, subDt);
		this.checkFailAndFinish(veh, subDt);
	}

	private solveWheel(
		veh: VehicleProfile,
		wheel: WheelRuntime,
		localMountX: number,
		input: TorqueInputState,
		subDt: number
	): number | null {
		const c = this.chassis;
		const cos = Math.cos(c.angle);
		const sin = Math.sin(c.angle);
		const mountX = c.x + cos * localMountX - sin * veh.wheelMountY;
		const mountY = c.y + sin * localMountX + cos * veh.wheelMountY;
		const maxDist = veh.suspensionRestLength + veh.wheelRadius;

		querySurfaceAt(
			mountX,
			mountY,
			this.stage.terrain,
			this.planks,
			this.seesaws,
			this.props,
			this.hitScratch
		);
		wheel.slipping = false;
		if (!this.hitScratch.hit) {
			wheel.grounded = false;
			wheel.compression = Math.max(0, wheel.compression - 140 * subDt);
			return null;
		}
		const dist = this.hitScratch.y - mountY;
		if (dist > maxDist) {
			wheel.grounded = false;
			wheel.compression = Math.max(0, wheel.compression - 140 * subDt);
			return null;
		}

		wheel.grounded = true;
		wheel.surface = this.hitScratch.surface;
		const compression = clamp(
			veh.suspensionRestLength - (dist - veh.wheelRadius),
			0,
			veh.suspensionMaxTravel
		);
		const prevComp = wheel.compression;
		wheel.compression = compression;

		const rx = mountX - c.x;
		const ry = mountY - c.y;
		const pointVx = c.vx - c.angVel * ry;
		const pointVy = c.vy + c.angVel * rx;
		const vComp = -(pointVx * this.hitScratch.nx + pointVy * this.hitScratch.ny);

		const springF = clamp(
			veh.springStiffness * compression + veh.springDamping * vComp,
			0,
			veh.mass * 3200
		);
		const fx = this.hitScratch.nx * springF;
		const fy = this.hitScratch.ny * springF;
		c.vx += (fx / veh.mass) * subDt;
		c.vy += (fy / veh.mass) * subDt;
		c.angVel += ((rx * fy - ry * fx) / (veh.momentOfInertia * 0.85)) * subDt;

		if (compression > prevComp + 2.2 && vComp > 120) this.events.compress = true;
		if (compression >= veh.suspensionMaxTravel * TORQUE_BOTTOM_OUT_RATIO) {
			const pen = dist < veh.wheelRadius ? veh.wheelRadius - dist : 0;
			if (pen > 0) c.y -= pen * 0.6;
			if (c.vy > 180) {
				this.landingSquash = clamp(c.vy / 720, 0.12, 0.45);
				c.vy *= 0.25;
				this.events.bottomOut = true;
				this.events.shakeMag = Math.max(this.events.shakeMag, 4.5);
				this.events.shakeDuration = Math.max(this.events.shakeDuration, 0.14);
				this.spawnParticle(mountX, this.hitScratch.y - 2, -60, -110, 4, 'spark');
			}
		}

		// Bridge & Seesaw reaction (fast crossings still crack & snap timber behind the rig)
		if (this.hitScratch.bridgePlankIdx >= 0) {
			const plank = this.planks[this.hitScratch.bridgePlankIdx];
			plank.loadTimer += subDt;
			const creakAt = Math.min(0.08, plank.breakDelaySec * 0.2);
			if (!plank.creaked && plank.loadTimer >= creakAt) {
				plank.creaked = true;
				this.events.bridgeCreak = true;
			}
			if (!plank.broken && plank.loadTimer >= plank.breakDelaySec) {
				plank.broken = true;
				plank.vy = 20;
				plank.rotVel = localMountX > 0 ? 1.8 : -1.8;
				this.events.bridgeSnap = true;
			}
		}
		if (this.hitScratch.seesawIdx >= 0) {
			const ss = this.seesaws[this.hitScratch.seesawIdx];
			ss.angVel += this.hitScratch.seesawArm * springF * 0.00018 * subDt;
		}

		// Punchy Hill Climb drive/brake forces (strong low/mid pull, smooth top-end roll-off)
		const surf = SURFACE_PHYSICS[wheel.surface];
		const tx = -this.hitScratch.ny;
		const ty = this.hitScratch.nx;
		const isDriven = veh.driveType === 'AWD' || localMountX < 0;
		const throttle = (input.gas ? 1 : 0) - (input.brake ? 1 : 0);
		if (isDriven && throttle !== 0) {
			const maxFwdSpeed = veh.maxForwardSpeed;
			const baseAccel =
				((throttle > 0 ? veh.engineTorque : veh.brakeTorque) / veh.wheelRadius) *
				(veh.driveType === 'AWD' ? 8.2 : 12.6);
			const grip = surf.friction * veh.gripMultiplier;
			const speedAlong = c.vx * tx + c.vy * ty;
			let driveAccel: number;
			if (throttle > 0) {
				const ratio = clamp(Math.max(0, speedAlong) / Math.max(1, maxFwdSpeed), 0, 1);
				const taper =
					ratio <= 0.55 ? 1.0 : clamp(1 - Math.pow((ratio - 0.55) / 0.45, 1.35), 0.06, 1);
				driveAccel = baseAccel * grip * taper;
				// Subtle launch squat / wheelie lift for authentic Hill Climb feel
				c.angVel -= (localMountX < 0 ? 0.36 : 0.14) * subDt;
			} else if (speedAlong > 24) {
				driveAccel = -baseAccel * 1.48 * grip;
				c.angVel += 0.48 * subDt;
			} else {
				const revTaper = clamp(1 - Math.max(0, -speedAlong) / 310, 0, 1);
				driveAccel = -baseAccel * 0.78 * grip * revTaper;
				c.angVel += 0.28 * subDt;
			}
			c.vx += ((tx * driveAccel) / veh.mass) * subDt;
			c.vy += ((ty * driveAccel) / veh.mass) * subDt;
			if (Math.abs(c.vx) > 40 && surf.friction < 0.78) wheel.slipping = true;
			if (Math.abs(c.vx) > 75 && Math.floor(this.elapsedSec * 60) % 4 === 0) {
				this.spawnParticle(mountX - tx * 16, this.hitScratch.y - 4, -tx * 65, -40, 8, 'dust');
			}
		}
		if (surf.boostImpulse > 0 && c.boostTimer <= 0) {
			c.vx = Math.min(TORQUE_SPEED_CAP_PX, Math.max(c.vx + tx * surf.boostImpulse, 640));
			c.vy += ty * surf.boostImpulse * 0.35;
			c.boostTimer = 0.52;
			this.events.boostPad = true;
			this.spawnParticle(mountX - tx * 24, this.hitScratch.y - 8, -tx * 140, -10, 12, 'flame');
		}
		return Math.atan2(ty, tx);
	}

	private stepBridges(subDt: number): void {
		for (let i = 0; i < this.planks.length; i += 1) {
			const p = this.planks[i];
			if (!p.broken) {
				if (p.creaked) {
					p.loadTimer += subDt;
					if (p.loadTimer >= p.breakDelaySec) {
						p.broken = true;
						p.vy = 20;
						p.rotVel = 1.6;
						this.events.bridgeSnap = true;
					}
				}
				continue;
			}
			p.vy += this.stage.gravity * 0.85 * subDt;
			p.y += p.vy * subDt;
			p.rot += p.rotVel * subDt;
		}
	}

	private stepSeesaws(subDt: number): void {
		for (let i = 0; i < this.seesaws.length; i += 1) {
			const s = this.seesaws[i];
			if (s.hitStopCooldown > 0) s.hitStopCooldown = Math.max(0, s.hitStopCooldown - subDt);
			s.angVel += -s.angle * s.returnStiffness * subDt;
			s.angVel *= Math.pow(0.28, subDt);
			s.angle += s.angVel * subDt;
			if (s.angle > s.maxAngleRad) {
				s.angle = s.maxAngleRad;
				if (Math.abs(s.angVel) > 0.3 && s.hitStopCooldown <= 0) {
					s.hitStopCooldown = 0.25;
					this.events.seesawClank = true;
				}
				s.angVel = 0;
			} else if (s.angle < -s.maxAngleRad) {
				s.angle = -s.maxAngleRad;
				if (Math.abs(s.angVel) > 0.3 && s.hitStopCooldown <= 0) {
					s.hitStopCooldown = 0.25;
					this.events.seesawClank = true;
				}
				s.angVel = 0;
			}
		}
	}

	private stepProps(veh: VehicleProfile, _subDt: number): void {
		void _subDt;
		const c = this.chassis;
		for (let i = 0; i < this.props.length; i += 1) {
			const pr = this.props[i];
			if (!pr.active) continue;
			const dx = c.x - pr.x;
			const dy = c.y - pr.y;
			const r2 = dx * dx + dy * dy;
			if (pr.type === 'checkpoint' && !pr.triggered && Math.abs(dx) < 38 && Math.abs(dy) < 140) {
				pr.triggered = true;
				this.usedCheckpoint = true;
				this.checkpointX = pr.x;
				this.checkpointY = pr.y - veh.wheelMountY - veh.suspensionRestLength - veh.wheelRadius;
				this.events.checkpoint = true;
				this.spawnPopup(pr.x, pr.y - 80, 'CHECKPOINT', '#62b38a');
			} else if (pr.type === 'crate' && r2 < 52 * 52) {
				pr.active = false;
				c.vx *= 0.88;
				this.events.crateSmash = true;
				for (let k = 0; k < 6; k += 1) {
					this.spawnParticle(pr.x, pr.y, (k - 2.5) * 60, -140 - k * 14, 6, 'spark');
				}
			} else if (pr.type === 'barrel' && r2 < 54 * 54) {
				pr.active = false;
				c.vy = Math.min(c.vy, -360);
				c.vx += dx >= 0 ? 190 : -190;
				c.angVel += 4.2;
				this.events.barrelExplode = true;
				this.events.shakeMag = 9;
				this.events.shakeDuration = 0.28;
				this.spawnParticle(pr.x, pr.y, 0, 0, 46, 'ring');
				this.spawnPopup(pr.x, pr.y - 46, 'BOOM!', '#e05a55');
			}
		}
	}

	private checkFailAndFinish(veh: VehicleProfile, subDt: number): void {
		const c = this.chassis;
		if (c.y > 760) {
			this.phase = 'crashed';
			this.events.crashed = true;
			return;
		}
		// Driver helmet roof-impact sensor
		const cos = Math.cos(c.angle);
		const sin = Math.sin(c.angle);
		const hx = c.x + cos * veh.helmetOffset[0] - sin * veh.helmetOffset[1];
		const hy = c.y + sin * veh.helmetOffset[0] + cos * veh.helmetOffset[1];
		querySurfaceAt(
			hx,
			hy,
			this.stage.terrain,
			this.planks,
			this.seesaws,
			this.props,
			this.hitScratch
		);
		const normAngle = Math.abs(Math.atan2(Math.sin(c.angle), Math.cos(c.angle)));
		if (this.hitScratch.hit && hy + 14 >= this.hitScratch.y && normAngle > 1.6) {
			this.phase = 'crashed';
			this.events.crashed = true;
			this.events.shakeMag = 8;
			this.events.shakeDuration = 0.24;
			this.spawnParticle(hx, hy, 0, -90, 12, 'spark');
			return;
		}
		if (normAngle > TORQUE_ROOF_UPSIDE_DOWN_RAD && Math.hypot(c.vx, c.vy) < 85) {
			c.upsideDownTimer += subDt;
			if (c.upsideDownTimer > TORQUE_ROOF_TIMEOUT_SEC) {
				this.phase = 'crashed';
				this.events.crashed = true;
				return;
			}
		} else {
			c.upsideDownTimer = 0;
		}

		if (c.x >= this.stage.finishX) {
			this.phase = 'finished';
			this.starsEarned = computeTorqueStars(
				this.elapsedSec,
				this.stage.parTimeSec,
				this.stage.goldTimeSec,
				this.usedCheckpoint,
				this.flipsLanded
			);
			this.events.finished = true;
		}
	}

	private spawnParticle(
		x: number,
		y: number,
		vx: number,
		vy: number,
		size: number,
		kind: TorqueParticleSlot['kind']
	): void {
		const p = this.particles[this.particleCursor];
		this.particleCursor = (this.particleCursor + 1) % this.particles.length;
		p.active = true;
		p.x = x;
		p.y = y;
		p.vx = vx;
		p.vy = vy;
		p.size = size;
		p.kind = kind;
		p.life = kind === 'ring' ? 0.42 : 0.34;
		p.maxLife = p.life;
	}

	private spawnPopup(x: number, y: number, text: string, color: string): void {
		const pop = this.popups[this.popupCursor];
		this.popupCursor = (this.popupCursor + 1) % this.popups.length;
		pop.active = true;
		pop.x = x;
		pop.y = y;
		pop.vy = -60;
		pop.text = text;
		pop.color = color;
		pop.life = 0.85;
		pop.maxLife = 0.85;
	}

	private stepFx(dt: number): void {
		for (let i = 0; i < this.particles.length; i += 1) {
			const p = this.particles[i];
			if (!p.active) continue;
			p.life -= dt;
			if (p.life <= 0) {
				p.active = false;
				continue;
			}
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			if (p.kind === 'spark') p.vy += 380 * dt;
		}
		for (let i = 0; i < this.popups.length; i += 1) {
			const pop = this.popups[i];
			if (!pop.active) continue;
			pop.life -= dt;
			if (pop.life <= 0) {
				pop.active = false;
				continue;
			}
			pop.y += pop.vy * dt;
		}
	}

	public getGhostArray(): number[] {
		const out: number[] = [];
		const len = this.ghostRecordCount * 3;
		for (let i = 0; i < len; i += 1) out.push(Math.round(this.ghostRecord[i] * 100) / 100);
		return out;
	}

	public getSnapshot(): TorqueHudSnapshot {
		const progress = Math.min(
			100,
			Math.max(
				0,
				Math.round(
					((this.chassis.x - this.stage.spawn[0]) /
						Math.max(1, this.stage.finishX - this.stage.spawn[0])) *
						100
				)
			)
		);
		const veh = this.getVehicle();
		const rpmRatio = clamp(
			Math.abs(this.chassis.wheelSpeed) / Math.max(1, veh.maxWheelAngularSpeed),
			0,
			1
		);
		return {
			phase: this.phase,
			mode: this.mode,
			stageIndex: this.stage.index,
			stageTitle: this.stage.title,
			difficulty: this.stage.difficulty,
			bgmKey: this.stage.bgmKey,
			progressPct: progress,
			meters: this.maxMeters,
			elapsedSec: this.elapsedSec,
			parTimeSec: this.stage.parTimeSec,
			goldTimeSec: this.stage.goldTimeSec,
			speedKmh: Math.round((Math.abs(this.chassis.vx) / TORQUE_PIXELS_PER_METER) * 3.6),
			rpmRatio,
			skidding: this.chassis.rear.slipping || this.chassis.front.slipping,
			flipsLanded: this.flipsLanded,
			airtimeBestSec: this.airtimeBestSec,
			starsEarned: this.starsEarned,
			usedCheckpoint: this.usedCheckpoint,
			selectedVehicleId: this.vehicleId
		};
	}
}
