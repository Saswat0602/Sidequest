import {
	SURFACE_PHYSICS,
	TORQUE_BOTTOM_OUT_RATIO,
	TORQUE_CLEAN_LAND_TOLERANCE_RAD,
	TORQUE_ECO_FUEL_BONUS,
	TORQUE_FLIP_AIRTIME_MIN_SEC,
	TORQUE_FLIP_RAD_THRESHOLD,
	TORQUE_FUEL_CAN_REFILL,
	TORQUE_GHOST_MAX_SAMPLES,
	TORQUE_GHOST_SAMPLE_STRIDE,
	TORQUE_IDLE_FUEL_DRAIN_RATIO,
	TORQUE_LOW_FUEL_RATIO,
	TORQUE_OUT_OF_FUEL_STOP_SEC,
	TORQUE_PHYSICS_SUBSTEPS,
	TORQUE_PIXELS_PER_METER,
	TORQUE_ROOF_TIMEOUT_SEC,
	TORQUE_ROOF_UPSIDE_DOWN_RAD,
	TORQUE_SPEED_CAP_PX,
	TORQUE_SUB_DT,
	TORQUE_TURBO_SPEED_MULT,
	TORQUE_TURBO_TORQUE_MULT
} from '#lib/games/torque-trials/game/constants.js';
import {
	advanceEndlessStream,
	initEndlessStreamState,
	type EndlessStreamState
} from '#lib/games/torque-trials/game/endless-stream.js';
import {
	stepPickups,
	toRuntimePickup,
	type PickupCollectResult
} from '#lib/games/torque-trials/game/pickups.js';
import { computeTorqueStars } from '#lib/games/torque-trials/game/rules.js';
import {
	clamp,
	createEvents,
	makeWheel,
	resetEvents,
	surfaceParticleKind,
	TorqueFxPools
} from '#lib/games/torque-trials/game/sim-helpers.js';
import {
	TorqueStuntTracker,
	type StuntLandingResult
} from '#lib/games/torque-trials/game/stunts.js';
import { querySurfaceAt } from '#lib/games/torque-trials/game/terrain.js';
import type {
	ChassisState,
	RuntimePickup,
	RuntimePlank,
	RuntimeProp,
	RuntimeSeesaw,
	TerrainHit,
	TerrainPoint,
	TorqueBiomeId,
	TorqueFrameEvents,
	TorqueHudSnapshot,
	TorqueInputState,
	TorqueMode,
	TorqueParticleSlot,
	TorquePhase,
	TorquePopupSlot,
	TorquePowerupKind,
	TorqueStageDef,
	TorqueVehicleUpgrades,
	VehicleId,
	VehicleProfile,
	WheelRuntime
} from '#lib/games/torque-trials/game/types.js';
import {
	computeEffectiveVehicle,
	computePowerupDuration,
	createDefaultVehicleUpgrades
} from '#lib/games/torque-trials/game/upgrades.js';
import {
	getFrontWheelRadius,
	getRearWheelRadius,
	VEHICLE_PROFILES
} from '#lib/games/torque-trials/game/vehicles.js';

export class TorqueTrialsSimulation {
	public phase: TorquePhase = 'menu';
	public mode: TorqueMode = 'campaign';
	public stage: TorqueStageDef;
	public vehicleId: VehicleId = 'buggy_mk1';
	public upgrades: TorqueVehicleUpgrades = createDefaultVehicleUpgrades();
	public activeBiome: TorqueBiomeId = 'countryside';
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
	public pickups: RuntimePickup[] = [];
	public activeTerrain: TerrainPoint[] = [];
	public readonly fx = new TorqueFxPools();
	public readonly particles: TorqueParticleSlot[];
	public readonly popups: TorquePopupSlot[];
	public readonly events: TorqueFrameEvents = createEvents();
	public readonly stunts = new TorqueStuntTracker();
	public readonly powerups = { turbo: 0, magnet: 0, shield: 0, eco_fuel: 0 };

	public elapsedSec = 0;
	public fuel = 100;
	public headAngle = 0;
	public headAngVel = 0;
	public landingSquash = 0;
	public airtimeBestSec = 0;
	public starsEarned = 0;
	public usedCheckpoint = false;
	public checkpointX = 140;
	public checkpointY = 350;
	public maxMeters = 0;
	public bestDistanceTarget = 0;
	public ghostRecord: Float32Array = new Float32Array(TORQUE_GHOST_MAX_SAMPLES * 3);
	public ghostRecordCount = 0;
	public ghostPlayback: readonly number[] | null = null;

