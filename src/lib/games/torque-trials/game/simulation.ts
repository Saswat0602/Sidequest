import {
	TORQUE_CLEAN_LAND_TOLERANCE_RAD,
	TORQUE_ECO_FUEL_BONUS,
	TORQUE_FLIP_AIRTIME_MIN_SEC,
	TORQUE_FLIP_RAD_THRESHOLD,
	TORQUE_FUEL_CAN_REFILL,
	TORQUE_GHOST_MAX_SAMPLES,
	TORQUE_GHOST_SAMPLE_STRIDE,
	TORQUE_IDLE_FUEL_DRAIN_RATIO,
	TORQUE_LOW_FUEL_RATIO,
	TORQUE_OUT_OF_FUEL_SPEED_PX,
	TORQUE_OUT_OF_FUEL_STOP_SEC,
	TORQUE_PHYSICS_SUBSTEPS,
	TORQUE_PIXELS_PER_METER,
	TORQUE_ROOF_TIMEOUT_SEC,
	TORQUE_ROOF_UPSIDE_DOWN_RAD,
	TORQUE_SUB_DT
} from '#lib/games/torque-trials/game/constants.js';
import {
	advanceEndlessStream,
	initEndlessStreamState,
	type EndlessStreamState
} from '#lib/games/torque-trials/game/endless-stream.js';
import {
	stepHazardsAndCeiling,
	type HazardCheckResult
} from '#lib/games/torque-trials/game/hazard-physics.js';
import { stepPickups, toRuntimePickup } from '#lib/games/torque-trials/game/pickups.js';
import {
	capturePrevChassisPose,
	integrateChassisMotion,
	solveChassisSuspensionAndDrive,
	stepBridges,
	stepSeesaws,
	stepWorldProps,
	syncWheelTransforms,
	type RigPhysicsContext,
	type SubstepSlopes
} from '#lib/games/torque-trials/game/rig-physics.js';
import { computeTorqueStars } from '#lib/games/torque-trials/game/rules.js';
import {
	buildHudSnapshot,
	buildStagePlanks,
	buildStageProps,
	buildStageSeesaws,
	clamp,
	createEvents,
	makeChassis,
	makeHitScratch,
	makePickupScratch,
	makeStuntScratch,
	makeWheel,
	resetEvents,
	resetPlanksAfter,
	TorqueFxPools
} from '#lib/games/torque-trials/game/sim-helpers.js';
import {
	LANDING_BOOST_IMPULSE,
	START_BOOST_IMPULSE,
	TorqueStuntTracker
} from '#lib/games/torque-trials/game/stunts.js';
import { querySurfaceAt } from '#lib/games/torque-trials/game/terrain.js';
import type {
	RuntimePickup,
	RuntimePlank,
	RuntimeProp,
	RuntimeSeesaw,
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
	VehicleProfile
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
	public readonly chassis = makeChassis();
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
	public gems = 0;
	public outOfFuelCountdownSec: number | null = null;
	public rollcageActive = false;
	public wingsEquipped = false;
	public enableGameOverTransition = false;
	public enableStartBoost = false;
	public startBoostTimer = 0;
	public activeBanner: 'airtime' | 'flip' | 'neckflip' | 'perfect' | null = null;
	public activeBannerTimer = 0;
	public gameOverTransitionTimer = 0;
	public pendingEndPhase: 'crashed' | 'out_of_fuel' = 'crashed';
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
	private readonly hitScratch = makeHitScratch();
	private readonly slopeScratch: SubstepSlopes = {
		rearSlope: null,
		frontSlope: null,
		groundedCount: 0
	};
	private readonly pickupScratch = makePickupScratch();
	private readonly pickupBodyScratch = {
		cx: 0,
		cy: 0,
		prevX: 0,
		prevY: 0,
		rearX: 0,
		rearY: 0,
		frontX: 0,
		frontY: 0,
		rearRadius: 24,
		frontRadius: 24
	};
	private readonly stuntScratch = makeStuntScratch();
	private readonly hazardScratch: HazardCheckResult = { hitFatal: false, fatalKind: null };
	private readonly rigCtx: RigPhysicsContext;
	private readonly handleCheckpoint = (x: number, y: number): void => {
		this.usedCheckpoint = true;
		this.checkpointX = x;
		this.checkpointY = y;
	};
	private readonly handleConsumeShield = (x: number, y: number): boolean =>
		this.consumeShieldSave(x, y);

	constructor(initialStage: TorqueStageDef) {
		this.stage = initialStage;
		this.particles = this.fx.particles;
		this.popups = this.fx.popups;
		this.rigCtx = {
			chassis: this.chassis,
			veh: this.effectiveVeh,
			terrain: this.activeTerrain,
			planks: this.planks,
			seesaws: this.seesaws,
			props: this.props,
			hitScratch: this.hitScratch,
			events: this.events,
			fx: this.fx,
			biome: this.activeBiome,
			gravity: this.activeGravity,
			elapsedSec: 0,
			turboOn: false,
			landingSquash: 0,
			headAngle: 0,
			headAngVel: 0,
			wingsEquipped: false,
			wingsDeployed: false,
			input: { gas: false, brake: false },
			subDt: TORQUE_SUB_DT
		};
		this.loadStage(initialStage, 'campaign', 'buggy_mk1', null, 'menu');
	}

	public get headAngle(): number {
		return this.rigCtx.headAngle;
	}
	public set headAngle(v: number) {
		this.rigCtx.headAngle = v;
	}
	public get headAngVel(): number {
		return this.rigCtx.headAngVel;
	}
	public set headAngVel(v: number) {
		this.rigCtx.headAngVel = v;
	}
	public get landingSquash(): number {
		return this.rigCtx.landingSquash;
	}
	public set landingSquash(v: number) {
		this.rigCtx.landingSquash = v;
	}
	public get wingsDeployed(): boolean {
		return this.rigCtx.wingsDeployed;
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
		this.gameOverTransitionTimer = 0;
		this.startBoostTimer = startPhase === 'playing' && this.enableStartBoost ? 1.2 : 0;
		this.activeBanner = null;
		this.activeBannerTimer = 0;
		this.bestDistanceTarget = Math.max(0, Math.floor(priorBestMeters));
		this.planks = buildStagePlanks(stage);
		this.seesaws = buildStageSeesaws(stage);
		this.props = buildStageProps(stage);
		this.pickups = stage.pickups ? stage.pickups.map(toRuntimePickup) : [];
		const ctx = this.rigCtx as {
			terrain: TerrainPoint[];
			planks: RuntimePlank[];
			seesaws: RuntimeSeesaw[];
			props: RuntimeProp[];
		};
		ctx.terrain = this.activeTerrain;
		ctx.planks = this.planks;
		ctx.seesaws = this.seesaws;
		ctx.props = this.props;
		this.rigCtx.veh = this.effectiveVeh;
		this.rigCtx.biome = this.activeBiome;
		this.rigCtx.gravity = this.activeGravity;
		this.checkpointX = stage.spawn[0];
		this.checkpointY = stage.spawn[1];
		this.usedCheckpoint = false;
		this.elapsedSec = 0;
		this.fuel = 100;
		this.gems = 0;
		this.outOfFuelCountdownSec = null;
		this.rigCtx.wingsEquipped = this.wingsEquipped;
		this.rigCtx.wingsDeployed = false;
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
		resetPlanksAfter(this.planks, this.checkpointX - 60);
	}

	private resetChassisAt(x: number, y: number): void {
		const c = this.chassis;
		const veh = this.effectiveVeh;
		c.x = x;
		c.y = y;
		c.vx = 0;
		c.vy = 0;
		c.angle = 0;
		c.angVel = 0;
		c.wheelSpeed = 0;
		c.airtime = 0;
		c.airAngleAccum = 0;
		c.pendingFlips = 0;
		c.upsideDownTimer = 0;
		c.boostTimer = 0;
		this.rigCtx.headAngle = 0;
		this.rigCtx.headAngVel = 0;
		this.rigCtx.landingSquash = 0;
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
			const targetY =
				this.hitScratch.y -
				veh.wheelMountY -
				veh.suspensionRestLength -
				(rearR + frontR) * 0.5 +
				eqComp;
			if (Math.abs(targetY - y) < 80) c.y = targetY;
			c.angle = clamp((frontR - rearR) / Math.max(1, 2 * veh.wheelBaseHalf), -0.38, 0.38);
			c.rear.compression = eqComp;
			c.front.compression = eqComp;
		}
		syncWheelTransforms(c, veh);
		capturePrevChassisPose(c);
	}

	public skipGameOverTransition(): void {
		if (this.phase !== 'game_over_transition') return;
		this.gameOverTransitionTimer = 0;
		this.phase = this.pendingEndPhase;
	}

	private enterFailPhase(kind: 'crashed' | 'out_of_fuel'): void {
		if (kind === 'crashed') this.events.crashed = true;
		else this.events.outOfFuel = true;
		if (this.enableGameOverTransition) {
			this.pendingEndPhase = kind;
			this.gameOverTransitionTimer = 1.6;
			this.phase = 'game_over_transition';
		} else {
			this.phase = kind;
		}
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
		if (this.phase === 'paused' || this.phase === 'menu' || this.phase === 'finished')
			return this.events;
		if (this.phase === 'game_over_transition') {
			this.gameOverTransitionTimer = Math.max(0, this.gameOverTransitionTimer - dt);
			this.fx.step(dt * 0.32);
			if (this.gameOverTransitionTimer <= 0) this.phase = this.pendingEndPhase;
			return this.events;
		}
		if (this.phase === 'crashed' || this.phase === 'out_of_fuel') {
			this.fx.step(dt);
			return this.events;
		}
		if (this.activeBannerTimer > 0) {
			this.activeBannerTimer = Math.max(0, this.activeBannerTimer - dt);
			if (this.activeBannerTimer <= 0) this.activeBanner = null;
		}
		if (this.startBoostTimer > 0) {
			const prev = this.startBoostTimer;
			this.startBoostTimer = Math.max(0, this.startBoostTimer - dt);
			if (input.gas && prev <= 0.42) {
				this.startBoostTimer = 0;
				this.chassis.vx = Math.max(this.chassis.vx, START_BOOST_IMPULSE);
				this.chassis.boostTimer = 0.55;
				this.events.boostPad = true;
				this.fx.spawnPopup(this.chassis.x, this.chassis.y - 68, 'START BOOST!', '#62b38a');
				this.activeBanner = 'perfect';
				this.activeBannerTimer = 1.1;
			}
		}
		const veh = this.effectiveVeh;
		capturePrevChassisPose(this.chassis);
		this.elapsedSec += dt;
		this.stepPowerupsAndFuel(veh, input, dt);
		const ctx = this.rigCtx;
		ctx.veh = veh;
		ctx.biome = this.activeBiome;
		ctx.gravity = this.activeGravity;
		ctx.elapsedSec = this.elapsedSec;
		ctx.turboOn = this.powerups.turbo > 0;
		ctx.wingsEquipped = this.wingsEquipped;
		ctx.input.gas = this.fuel > 0 ? input.gas : false;
		ctx.input.brake = this.fuel > 0 ? input.brake : false;
		for (let s = 0; s < TORQUE_PHYSICS_SUBSTEPS; s += 1) {
			this.stepSubstep(veh, TORQUE_SUB_DT);
			if (this.phase !== 'playing') break;
		}
		this.stepPickupsAndMilestones(dt);
		if (this.mode === 'endless') this.stepEndless();
		this.recordGhostTick();
		this.tickCounter += 1;
		this.fx.step(dt);
		return this.events;
	}

	private stepSubstep(veh: VehicleProfile, subDt: number): void {
		const c = this.chassis;
		const ctx = this.rigCtx;
		ctx.subDt = subDt;
		solveChassisSuspensionAndDrive(ctx, this.slopeScratch);
		const { rearSlope, frontSlope, groundedCount } = this.slopeScratch;
		if (groundedCount === 0) {
			c.angVel +=
				(((ctx.input.gas ? -veh.airPitchBackTorque * 0.2 : 0) +
					(ctx.input.brake ? veh.airPitchForwardTorque * 0.22 : 0)) /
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
		integrateChassisMotion(ctx, groundedCount);
		stepBridges(this.planks, this.activeGravity, subDt, this.events);
		stepSeesaws(this.seesaws, subDt, this.events);
		stepWorldProps(ctx, this.handleCheckpoint, this.handleConsumeShield);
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
			this.stunts.evaluateLanding(
				c.airtime,
				c.pendingFlips,
				c.airAngleAccum,
				diff <= TORQUE_CLEAN_LAND_TOLERANCE_RAD,
				this.stuntScratch,
				diff
			);
			if (this.stuntScratch.isNeckFlip) {
				this.activeBanner = 'neckflip';
				this.activeBannerTimer = 1.4;
			} else if (this.stuntScratch.isFlip) {
				this.activeBanner = 'flip';
				this.activeBannerTimer = 1.3;
			} else if (this.stuntScratch.isPerfectLanding) {
				this.activeBanner = 'perfect';
				this.activeBannerTimer = 1.15;
			} else if (this.stuntScratch.coins > 0) {
				this.activeBanner = 'airtime';
				this.activeBannerTimer = 1.1;
			}
			if (this.stuntScratch.isPerfectLanding) {
				c.vx = Math.min(980, c.vx + LANDING_BOOST_IMPULSE);
				c.boostTimer = Math.max(c.boostTimer, 0.35);
				this.events.boostPad = true;
			}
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

	private stepEndless(): void {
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

	private stepPowerupsAndFuel(veh: VehicleProfile, input: TorqueInputState, dt: number): void {
		if (this.powerups.turbo > 0) this.powerups.turbo = Math.max(0, this.powerups.turbo - dt);
		if (this.powerups.magnet > 0) this.powerups.magnet = Math.max(0, this.powerups.magnet - dt);
		if (this.powerups.shield > 0) this.powerups.shield = Math.max(0, this.powerups.shield - dt);
		if (this.powerups.eco_fuel > 0)
			this.powerups.eco_fuel = Math.max(0, this.powerups.eco_fuel - dt);
		if (this.pickups.length === 0 || this.powerups.turbo > 0 || this.powerups.eco_fuel > 0) return;
		const throttleMult = input.gas || input.brake ? 1.0 : TORQUE_IDLE_FUEL_DRAIN_RATIO;
		const drainPct =
			((veh.fuelDrainPerSec * this.activeFuelDrainFactor * throttleMult) /
				Math.max(1, veh.fuelCapacity / 100)) *
			dt;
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
			const veh = this.effectiveVeh;
			const pb = this.pickupBodyScratch;
			pb.cx = c.x;
			pb.cy = c.y;
			pb.prevX = c.prevX;
			pb.prevY = c.prevY;
			pb.rearX = c.rear.worldX;
			pb.rearY = c.rear.worldY;
			pb.frontX = c.front.worldX;
			pb.frontY = c.front.worldY;
			pb.rearRadius = getRearWheelRadius(veh);
			pb.frontRadius = getFrontWheelRadius(veh);
			stepPickups(
				this.pickups,
				c.x,
				c.y,
				this.powerups.magnet > 0,
				dt,
				this.pickupScratch,
				pb
			);
			if (this.pickupScratch.coinsGained > 0) {
				this.stunts.addPickupCoins(this.pickupScratch.coinsGained);
				this.events.coinCollected = true;
				this.events.coinValue = this.pickupScratch.lastCoinValue;
				this.fx.spawnPopup(
					this.pickupScratch.lastPickupX,
					this.pickupScratch.lastPickupY - 12,
					this.pickupScratch.chestOpened
						? `${this.pickupScratch.chestOpened.toUpperCase()} CHEST +${this.pickupScratch.coinsGained}!`
						: `+${this.pickupScratch.lastCoinValue}`,
					'#e8cb80'
				);
			}
			if (this.pickupScratch.gemsGained > 0) {
				this.gems += this.pickupScratch.gemsGained;
				this.events.gemsGained = this.pickupScratch.gemsGained;
				this.events.chestOpened = this.pickupScratch.chestOpened;
				this.fx.spawnPopup(
					this.pickupScratch.lastPickupX,
					this.pickupScratch.lastPickupY - 34,
					`+${this.pickupScratch.gemsGained} ◆`,
					'#c084fc'
				);
			}
			if (this.pickupScratch.fuelRefilled) {
				this.fuel = Math.min(100, this.fuel + TORQUE_FUEL_CAN_REFILL);
				this.emptyStopTimer = 0;
				this.lowFuelWarned = false;
				this.events.fuelRefilled = true;
				this.fx.spawnPopup(c.x, c.y - 54, 'FUEL +100%', '#62b38a');
			}
			if (this.pickupScratch.powerupPicked) this.activatePowerup(this.pickupScratch.powerupPicked);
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
		this.powerups[kind] = computePowerupDuration(kind, this.upgrades.fuel);
		this.events.powerupCollected = kind;
		const labels = {
			eco_fuel: ['ECO FUEL!', '#62b38a'],
			turbo: ['TURBO!', '#e8cb80'],
			magnet: ['MAGNET!', '#db8c5a'],
			shield: ['SHIELD!', '#7caae0']
		} as const;
		if (kind === 'eco_fuel') {
			this.fuel = Math.min(100, this.fuel + TORQUE_ECO_FUEL_BONUS);
			this.lowFuelWarned = false;
		}
		this.fx.spawnPopup(this.chassis.x, this.chassis.y - 60, labels[kind][0], labels[kind][1]);
	}

	private consumeShieldSave(x: number, y: number): boolean {
		const isShield = this.powerups.shield > 0;
		if (!isShield && !this.rollcageActive) return false;
		if (isShield) {
			this.powerups.shield = 0;
			this.events.shieldSaved = true;
		} else {
			this.rollcageActive = false;
			this.events.rollcageShattered = true;
		}
		this.chassis.vy = Math.min(this.chassis.vy, -280);
		this.chassis.angVel *= -0.3;
		this.chassis.angle *= 0.35;
		this.chassis.upsideDownTimer = 0;
		this.events.shakeMag = 6;
		this.events.shakeDuration = 0.18;
		this.fx.spawnParticle(x, y, 0, 0, 42, 'ring');
		if (!isShield) {
			for (let k = 0; k < 5; k += 1) {
				this.fx.spawnParticle(x, y, (k - 2) * 75, -140, 5, 'spark');
			}
		}
		this.fx.spawnPopup(
			x,
			y - 48,
			isShield ? 'SHIELD SAVED!' : 'ROLLCAGE SAVED!',
			isShield ? '#7caae0' : '#f59e0b'
		);
		return true;
	}

	private checkFailAndFinish(veh: VehicleProfile, subDt: number): void {
		const c = this.chassis;
		if (c.y > 760) {
			this.enterFailPhase('crashed');
			return;
		}
		stepHazardsAndCeiling(
			c,
			veh,
			this.props,
			this.stage.ceiling,
			this.events,
			this.fx,
			subDt,
			this.handleConsumeShield,
			this.hazardScratch
		);
		if (this.hazardScratch.hitFatal) {
			this.enterFailPhase('crashed');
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
		if (
			this.hitScratch.hit &&
			hy + 28 >= this.hitScratch.y &&
			hy + 14 < this.hitScratch.y &&
			normAngle > 1.6
		) {
			this.stunts.markNeckCloseCall();
		}
		if (this.hitScratch.hit && hy + 14 >= this.hitScratch.y && normAngle > 1.6) {
			if (this.consumeShieldSave(hx, hy)) return;
			this.events.shakeMag = 8;
			this.events.shakeDuration = 0.24;
			this.fx.spawnParticle(hx, hy, 0, -90, 12, 'spark');
			this.enterFailPhase('crashed');
			return;
		}
		if (normAngle > TORQUE_ROOF_UPSIDE_DOWN_RAD && Math.hypot(c.vx, c.vy) < 85) {
			c.upsideDownTimer += subDt;
			if (c.upsideDownTimer > TORQUE_ROOF_TIMEOUT_SEC && !this.consumeShieldSave(hx, hy)) {
				this.enterFailPhase('crashed');
				return;
			}
		} else {
			c.upsideDownTimer = 0;
		}
		if (
			this.pickups.length > 0 &&
			this.fuel <= 0 &&
			Math.hypot(c.vx, c.vy) < TORQUE_OUT_OF_FUEL_SPEED_PX
		) {
			this.emptyStopTimer += subDt;
			this.outOfFuelCountdownSec = Math.max(0, TORQUE_OUT_OF_FUEL_STOP_SEC - this.emptyStopTimer);
			if (this.emptyStopTimer >= TORQUE_OUT_OF_FUEL_STOP_SEC) {
				this.outOfFuelCountdownSec = 0;
				this.enterFailPhase('out_of_fuel');
				return;
			}
		} else {
			this.emptyStopTimer = 0;
			this.outOfFuelCountdownSec = null;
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

	public getGhostArray(): number[] {
		const out: number[] = [];
		for (let i = 0; i < this.ghostRecordCount * 3; i += 1) {
			out.push(Math.round(this.ghostRecord[i] * 100) / 100);
		}
		return out;
	}

	public getSnapshot(): TorqueHudSnapshot {
		return buildHudSnapshot({
			phase: this.phase,
			mode: this.mode,
			stage: this.stage,
			activeBiome: this.activeBiome,
			chassis: this.chassis,
			veh: this.effectiveVeh,
			pickups: this.pickups,
			maxMeters: this.maxMeters,
			bestDistanceTarget: this.bestDistanceTarget,
			elapsedSec: this.elapsedSec,
			fuel: this.fuel,
			outOfFuelCountdownSec: this.outOfFuelCountdownSec,
			rollcageActive: this.rollcageActive,
			wingsDeployed: this.rigCtx.wingsDeployed,
			gems: this.gems,
			stunts: this.stunts,
			powerups: this.powerups,
			airtimeBestSec: this.airtimeBestSec,
			starsEarned: this.starsEarned,
			usedCheckpoint: this.usedCheckpoint,
			vehicleId: this.vehicleId
		});
	}
}
