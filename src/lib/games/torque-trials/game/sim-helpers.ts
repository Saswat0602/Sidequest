import {
	TORQUE_LOW_FUEL_RATIO,
	TORQUE_PARTICLE_POOL_CAP,
	TORQUE_PIXELS_PER_METER,
	TORQUE_POPUP_POOL_CAP
} from '#lib/games/torque-trials/game/constants.js';
import type { PickupCollectResult } from '#lib/games/torque-trials/game/pickups.js';
import type {
	StuntLandingResult,
	TorqueStuntTracker
} from '#lib/games/torque-trials/game/stunts.js';
import type {
	ChassisState,
	RuntimePickup,
	RuntimePlank,
	RuntimeProp,
	RuntimeSeesaw,
	SurfaceType,
	TerrainHit,
	TorqueBiomeId,
	TorqueFrameEvents,
	TorqueHudSnapshot,
	TorqueMode,
	TorqueParticleSlot,
	TorquePhase,
	TorquePopupSlot,
	TorqueStageDef,
	VehicleId,
	VehicleProfile,
	WheelRuntime
} from '#lib/games/torque-trials/game/types.js';

export function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

export function makeWheel(): WheelRuntime {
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

export function makeChassis(): ChassisState {
	return {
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
}

export function makeHitScratch(): TerrainHit {
	return {
		hit: false,
		y: 0,
		nx: 0,
		ny: -1,
		surface: 'road',
		bridgePlankIdx: -1,
		seesawIdx: -1,
		seesawArm: 0
	};
}

export function makePickupScratch(): PickupCollectResult {
	return {
		coinsGained: 0,
		coinsCount: 0,
		gemsGained: 0,
		chestOpened: null,
		fuelRefilled: false,
		powerupPicked: null,
		lastPickupX: 0,
		lastPickupY: 0,
		lastCoinValue: 0
	};
}

export function makeStuntScratch(): StuntLandingResult {
	return {
		coins: 0,
		label: null,
		color: '#d4ab4e',
		isFlip: false,
		isNeckFlip: false,
		isPerfectLanding: false,
		isMilestone: false,
		isBestDistance: false
	};
}

export function buildStagePlanks(stage: TorqueStageDef): RuntimePlank[] {
	const planks: RuntimePlank[] = [];
	for (let i = 0; i < stage.bridges.length; i += 1) {
		const br = stage.bridges[i];
		const pw = (br.endX - br.startX) / br.plankCount;
		for (let p = 0; p < br.plankCount; p += 1) {
			planks.push({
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
	return planks;
}

export function resetPlanksAfter(planks: RuntimePlank[], minX: number): void {
	for (let i = 0; i < planks.length; i += 1) {
		const p = planks[i];
		if (p.x2 < minX) continue;
		p.y = p.baseY;
		p.vy = 0;
		p.rot = 0;
		p.rotVel = 0;
		p.loadTimer = 0;
		p.creaked = false;
		p.broken = false;
	}
}

export function buildStageSeesaws(stage: TorqueStageDef): RuntimeSeesaw[] {
	return stage.seesaws.map((s) => ({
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
}

export function buildStageProps(stage: TorqueStageDef): RuntimeProp[] {
	return stage.props.map((pr) => ({
		type: pr.type,
		x: pr.x,
		y: pr.y,
		angleRad: ((pr.angleDeg ?? 0) * Math.PI) / 180,
		scale: pr.scale ?? 1,
		active: true,
		triggered: false
	}));
}

export function buildHudSnapshot(params: {
	phase: TorquePhase;
	mode: TorqueMode;
	stage: TorqueStageDef;
	activeBiome: TorqueBiomeId;
	chassis: ChassisState;
	veh: VehicleProfile;
	pickups: readonly RuntimePickup[];
	maxMeters: number;
	bestDistanceTarget: number;
	elapsedSec: number;
	fuel: number;
	outOfFuelCountdownSec: number | null;
	rollcageActive: boolean;
	wingsDeployed: boolean;
	gems: number;
	stunts: TorqueStuntTracker;
	powerups: { turbo: number; magnet: number; shield: number; eco_fuel: number };
	airtimeBestSec: number;
	starsEarned: number;
	usedCheckpoint: boolean;
	vehicleId: VehicleId;
}): TorqueHudSnapshot {
	const { stage, chassis, veh, pickups } = params;
	const finishMeters = Math.max(
		1,
		Math.round((stage.finishX - stage.spawn[0]) / TORQUE_PIXELS_PER_METER)
	);
	const progress = clamp(Math.round((params.maxMeters / finishMeters) * 100), 0, 100);
	return {
		phase: params.phase,
		mode: params.mode,
		stageIndex: stage.index,
		stageTitle: stage.title,
		biome: params.activeBiome,
		difficulty: stage.difficulty,
		bgmKey: stage.bgmKey,
		progressPct:
			params.mode === 'endless' ? Math.min(100, (params.maxMeters % 250) / 2.5) : progress,
		meters: params.maxMeters,
		finishMeters,
		bestDistanceTarget: params.bestDistanceTarget,
		nextFuelDistMeters: pickups.length > 0 ? findNextFuelDistMeters(pickups, chassis.x) : null,
		elapsedSec: params.elapsedSec,
		parTimeSec: stage.parTimeSec,
		goldTimeSec: stage.goldTimeSec,
		speedKmh: Math.round((Math.abs(chassis.vx) / TORQUE_PIXELS_PER_METER) * 3.6),
		rpmRatio: clamp(Math.abs(chassis.wheelSpeed) / Math.max(1, veh.maxWheelAngularSpeed), 0, 1),
		skidding: chassis.rear.slipping || chassis.front.slipping,
		fuelPct: Math.round(params.fuel),
		lowFuel: pickups.length > 0 && params.fuel <= TORQUE_LOW_FUEL_RATIO * 100,
		outOfFuelCountdownSec: params.outOfFuelCountdownSec,
		rollcageActive: params.rollcageActive,
		wingsDeployed: params.wingsDeployed,
		coins: params.stunts.getTotalCoins(),
		gems: params.gems,
		coinBreakdown: params.stunts.getBreakdown(),
		activePowerups: {
			turbo: params.powerups.turbo,
			magnet: params.powerups.magnet,
			shield: params.powerups.shield,
			eco_fuel: params.powerups.eco_fuel
		},
		flipsLanded: params.stunts.flipsLanded,
		airtimeBestSec: params.airtimeBestSec,
		starsEarned: params.starsEarned,
		usedCheckpoint: params.usedCheckpoint,
		neckDanger: params.stunts.neckDanger,
		selectedVehicleId: params.vehicleId
	};
}

export function findNextFuelDistMeters(
	pickups: readonly RuntimePickup[],
	cx: number
): number | null {
	let best = Infinity;
	for (let i = 0; i < pickups.length; i += 1) {
		const pk = pickups[i];
		if (pk.collected || pk.kind !== 'fuel_can' || pk.x < cx - 20) continue;
		const d = pk.x - cx;
		if (d < best) best = d;
	}
	return Number.isFinite(best) ? Math.max(0, Math.round(best / TORQUE_PIXELS_PER_METER)) : null;
}

export function createEvents(): TorqueFrameEvents {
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
		coinCollected: false,
		coinValue: 0,
		gemsGained: 0,
		chestOpened: null,
		fuelRefilled: false,
		lowFuel: false,
		powerupCollected: null,
		shieldSaved: false,
		rollcageShattered: false,
		milestone: false,
		bestDistanceCrossed: false,
		outOfFuel: false,
		crashed: false,
		finished: false,
		shakeMag: 0,
		shakeDuration: 0
	};
}

export function resetEvents(ev: TorqueFrameEvents): void {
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
	ev.coinCollected = false;
	ev.coinValue = 0;
	ev.gemsGained = 0;
	ev.chestOpened = null;
	ev.fuelRefilled = false;
	ev.lowFuel = false;
	ev.powerupCollected = null;
	ev.shieldSaved = false;
	ev.rollcageShattered = false;
	ev.milestone = false;
	ev.bestDistanceCrossed = false;
	ev.outOfFuel = false;
	ev.crashed = false;
	ev.finished = false;
	ev.shakeMag = 0;
	ev.shakeDuration = 0;
}

export function surfaceParticleKind(
	surface: SurfaceType,
	biome: TorqueBiomeId
): TorqueParticleSlot['kind'] {
	if (surface === 'mud') return 'mud';
	if (surface === 'ice' || biome === 'arctic_ice') return 'snow';
	return 'dust';
}

export class TorqueFxPools {
	public readonly particles: TorqueParticleSlot[] = [];
	public readonly popups: TorquePopupSlot[] = [];
	private particleCursor = 0;
	private popupCursor = 0;

	constructor() {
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
	}

	public clear(): void {
		for (let i = 0; i < this.particles.length; i += 1) this.particles[i].active = false;
		for (let i = 0; i < this.popups.length; i += 1) this.popups[i].active = false;
	}

	public spawnParticle(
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
		p.life = kind === 'ring' ? 0.42 : kind === 'mud' || kind === 'snow' ? 0.45 : 0.34;
		p.maxLife = p.life;
	}

	public spawnPopup(x: number, y: number, text: string, color: string): void {
		const pop = this.popups[this.popupCursor];
		this.popupCursor = (this.popupCursor + 1) % this.popups.length;
		pop.active = true;
		pop.x = x;
		pop.y = y;
		pop.vy = -64;
		pop.text = text;
		pop.color = color;
		pop.life = 0.9;
		pop.maxLife = 0.9;
	}

	public step(dt: number): void {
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
			if (p.kind === 'spark' || p.kind === 'mud') p.vy += 420 * dt;
			else if (p.kind === 'snow') p.vy += 120 * dt;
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
}