	private effectiveVeh: VehicleProfile = VEHICLE_PROFILES.buggy_mk1;
	private tickCounter = 0;
	private phaseBeforePause: TorquePhase = 'playing';
	private wasGrounded = true;
	private airborneWhooshed = false;
	private lowFuelWarned = false;
	private emptyStopTimer = 0;
	private activeGravity = 980;
	private activeFuelDrainFactor = 1.0;
	private endlessStream: EndlessStreamState = initEndlessStreamState('tt_endless_1', []);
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
	private readonly pickupScratch: PickupCollectResult = {
		coinsGained: 0,
		coinsCount: 0,
		fuelRefilled: false,
		powerupPicked: null,
		lastPickupX: 0,
		lastPickupY: 0,
		lastCoinValue: 0
	};
	private readonly stuntScratch: StuntLandingResult = {
		coins: 0,
		label: null,
		color: '#d4ab4e',
		isFlip: false,
		isMilestone: false,
		isBestDistance: false
	};

	constructor(initialStage: TorqueStageDef) {
		this.stage = initialStage;
		this.particles = this.fx.particles;
		this.popups = this.fx.popups;
		this.loadStage(initialStage, 'campaign', 'buggy_mk1', null, 'menu');
	}

	public get flipsLanded(): number {
		return this.stunts.flipsLanded;
	}

	public getVehicle(): VehicleProfile {
		return this.effectiveVeh;
	}

	public loadStage(
		stage: TorqueStageDef,
		mode: TorqueMode,
		vehicleId: VehicleId,
		ghostPlayback: readonly number[] | null,
		startPhase: TorquePhase = 'playing',
		upgrades: TorqueVehicleUpgrades = createDefaultVehicleUpgrades(),
		priorBestMeters = 0
	): void {
		this.stage = stage;
		this.mode = mode;
		this.vehicleId = vehicleId;
		this.upgrades = upgrades;
		this.effectiveVeh = computeEffectiveVehicle(VEHICLE_PROFILES[vehicleId], upgrades);
		this.activeBiome = stage.biome ?? 'countryside';
		this.activeGravity = stage.gravity;
		this.activeFuelDrainFactor = stage.fuelDrainFactor ?? 1.0;
		this.activeTerrain = stage.terrain.slice();
		this.endlessStream = initEndlessStreamState(stage.stageId, this.activeTerrain);
		this.ghostPlayback = ghostPlayback;
		this.phase = startPhase;
		this.bestDistanceTarget = Math.max(0, Math.floor(priorBestMeters));

		this.initPlanks(stage);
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
		this.pickups = stage.pickups ? stage.pickups.map(toRuntimePickup) : [];

		this.checkpointX = stage.spawn[0];
		this.checkpointY = stage.spawn[1];
		this.usedCheckpoint = false;
		this.elapsedSec = 0;
		this.fuel = 100;
		this.lowFuelWarned = false;
		this.emptyStopTimer = 0;
		this.powerups.turbo = 0;
		this.powerups.magnet = 0;
		this.powerups.shield = 0;
		this.powerups.eco_fuel = 0;
		this.stunts.reset(mode === 'endless' ? this.bestDistanceTarget : 0);
		this.airtimeBestSec = 0;
		this.starsEarned = 0;
		this.maxMeters = 0;
		this.tickCounter = 0;
		this.ghostRecordCount = 0;
		this.resetChassisAt(this.checkpointX, this.checkpointY);
		this.fx.clear();
		resetEvents(this.events);
	}

	private initPlanks(stage: TorqueStageDef): void {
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
	}

	public respawnAtCheckpoint(): void {
		if (this.phase === 'menu' || this.phase === 'finished') return;
		this.phase = 'playing';
		this.fuel = Math.max(this.fuel, 65);
		this.emptyStopTimer = 0;
		this.powerups.turbo = 0;
		this.powerups.magnet = 0;
		this.powerups.shield = 0;
		this.powerups.eco_fuel = 0;
		this.resetChassisAt(this.checkpointX, this.checkpointY);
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
		const veh = this.effectiveVeh;
		c.x = x;
		c.y = y;
		c.prevX = x;
		c.prevY = y;
		c.vx = 0;
		c.vy = 0;
		c.angle = 0;
		c.prevAngle = 0;
		c.angVel = 0;
		c.wheelSpeed = 0;
		c.airtime = 0;
		c.airAngleAccum = 0;
		c.pendingFlips = 0;
		c.upsideDownTimer = 0;
		c.boostTimer = 0;
		this.headAngle = 0;
		this.headAngVel = 0;
		this.landingSquash = 0;
		this.stunts.neckDanger = false;
		c.rear = makeWheel();
		c.front = makeWheel();
		this.wasGrounded = true;
		this.airborneWhooshed = false;
		querySurfaceAt(
			x,
			y,
			this.activeTerrain,
			this.planks,
			this.seesaws,
			this.props,
			this.hitScratch
		);
		if (this.hitScratch.hit) {
			const eqComp = clamp(
				(veh.mass * this.activeGravity) / (2 * Math.max(1, veh.springStiffness)),
				0,
				veh.suspensionMaxTravel * 0.55
			);
			const rearR = getRearWheelRadius(veh);
			const frontR = getFrontWheelRadius(veh);
			const avgR = (rearR + frontR) * 0.5;
			const targetY =
				this.hitScratch.y - veh.wheelMountY - veh.suspensionRestLength - avgR + eqComp;
			if (Math.abs(targetY - y) < 80) {
				c.y = targetY;
				c.prevY = targetY;
			}
			const pitchEq = clamp((frontR - rearR) / Math.max(1, 2 * veh.wheelBaseHalf), -0.38, 0.38);
			c.angle = pitchEq;
			c.prevAngle = pitchEq;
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
		if (this.phase === 'crashed' || this.phase === 'out_of_fuel') {
			this.fx.step(dt);
			return this.events;
		}

		const veh = this.effectiveVeh;
		this.capturePrevPose();
		this.elapsedSec += dt;
		this.stepPowerupsAndFuel(veh, input, dt);

		const driveInput: TorqueInputState = this.fuel > 0 ? input : { gas: false, brake: false };
		for (let s = 0; s < TORQUE_PHYSICS_SUBSTEPS; s += 1) {
			this.stepSubstep(veh, driveInput, TORQUE_SUB_DT);
			if (this.phase !== 'playing') break;
		}

		this.stepPickupsAndMilestones(dt);
		if (this.mode === 'endless') {
			const res = advanceEndlessStream({
				stream: this.endlessStream,
				chassisX: this.chassis.x,
				maxMeters: this.maxMeters,
				currentBiome: this.activeBiome,
				terrain: this.activeTerrain,
				seesaws: this.seesaws,
				props: this.props,
				pickups: this.pickups
			});
			if (res.biomeChangedTo && res.gravity !== null && res.fuelDrainFactor !== null) {
				this.activeBiome = res.biomeChangedTo;
				this.activeGravity = res.gravity;
				this.activeFuelDrainFactor = res.fuelDrainFactor;
				if (res.biomeLabel) {
					this.fx.spawnPopup(
						this.chassis.x,
						this.chassis.y - 82,
						res.biomeLabel.toUpperCase(),
						'#e8cb80'
					);
				}
			}
		}
		this.recordGhostTick();
		this.tickCounter += 1;
		this.fx.step(dt);
		return this.events;
	}

	private stepPowerupsAndFuel(veh: VehicleProfile, input: TorqueInputState, dt: number): void {
		if (this.powerups.turbo > 0) this.powerups.turbo = Math.max(0, this.powerups.turbo - dt);
		if (this.powerups.magnet > 0) this.powerups.magnet = Math.max(0, this.powerups.magnet - dt);
		if (this.powerups.shield > 0) this.powerups.shield = Math.max(0, this.powerups.shield - dt);
		if (this.powerups.eco_fuel > 0) {
			this.powerups.eco_fuel = Math.max(0, this.powerups.eco_fuel - dt);
		}
		// Only consume fuel on courses that ship Fuel Cans (preserves pure physics test stages)
		const hasFuelPickups = this.pickups.length > 0;
		if (!hasFuelPickups || this.powerups.turbo > 0 || this.powerups.eco_fuel > 0) return;

		const factor = this.activeFuelDrainFactor;
		const throttleMult = input.gas || input.brake ? 1.0 : TORQUE_IDLE_FUEL_DRAIN_RATIO;
		const drainPct =
			((veh.fuelDrainPerSec * factor * throttleMult) / Math.max(1, veh.fuelCapacity / 100)) * dt;
		this.fuel = Math.max(0, this.fuel - drainPct);
		if (this.fuel <= TORQUE_LOW_FUEL_RATIO * 100 && !this.lowFuelWarned) {
			this.lowFuelWarned = true;
			this.events.lowFuel = true;
		} else if (this.fuel > TORQUE_LOW_FUEL_RATIO * 100 + 5) {
			this.lowFuelWarned = false;
		}
	}

	private stepPickupsAndMilestones(dt: number): void {
		const c = this.chassis;
		if (this.pickups.length > 0) {
			stepPickups(this.pickups, c.x, c.y, this.powerups.magnet > 0, dt, this.pickupScratch);
			if (this.pickupScratch.coinsGained > 0) {
				this.stunts.addPickupCoins(this.pickupScratch.coinsGained);
				this.events.coinCollected = true;
				this.events.coinValue = this.pickupScratch.lastCoinValue;
				this.fx.spawnPopup(
					this.pickupScratch.lastPickupX,
					this.pickupScratch.lastPickupY - 12,
					`+${this.pickupScratch.lastCoinValue}`,
					'#e8cb80'
				);
			}
			if (this.pickupScratch.fuelRefilled) {
				this.fuel = Math.min(100, this.fuel + TORQUE_FUEL_CAN_REFILL);
				this.emptyStopTimer = 0;
				this.lowFuelWarned = false;
				this.events.fuelRefilled = true;
				this.fx.spawnPopup(c.x, c.y - 54, 'FUEL +100%', '#62b38a');
			}
			if (this.pickupScratch.powerupPicked) {
				this.activatePowerup(this.pickupScratch.powerupPicked);
			}
		}

		const meters = Math.max(0, Math.floor((c.x - this.stage.spawn[0]) / TORQUE_PIXELS_PER_METER));
		if (meters > this.maxMeters) this.maxMeters = meters;
		this.stunts.checkDistanceMilestones(this.maxMeters, this.stuntScratch);
		if (this.stuntScratch.label) {
			this.fx.spawnPopup(c.x, c.y - 68, this.stuntScratch.label, this.stuntScratch.color);
			if (this.stuntScratch.isBestDistance) this.events.bestDistanceCrossed = true;
			if (this.stuntScratch.isMilestone) this.events.milestone = true;
		}
	}

	private activatePowerup(kind: TorquePowerupKind): void {
		const dur = computePowerupDuration(kind, this.upgrades.fuel);
		this.powerups[kind] = dur;
		this.events.powerupCollected = kind;
		if (kind === 'eco_fuel') {
			this.fuel = Math.min(100, this.fuel + TORQUE_ECO_FUEL_BONUS);
			this.lowFuelWarned = false;
			this.fx.spawnPopup(this.chassis.x, this.chassis.y - 60, 'ECO FUEL!', '#62b38a');
		} else if (kind === 'turbo') {
			this.fx.spawnPopup(this.chassis.x, this.chassis.y - 60, 'TURBO!', '#e8cb80');
		} else if (kind === 'magnet') {
			this.fx.spawnPopup(this.chassis.x, this.chassis.y - 60, 'MAGNET!', '#db8c5a');
		} else {
			this.fx.spawnPopup(this.chassis.x, this.chassis.y - 60, 'SHIELD!', '#7caae0');
		}
	}

	private recordGhostTick(): void {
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
		c.vy += this.activeGravity * subDt;

		const rearR = getRearWheelRadius(veh);
		const frontR = getFrontWheelRadius(veh);
		const rearSlope = this.solveWheel(veh, c.rear, -veh.wheelBaseHalf, rearR, input, subDt);
		const frontSlope = this.solveWheel(veh, c.front, veh.wheelBaseHalf, frontR, input, subDt);
		const groundedCount = (c.rear.grounded ? 1 : 0) + (c.front.grounded ? 1 : 0);

		if (groundedCount === 0) {
			c.angVel +=
				(((input.gas ? -veh.airPitchBackTorque * 0.2 : 0) +
					(input.brake ? veh.airPitchForwardTorque * 0.22 : 0)) /
					veh.momentOfInertia) *
				subDt;
			c.airtime += subDt;
			c.airAngleAccum += c.angVel * subDt;
			if (c.airtime > this.airtimeBestSec) this.airtimeBestSec = c.airtime;
			if (c.airtime > 0.55 && !this.airborneWhooshed) {
				this.airborneWhooshed = true;
				this.events.airtimeWhoosh = true;
			}
			const absFlips = Math.floor(Math.abs(c.airAngleAccum) / TORQUE_FLIP_RAD_THRESHOLD);
			if (absFlips > c.pendingFlips) c.pendingFlips = absFlips;
			c.upsideDownTimer = 0;
		} else {
			this.handleLandingAndSlope(rearSlope, frontSlope, groundedCount, subDt);
		}
		this.wasGrounded = groundedCount > 0;
		this.stunts.stepWheelie(
			c.rear.grounded,
			c.front.grounded,
			c.angle,
			c.vx,
			subDt,
			this.stuntScratch
		);
		if (this.stuntScratch.label) {
			this.fx.spawnPopup(c.x, c.y - 58, this.stuntScratch.label, this.stuntScratch.color);
		}

		// Single rolling drag + engine braking pass averaged across grounded wheels
		if (groundedCount > 0) {
			let drag = 0;
			if (c.rear.grounded) drag += SURFACE_PHYSICS[c.rear.surface].rollingDrag;
			if (c.front.grounded) drag += SURFACE_PHYSICS[c.front.surface].rollingDrag;
			const coastMult = !input.gas && !input.brake ? 3.2 : 1.0;
			drag = (drag / groundedCount) * coastMult;
			c.vx *= Math.max(0, 1 - drag * subDt);
			if (!input.gas && !input.brake && Math.abs(c.vx) < 6) c.vx = 0;
		} else {
			c.vx *= Math.max(0, 1 - 0.12 * subDt);
		}

		if (this.powerups.turbo > 0 && input.gas && Math.floor(this.elapsedSec * 60) % 2 === 0) {
			this.fx.spawnParticle(
				c.x - Math.cos(c.angle) * 48,
				c.y - Math.sin(c.angle) * 48,
				-Math.cos(c.angle) * 180,
				-Math.sin(c.angle) * 180,
				11,
				'flame'
			);
		}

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

		const accelImp = (input.gas ? -1.4 : 0) + (input.brake ? 1.2 : 0) - c.angVel * 0.35;
		this.headAngVel += (-this.headAngle * 42 - this.headAngVel * 7.5 + accelImp * 4.5) * subDt;
		this.headAngle = clamp(this.headAngle + this.headAngVel * subDt, -0.55, 0.55);
		if (this.landingSquash > 0) this.landingSquash = Math.max(0, this.landingSquash - subDt * 4.2);

		c.rear.rot += (c.vx / rearR) * subDt;
		c.front.rot += (c.vx / frontR) * subDt;
		c.wheelSpeed = c.vx / ((rearR + frontR) * 0.5);

		this.syncWheelTransforms(veh);
		this.stepBridges(subDt);
		this.stepSeesaws(subDt);
		this.stepProps(veh);
		this.checkFailAndFinish(veh, subDt);
	}

	private handleLandingAndSlope(
		rearSlope: number | null,
		frontSlope: number | null,
		groundedCount: number,
		subDt: number
	): void {
		const c = this.chassis;
		const avgSlope =
			rearSlope !== null && frontSlope !== null
				? (rearSlope + frontSlope) * 0.5
				: (rearSlope ?? frontSlope ?? 0);
		if (!this.wasGrounded && c.airtime >= TORQUE_FLIP_AIRTIME_MIN_SEC) {
			const diff = Math.abs(Math.atan2(Math.sin(c.angle - avgSlope), Math.cos(c.angle - avgSlope)));
			const clean = diff <= TORQUE_CLEAN_LAND_TOLERANCE_RAD;
			this.stunts.evaluateLanding(
				c.airtime,
				c.pendingFlips,
				c.airAngleAccum,
				clean,
				this.stuntScratch
			);
			if (this.stuntScratch.isFlip) this.events.flipComplete = true;
			if (this.stuntScratch.label) {
				this.fx.spawnPopup(c.x, c.y - 54, this.stuntScratch.label, this.stuntScratch.color);
			}
		}
		if (groundedCount === 2) {
			const slopeErr = Math.atan2(Math.sin(avgSlope - c.angle), Math.cos(avgSlope - c.angle));
			if (Math.abs(slopeErr) < 0.85) c.angVel += slopeErr * 28 * subDt;
		}
		c.airtime = 0;
		c.airAngleAccum = 0;
		c.pendingFlips = 0;
		this.airborneWhooshed = false;
	}

	private solveWheel(
		veh: VehicleProfile,
		wheel: WheelRuntime,
		localMountX: number,
		wheelRadius: number,
		input: TorqueInputState,
		subDt: number
	): number | null {
		const c = this.chassis;
		const cos = Math.cos(c.angle);
		const sin = Math.sin(c.angle);
		const mountX = c.x + cos * localMountX - sin * veh.wheelMountY;
		const mountY = c.y + sin * localMountX + cos * veh.wheelMountY;
		querySurfaceAt(
			mountX,
			mountY,
			this.activeTerrain,
			this.planks,
			this.seesaws,
			this.props,
			this.hitScratch
		);
		wheel.slipping = false;
		const dist = this.hitScratch.y - mountY;
		if (!this.hitScratch.hit || dist > veh.suspensionRestLength + wheelRadius) {
			wheel.grounded = false;
			wheel.compression = Math.max(0, wheel.compression - 140 * subDt);
			return null;
		}

		wheel.grounded = true;
		wheel.surface = this.hitScratch.surface;
		const comp = clamp(
			veh.suspensionRestLength - (dist - wheelRadius),
			0,
			veh.suspensionMaxTravel
		);
		const prevComp = wheel.compression;
		wheel.compression = comp;
		const rx = mountX - c.x;
		const ry = mountY - c.y;
		const vComp = -(
			(c.vx - c.angVel * ry) * this.hitScratch.nx +
			(c.vy + c.angVel * rx) * this.hitScratch.ny
		);
		const springF = clamp(
			veh.springStiffness * comp + veh.springDamping * vComp,
			0,
			veh.mass * 3200
		);
		c.vx += ((this.hitScratch.nx * springF) / veh.mass) * subDt;
		c.vy += ((this.hitScratch.ny * springF) / veh.mass) * subDt;
		c.angVel +=
			(((rx * this.hitScratch.ny - ry * this.hitScratch.nx) * springF) /
				(veh.momentOfInertia * 0.85)) *
			subDt;

		if (comp > prevComp + 2.2 && vComp > 120) this.events.compress = true;
		if (comp >= veh.suspensionMaxTravel * TORQUE_BOTTOM_OUT_RATIO) {
			if (dist < wheelRadius) c.y -= (wheelRadius - dist) * 0.6;
			if (c.vy > 180) {
				this.landingSquash = clamp(c.vy / 720, 0.12, 0.45);
				c.vy *= 0.25;
				this.events.bottomOut = true;
				this.events.shakeMag = Math.max(this.events.shakeMag, 4.5);
				this.events.shakeDuration = Math.max(this.events.shakeDuration, 0.14);
				this.fx.spawnParticle(mountX, this.hitScratch.y - 2, -60, -110, 4, 'spark');
			}
		}

		this.applyWheelContactsAndDrive(veh, wheel, localMountX, mountX, wheelRadius, springF, input, subDt);
		return Math.atan2(this.hitScratch.nx, -this.hitScratch.ny);
	}

	private applyWheelContactsAndDrive(
		veh: VehicleProfile,
		wheel: WheelRuntime,
		localMountX: number,
		mountX: number,
		wheelRadius: number,
		springF: number,
		input: TorqueInputState,
		subDt: number
	): void {
		const c = this.chassis;
		if (this.hitScratch.bridgePlankIdx >= 0) {
			const plank = this.planks[this.hitScratch.bridgePlankIdx];
			plank.loadTimer += subDt;
			if (!plank.creaked && plank.loadTimer >= Math.min(0.08, plank.breakDelaySec * 0.2)) {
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
			this.seesaws[this.hitScratch.seesawIdx].angVel +=
				this.hitScratch.seesawArm * springF * 0.00018 * subDt;
		}

		const surf = SURFACE_PHYSICS[wheel.surface];
		const tx = -this.hitScratch.ny;
		const ty = this.hitScratch.nx;
		const isDriven = veh.driveType === 'AWD' || localMountX < 0;
		// Turbo amplifies player throttle instead of forcing auto-gas when no key is pressed
		const throttle = (input.gas ? 1 : 0) - (input.brake ? 1 : 0);
		if (isDriven && throttle !== 0) {
			const turboOn = this.powerups.turbo > 0;
			const maxFwd = veh.maxForwardSpeed * (turboOn ? TORQUE_TURBO_SPEED_MULT : 1);
			const baseAccel =
				((throttle > 0 ? veh.engineTorque : veh.brakeTorque) / wheelRadius) *
				(veh.driveType === 'AWD' ? 8.2 : 12.6) *
				(turboOn && throttle > 0 ? TORQUE_TURBO_TORQUE_MULT : 1);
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
			if (Math.abs(c.vx) > 75 && Math.floor(this.elapsedSec * 60) % 4 === 0) {
				this.fx.spawnParticle(
					mountX - tx * 16,
					this.hitScratch.y - 4,
					-tx * 65,
					-45,
					8,
					surfaceParticleKind(wheel.surface, this.activeBiome)
				);
			}
		}
		if (surf.boostImpulse > 0 && c.boostTimer <= 0) {
			c.vx = Math.min(TORQUE_SPEED_CAP_PX, Math.max(c.vx + tx * surf.boostImpulse, 640));
			c.vy += ty * surf.boostImpulse * 0.35;
			c.boostTimer = 0.52;
			this.events.boostPad = true;
			this.fx.spawnParticle(mountX - tx * 24, this.hitScratch.y - 8, -tx * 140, -10, 12, 'flame');
		}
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
			p.vy += this.activeGravity * 0.85 * subDt;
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
			if (s.angle > s.maxAngleRad || s.angle < -s.maxAngleRad) {
				s.angle = s.angle > 0 ? s.maxAngleRad : -s.maxAngleRad;
				if (Math.abs(s.angVel) > 0.3 && s.hitStopCooldown <= 0) {
					s.hitStopCooldown = 0.25;
					this.events.seesawClank = true;
				}
				s.angVel = 0;
			}
		}
	}

	private stepProps(veh: VehicleProfile): void {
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
				this.fx.spawnPopup(pr.x, pr.y - 80, 'CHECKPOINT', '#62b38a');
			} else if (pr.type === 'crate' && r2 < 52 * 52) {
				pr.active = false;
				c.vx *= 0.88;
				this.events.crateSmash = true;
				for (let k = 0; k < 6; k += 1) {
					this.fx.spawnParticle(pr.x, pr.y, (k - 2.5) * 60, -140 - k * 14, 6, 'spark');
				}
			} else if (pr.type === 'barrel' && r2 < 54 * 54) {
				pr.active = false;
				if (this.consumeShieldSave(pr.x, pr.y)) continue;
				c.vy = Math.min(c.vy, -360);
				c.vx += dx >= 0 ? 190 : -190;
				c.angVel += 4.2;
				this.events.barrelExplode = true;
				this.events.shakeMag = 9;
				this.events.shakeDuration = 0.28;
				this.fx.spawnParticle(pr.x, pr.y, 0, 0, 46, 'ring');
				this.fx.spawnPopup(pr.x, pr.y - 46, 'BOOM!', '#e05a55');
			}
		}
	}

	private consumeShieldSave(x: number, y: number): boolean {
		if (this.powerups.shield <= 0) return false;
		this.powerups.shield = 0;
		this.chassis.vy = Math.min(this.chassis.vy, -280);
		this.chassis.angVel *= -0.3;
		this.chassis.angle *= 0.35;
		this.chassis.upsideDownTimer = 0;
		this.events.shieldSaved = true;
		this.events.shakeMag = 6;
		this.events.shakeDuration = 0.18;
		this.fx.spawnParticle(x, y, 0, 0, 42, 'ring');
		this.fx.spawnPopup(x, y - 48, 'SHIELD SAVED!', '#7caae0');
		return true;
	}

	private checkFailAndFinish(veh: VehicleProfile, subDt: number): void {
		const c = this.chassis;
		if (c.y > 760) {
			this.phase = 'crashed';
			this.events.crashed = true;
			return;
		}
		const cos = Math.cos(c.angle);
		const sin = Math.sin(c.angle);
		const hx = c.x + cos * veh.helmetOffset[0] - sin * veh.helmetOffset[1];
		const hy = c.y + sin * veh.helmetOffset[0] + cos * veh.helmetOffset[1];
		querySurfaceAt(
			hx,
			hy,
			this.activeTerrain,
			this.planks,
			this.seesaws,
			this.props,
			this.hitScratch
		);
		const normAngle = Math.abs(Math.atan2(Math.sin(c.angle), Math.cos(c.angle)));
		this.stunts.neckDanger =
			this.hitScratch.hit && hy + 56 >= this.hitScratch.y && normAngle > 1.05;
		if (this.hitScratch.hit && hy + 14 >= this.hitScratch.y && normAngle > 1.6) {
			if (this.consumeShieldSave(hx, hy)) return;
			this.phase = 'crashed';
			this.events.crashed = true;
			this.events.shakeMag = 8;
			this.events.shakeDuration = 0.24;
			this.fx.spawnParticle(hx, hy, 0, -90, 12, 'spark');
			return;
		}
		if (normAngle > TORQUE_ROOF_UPSIDE_DOWN_RAD && Math.hypot(c.vx, c.vy) < 85) {
			c.upsideDownTimer += subDt;
			if (c.upsideDownTimer > TORQUE_ROOF_TIMEOUT_SEC && !this.consumeShieldSave(hx, hy)) {
				this.phase = 'crashed';
				this.events.crashed = true;
				return;
			}
		} else {
			c.upsideDownTimer = 0;
		}

		if (this.pickups.length > 0 && this.fuel <= 0 && Math.hypot(c.vx, c.vy) < 32) {
			this.emptyStopTimer += subDt;
			if (this.emptyStopTimer >= TORQUE_OUT_OF_FUEL_STOP_SEC) {
				this.phase = 'out_of_fuel';
				this.events.outOfFuel = true;
				return;
			}
		} else {
			this.emptyStopTimer = 0;
		}

		if (this.mode === 'campaign' && c.x >= this.stage.finishX) {
			this.phase = 'finished';
			this.starsEarned = computeTorqueStars(
				this.elapsedSec,
				this.stage.parTimeSec,
				this.stage.goldTimeSec,
				this.usedCheckpoint,
				this.stunts.flipsLanded
			);
			const lenM = Math.max(
				100,
				Math.round((this.stage.finishX - this.stage.spawn[0]) / TORQUE_PIXELS_PER_METER)
			);
			this.stunts.addStageFinishBonus(this.starsEarned, lenM);
			this.events.finished = true;
		}
	}

	private findNextFuelDistMeters(): number | null {
		const cx = this.chassis.x;
		let best = Infinity;
		for (let i = 0; i < this.pickups.length; i += 1) {
			const pk = this.pickups[i];
			if (pk.collected || pk.kind !== 'fuel_can' || pk.x < cx - 20) continue;
			const d = pk.x - cx;
			if (d < best) best = d;
		}
		return Number.isFinite(best) ? Math.max(0, Math.round(best / TORQUE_PIXELS_PER_METER)) : null;
	}

	public getGhostArray(): number[] {
		const out: number[] = [];
		const len = this.ghostRecordCount * 3;
		for (let i = 0; i < len; i += 1) out.push(Math.round(this.ghostRecord[i] * 100) / 100);
		return out;
	}

	public getSnapshot(): TorqueHudSnapshot {
		const finishMeters = Math.max(
			1,
			Math.round((this.stage.finishX - this.stage.spawn[0]) / TORQUE_PIXELS_PER_METER)
		);
		const progress = clamp(Math.round((this.maxMeters / finishMeters) * 100), 0, 100);
		const veh = this.effectiveVeh;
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
			biome: this.activeBiome,
			difficulty: this.stage.difficulty,
			bgmKey: this.stage.bgmKey,
			progressPct: this.mode === 'endless' ? Math.min(100, (this.maxMeters % 250) / 2.5) : progress,
			meters: this.maxMeters,
			finishMeters,
			bestDistanceTarget: this.bestDistanceTarget,
			nextFuelDistMeters: this.pickups.length > 0 ? this.findNextFuelDistMeters() : null,
			elapsedSec: this.elapsedSec,
			parTimeSec: this.stage.parTimeSec,
			goldTimeSec: this.stage.goldTimeSec,
			speedKmh: Math.round((Math.abs(this.chassis.vx) / TORQUE_PIXELS_PER_METER) * 3.6),
			rpmRatio,
			skidding: this.chassis.rear.slipping || this.chassis.front.slipping,
			fuelPct: Math.round(this.fuel),
			lowFuel: this.pickups.length > 0 && this.fuel <= TORQUE_LOW_FUEL_RATIO * 100,
			coins: this.stunts.getTotalCoins(),
			coinBreakdown: this.stunts.getBreakdown(),
			activePowerups: {
				turbo: this.powerups.turbo,
				magnet: this.powerups.magnet,
				shield: this.powerups.shield,
				eco_fuel: this.powerups.eco_fuel
			},
			flipsLanded: this.stunts.flipsLanded,
			airtimeBestSec: this.airtimeBestSec,
			starsEarned: this.starsEarned,
			usedCheckpoint: this.usedCheckpoint,
			neckDanger: this.stunts.neckDanger,
			selectedVehicleId: this.vehicleId
		};
	}
}
