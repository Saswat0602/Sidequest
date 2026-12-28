import { getCarById } from '#lib/games/midnight-apex/game/cars.js';
import {
	BRAKE_TARGET_SPEED,
	computeRoadHalfLimit,
	HEAT_TIERS,
	LANE_XS,
	MAX_CALLOUTS_PER_FRAME,
	MAX_COP_POOL,
	MAX_HAZARD_POOL,
	MAX_PICKUP_POOL,
	MAX_ROADBLOCK_POOL,
	MAX_SPARKS_PER_FRAME,
	MAX_TRAFFIC_POOL,
	MIN_DRIVE_SPEED,
	START_SPEED_KMH,
	WORLD_SPEED_SCALE
} from '#lib/games/midnight-apex/game/constants.js';
import { getDistrictByIndex } from '#lib/games/midnight-apex/game/levels.js';
import {
	updateChopperAndBoss,
	updateCopsAndRoadblocks,
	updateTraffic
} from '#lib/games/midnight-apex/game/ai-pursuit.js';
import {
	nextRandom,
	populatePerkChoices,
	pushCallout,
	pushSpark,
	spawnCopUnit,
	spawnHazard,
	spawnPickup,
	spawnRoadblock,
	spawnTrafficCar
} from '#lib/games/midnight-apex/game/spawner.js';
import { computeEffectiveStats } from '#lib/games/midnight-apex/game/upgrades.js';
import type {
	CopEntity,
	DistrictLevelDef,
	FrameEvents,
	GameRunMode,
	HazardEntity,
	MidnightApexSim,
	PickupEntity,
	PlayerInput,
	RankGrade,
	RoadblockEntity,
	TrafficEntity
} from '#lib/games/midnight-apex/game/types.js';

function createEmptyEvents(): FrameEvents {
	return {
		nearMissStep: 0,
		trafficWhoosh: 0,
		takedown: false,
		heavyCrash: false,
		scrape: false,
		spikeHit: false,
		empBlast: false,
		phaseCloak: false,
		nitroIgnite: false,
		nitroEmpty: false,
		gearShiftUp: false,
		gearShiftBackfire: false,
		heatUp: false,
		bossWarning: false,
		checkpoint: false,
		turboPad: false,
		pickupCash: false,
		pickupNitro: false,
		pickupRepair: false,
		pickupShield: false,
		pickupFrenzy: false,
		stageCleared: false,
		gameOver: false,
		calloutCount: 0,
		sparkCount: 0
	};
}

export function clearFrameEvents(ev: FrameEvents): void {
	ev.nearMissStep = 0;
	ev.trafficWhoosh = 0;
	ev.takedown = false;
	ev.heavyCrash = false;
	ev.scrape = false;
	ev.spikeHit = false;
	ev.empBlast = false;
	ev.phaseCloak = false;
	ev.nitroIgnite = false;
	ev.nitroEmpty = false;
	ev.gearShiftUp = false;
	ev.gearShiftBackfire = false;
	ev.heatUp = false;
	ev.bossWarning = false;
	ev.checkpoint = false;
	ev.turboPad = false;
	ev.pickupCash = false;
	ev.pickupNitro = false;
	ev.pickupRepair = false;
	ev.pickupShield = false;
	ev.pickupFrenzy = false;
	ev.stageCleared = false;
	ev.gameOver = false;
	ev.calloutCount = 0;
	ev.sparkCount = 0;
}

function createTrafficPool(): TrafficEntity[] {
	return Array.from({ length: MAX_TRAFFIC_POOL }, () => ({
		active: false,
		wrecked: false,
		nearMissed: false,
		whooshed: false,
		kind: 'coupe',
		lane: 0,
		targetLane: 0,
		laneChangeTimer: 0,
		laneSignalDir: 0,
		roadX: 0,
		z: -250,
		speedKmh: 120,
		width: 2.0,
		len: 4.4,
		colorIndex: 0,
		vx: 0,
		vy: 0,
		vz: 0,
		rx: 0,
		ry: 0,
		y: 0
	}));
}

function createCopPool(): CopEntity[] {
	return Array.from({ length: MAX_COP_POOL }, () => ({
		active: false,
		wrecked: false,
		kind: 'cruiser',
		roadX: LANE_XS[0],
		z: 30,
		hp: 100,
		maxHp: 100,
		ramCd: 0,
		stunTimer: 0,
		spikeDropTimer: 5,
		vx: 0,
		vy: 0,
		vz: 0,
		ry: 0,
		rz: 0,
		y: 0
	}));
}

function createRoadblockPool(): RoadblockEntity[] {
	return Array.from({ length: MAX_ROADBLOCK_POOL }, () => ({
		active: false,
		z: -250,
		gapLane: 1,
		warned: false,
		disabled: false,
		hit: false
	}));
}

function createPickupPool(): PickupEntity[] {
	return Array.from({ length: MAX_PICKUP_POOL }, () => ({
		active: false,
		kind: 'nitro',
		roadX: 0,
		z: -240,
		spinPhase: 0
	}));
}

function createHazardPool(): HazardEntity[] {
	return Array.from({ length: MAX_HAZARD_POOL }, () => ({
		active: false,
		kind: 'boost_pad',
		lane: 0,
		roadX: 0,
		z: -240,
		fuseTimer: 0,
		triggered: false
	}));
}

export function createSimulation(seed = 1337): MidnightApexSim {
	const car = getCarById('car_01_apex_gtr');
	const stats = computeEffectiveStats(car, {}, []);
	return {
		mode: 'campaign',
		stageIndex: 0,
		carId: car.id,
		stats,
		screen: 'showroom',
		elapsedSec: 0,
		distanceKm: 0,
		targetKm: 3.5,
		nextCheckpointKm: 1.0,
		roadX: 0,
		vx: 0,
		tilt: 0,
		pitch: 0,
		yawKick: 0,
		wallScrapeCd: 0,
		playerCrashCd: 0,
		speedKmh: 0,
		topSpeedKmh: 0,
		gear: 1,
		nitro: stats.maxNitro,
		nitroActive: false,
		prevNitroActive: false,
		hull: stats.maxHull,
		maxHull: stats.maxHull,
		shieldCharges: 0,
		invulnTimer: 0,
		phaseCloakTimer: 0,
		frenzyTimer: 0,
		spikeWobbleTimer: 0,
		empCooldown: 0,
		empPulseVisual: 0,
		curve: 0,
		targetCurve: 0,
		curveTimer: 4,
		score: 0,
		runCash: 0,
		nearMissCount: 0,
		hitsTaken: 0,
		combo: 0,
		maxComboReached: 0,
		comboTimer: 0,
		takedowns: 0,
		heat: 1,
		heatProgress: 0,
		shake: 0,
		hitStop: 0,
		sirenClock: 0,
		spawnTrafficTimer: 0.3,
		spawnCopTimer: 5.5,
		spawnPickupTimer: 2.2,
		spawnHazardTimer: 3.5,
		spawnRoadblockTimer: 8.5,
		unlockedBossCar: false,
		activePerkIds: [],
		perkChoices: [],
		lastRank: 'B',
		rankScoreBonus: 0,
		traffic: createTrafficPool(),
		cops: createCopPool(),
		roadblocks: createRoadblockPool(),
		pickups: createPickupPool(),
		hazards: createHazardPool(),
		boss: {
			active: false,
			entered: false,
			defeated: false,
			phase: 1,
			phaseTransitionTimer: 0,
			hp: 0,
			maxHp: 0,
			roadX: 0,
			targetX: 0,
			z: -180,
			swayTimer: 2,
			empCooldown: 4,
			ramCd: 0,
			name: '',
			bodyHex: 0xf472b6,
			accentHex: 0xfde047,
			spoiler: 'gt'
		},
		chopper: {
			active: false,
			roadX: 0,
			z: -12,
			dropTimer: 4.5,
			spotlightX: 0
		},
		events: createEmptyEvents(),
		callouts: Array.from({ length: MAX_CALLOUTS_PER_FRAME }, () => ({ text: '', tone: 'cyan' })),
		sparks: Array.from({ length: MAX_SPARKS_PER_FRAME }, () => ({
			x: 0,
			y: 0,
			z: 0,
			count: 0,
			colorHex: 0xfde047
		})),
		rngState: seed >>> 0 || 1
	};
}

function resetPools(sim: MidnightApexSim): void {
	for (let i = 0; i < sim.traffic.length; i += 1) sim.traffic[i].active = false;
	for (let i = 0; i < sim.cops.length; i += 1) sim.cops[i].active = false;
	for (let i = 0; i < sim.roadblocks.length; i += 1) sim.roadblocks[i].active = false;
	for (let i = 0; i < sim.pickups.length; i += 1) sim.pickups[i].active = false;
	for (let i = 0; i < sim.hazards.length; i += 1) sim.hazards[i].active = false;
}

export function startRun(
	sim: MidnightApexSim,
	mode: GameRunMode,
	stageIndex: number,
	carId: string,
	upgradeTiers: Readonly<Record<string, number>>,
	keepPerks = false,
	seed?: number
): void {
	if (seed !== undefined) sim.rngState = seed >>> 0 || 1;
	const car = getCarById(carId);
	if (!keepPerks) sim.activePerkIds.length = 0;
	const stats = computeEffectiveStats(car, upgradeTiers, sim.activePerkIds);
	const district = getDistrictByIndex(stageIndex);

	sim.mode = mode;
	sim.stageIndex = district.stage - 1;
	sim.carId = car.id;
	sim.stats = stats;
	sim.screen = 'racing';
	sim.elapsedSec = 0;
	sim.distanceKm = 0;
	sim.targetKm = mode === 'endless' ? 9999 : district.targetKm;
	sim.nextCheckpointKm = 1.0;
	sim.roadX = 0;
	sim.vx = 0;
	sim.tilt = 0;
	sim.pitch = 0;
	sim.yawKick = 0;
	sim.wallScrapeCd = 0;
	sim.playerCrashCd = 0;
	sim.speedKmh = START_SPEED_KMH;
	sim.topSpeedKmh = START_SPEED_KMH;
	sim.gear = 2;
	sim.nitro = stats.maxNitro;
	sim.nitroActive = false;
	sim.prevNitroActive = false;
	sim.hull = stats.maxHull;
	sim.maxHull = stats.maxHull;
	sim.shieldCharges = 0;
	sim.invulnTimer = 1.0;
	sim.phaseCloakTimer = 0;
	sim.frenzyTimer = 0;
	sim.spikeWobbleTimer = 0;
	sim.empCooldown = 0;
	sim.empPulseVisual = 0;
	sim.curve = 0;
	sim.targetCurve = 0;
	sim.curveTimer = 4.5;
	if (!keepPerks) {
		sim.score = 0;
		sim.runCash = 0;
		sim.nearMissCount = 0;
		sim.takedowns = 0;
		sim.maxComboReached = 0;
	}
	sim.hitsTaken = 0;
	sim.combo = 0;
	sim.comboTimer = 0;
	sim.heat = mode === 'campaign' && district.stage >= 4 ? 2 : 1;
	sim.heatProgress = 0;
	sim.shake = 0;
	sim.hitStop = 0;
	sim.spawnTrafficTimer = 0.25;
	sim.spawnCopTimer = 5.0;
	sim.spawnPickupTimer = 2.0;
	sim.spawnHazardTimer = 3.2;
	sim.spawnRoadblockTimer = 9.0;
	sim.unlockedBossCar = false;
	sim.boss.active = false;
	sim.boss.entered = false;
	sim.boss.defeated = false;
	sim.chopper.active = false;
	sim.chopper.dropTimer = 4.2;
	resetPools(sim);
	clearFrameEvents(sim.events);
	pushCallout(sim, `IGNITION — ${car.shortName}`, 'cyan');
}

export function triggerEmpGadget(sim: MidnightApexSim): boolean {
	if (sim.screen !== 'racing' || sim.empCooldown > 0) return false;
	sim.empCooldown = sim.stats.empCooldownSec;
	sim.empPulseVisual = 1.0;
	sim.events.empBlast = true;
	sim.shake = Math.max(sim.shake, 0.55);
	pushSpark(sim, sim.roadX, 1.0, 0, 24, 0xc084fc);
	pushCallout(sim, 'EMP SHOCKWAVE!', 'cyan');

	for (let i = 0; i < sim.cops.length; i += 1) {
		const c = sim.cops[i];
		if (!c.active || c.wrecked) continue;
		if (Math.abs(c.z) < 22) {
			c.stunTimer = 4.0;
			c.hp = Math.max(10, c.hp - 35);
			const copWallLimit = computeRoadHalfLimit(1.1);
			c.roadX = Math.max(
				-copWallLimit,
				Math.min(copWallLimit, c.roadX + (c.roadX >= sim.roadX ? 1 : -1) * 4.5)
			);
		}
	}
	for (let i = 0; i < sim.roadblocks.length; i += 1) {
		const rb = sim.roadblocks[i];
		if (rb.active && rb.z > -80 && rb.z < 10) rb.disabled = true;
	}
	if (sim.activePerkIds.includes('perk_emp_capacitor')) {
		sim.nitro = Math.min(sim.stats.maxNitro, sim.nitro + 30);
	}
	return true;
}

export function applyRunPerk(sim: MidnightApexSim, perkId: string): void {
	if (!sim.activePerkIds.includes(perkId)) {
		sim.activePerkIds.push(perkId);
	}
	if (perkId === 'card_ghost_phase') sim.stats.phaseCloakOnBoost = true;
	if (perkId === 'card_bounty_mult') sim.stats.bountyMult = 2;
	if (perkId === 'perk_nitro_surge') {
		sim.stats.nitroDrainPerSec *= 0.72;
		sim.nitro = sim.stats.maxNitro;
	}
	if (perkId === 'perk_armor_patch') {
		sim.stats.maxHull += 45;
		sim.maxHull = sim.stats.maxHull;
		sim.hull = sim.maxHull;
	}
	if (perkId === 'perk_combo_focus') {
		sim.stats.comboWindowSec += 2.5;
		sim.stats.ramPower *= 1.35;
	}
	if (perkId === 'perk_emp_capacitor') {
		sim.stats.empCooldownSec *= 0.65;
	}
}

function updatePickupsAndHazards(sim: MidnightApexSim, dt: number): boolean {
	const magnetRange = sim.stats.magnetLanes > 0 ? sim.stats.magnetLanes * 4.8 : 0;
	for (let i = 0; i < sim.pickups.length; i += 1) {
		const p = sim.pickups[i];
		if (!p.active) continue;
		p.z += sim.speedKmh * WORLD_SPEED_SCALE * dt;
		p.spinPhase += dt * 3.4;
		if (magnetRange > 0 && Math.abs(p.z) < 38) {
			const dx = sim.roadX - p.roadX;
			if (Math.abs(dx) <= magnetRange) {
				p.roadX += Math.sign(dx) * Math.min(Math.abs(dx), 18 * dt);
			}
		}
		if (p.z > 24) {
			p.active = false;
			continue;
		}
		if (Math.abs(p.z) > 3.2 || Math.abs(sim.roadX - p.roadX) > 2.2) continue;

		p.active = false;
		if (p.kind === 'nitro') {
			sim.nitro = Math.min(sim.stats.maxNitro, sim.nitro + sim.stats.maxNitro * 0.45);
			sim.events.pickupNitro = true;
			pushCallout(sim, '+45% NITRO', 'cyan');
		} else if (p.kind === 'repair') {
			sim.hull = Math.min(sim.maxHull, sim.hull + sim.maxHull * 0.35);
			sim.events.pickupRepair = true;
			pushCallout(sim, '+35% CHASSIS', 'emerald');
		} else if (p.kind === 'cash') {
			const amt = Math.round(500 * HEAT_TIERS[sim.heat - 1].scoreMult * sim.stats.bountyMult);
			sim.runCash += amt;
			sim.events.pickupCash = true;
			pushCallout(sim, `+$${amt.toLocaleString()}`, 'gold');
		} else if (p.kind === 'shield') {
			sim.shieldCharges = Math.min(2, sim.shieldCharges + 1);
			sim.events.pickupShield = true;
			pushCallout(sim, 'AEGIS SHIELD ONLINE', 'cyan');
		} else if (p.kind === 'frenzy') {
			sim.frenzyTimer = 10.0;
			sim.events.pickupFrenzy = true;
			pushCallout(sim, 'FRENZY ×2 SCORE (10S)', 'amber');
		} else if (p.kind === 'emp') {
			sim.empCooldown = 0;
			triggerEmpGadget(sim);
		}
	}

	for (let i = 0; i < sim.hazards.length; i += 1) {
		const h = sim.hazards[i];
		if (!h.active) continue;
		h.z += sim.speedKmh * WORLD_SPEED_SCALE * dt;
		if (h.kind === 'emp_mine' && h.fuseTimer > 0) h.fuseTimer = Math.max(0, h.fuseTimer - dt);
		if (h.z > 24) {
			h.active = false;
			continue;
		}
		if (h.triggered || Math.abs(h.z) > 2.8 || Math.abs(sim.roadX - h.roadX) > 2.0) continue;

		h.triggered = true;
		if (h.kind === 'boost_pad') {
			sim.speedKmh = Math.min(sim.stats.boostSpeed + 80, sim.speedKmh + 80);
			sim.nitro = Math.min(sim.stats.maxNitro, sim.nitro + sim.stats.maxNitro * 0.2);
			sim.events.turboPad = true;
			pushCallout(sim, 'TURBO PAD +80', 'cyan');
		} else if (h.kind === 'spike_strip' && sim.phaseCloakTimer <= 0) {
			sim.speedKmh = Math.max(MIN_DRIVE_SPEED, sim.speedKmh * 0.55);
			sim.spikeWobbleTimer = 2.5;
			sim.hull = Math.max(0, sim.hull - Math.round(18 * sim.stats.damageMult));
			sim.events.spikeHit = true;
			sim.shake = Math.max(sim.shake, 0.5);
			pushCallout(sim, 'SPIKE STRIP!', 'crimson');
			if (sim.hull <= 0) return true;
		} else if (h.kind === 'emp_mine' && sim.phaseCloakTimer <= 0) {
			sim.hull = Math.max(0, sim.hull - Math.round(28 * sim.stats.damageMult));
			sim.shake = Math.max(sim.shake, 0.72);
			sim.events.heavyCrash = true;
			pushSpark(sim, h.roadX, 1.0, h.z, 24, 0xf43f5e);
			pushCallout(sim, 'EMP MINE DETONATED!', 'crimson');
			if (sim.hull <= 0) return true;
		} else if (h.kind === 'lane_closure' && sim.phaseCloakTimer <= 0) {
			sim.hull = Math.max(0, sim.hull - Math.round(14 * sim.stats.damageMult));
			sim.speedKmh = Math.max(MIN_DRIVE_SPEED, sim.speedKmh * 0.72);
			sim.events.scrape = true;
			pushCallout(sim, 'LANE BARRIER', 'amber');
			if (sim.hull <= 0) return true;
		}
	}
	return false;
}

export function computeRankGrade(sim: MidnightApexSim): RankGrade {
	if (sim.hitsTaken === 0 && (sim.nearMissCount >= 4 || sim.takedowns >= 1)) return 'S';
	if (sim.hitsTaken <= 2 && sim.score >= 4000) return 'A';
	if (sim.hitsTaken <= 5) return 'B';
	return 'C';
}

function finishGameOver(sim: MidnightApexSim): void {
	sim.screen = 'gameover';
	sim.nitroActive = false;
	sim.events.gameOver = true;
	sim.lastRank = computeRankGrade(sim);
}

function finishStageClear(sim: MidnightApexSim, district: DistrictLevelDef): void {
	const rank = computeRankGrade(sim);
	sim.lastRank = rank;
	const bonus = rank === 'S' ? 4000 : rank === 'A' ? 2500 : rank === 'B' ? 1200 : 500;
	sim.rankScoreBonus = bonus;
	sim.score += bonus;
	sim.runCash += district.rewardCash * sim.stats.bountyMult;
	sim.events.stageCleared = true;
	sim.nitroActive = false;
	if (sim.stageIndex === 5 && sim.boss.defeated) {
		sim.unlockedBossCar = true;
		sim.screen = 'victory';
		pushCallout(sim, 'OMEGA APEX-01 UNLOCKED!', 'gold');
	} else if (sim.stageIndex >= 5) {
		sim.screen = 'victory';
	} else {
		populatePerkChoices(sim);
		sim.screen = 'perk-draft';
	}
}

function updateSpawners(sim: MidnightApexSim, district: DistrictLevelDef, dt: number): void {
	const heatCfg = HEAT_TIERS[sim.heat - 1];
	sim.spawnTrafficTimer -= dt;
	if (sim.spawnTrafficTimer <= 0) {
		sim.spawnTrafficTimer = Math.max(0.26, 0.72 - sim.heat * 0.068 - district.stage * 0.015);
		spawnTrafficCar(sim, district);
	}

	let activeCops = 0;
	for (let i = 0; i < sim.cops.length; i += 1) {
		if (sim.cops[i].active && !sim.cops[i].wrecked) activeCops += 1;
	}
	if (activeCops < heatCfg.maxCops) {
		sim.spawnCopTimer -= dt;
		if (sim.spawnCopTimer <= 0) {
			sim.spawnCopTimer = heatCfg.spawnIntervalSec;
			spawnCopUnit(sim);
		}
	}

	sim.spawnPickupTimer -= dt;
	if (sim.spawnPickupTimer <= 0) {
		sim.spawnPickupTimer = 3.2 + nextRandom(sim) * 2.4;
		spawnPickup(sim);
	}
	sim.spawnHazardTimer -= dt;
	if (sim.spawnHazardTimer <= 0) {
		sim.spawnHazardTimer = district.stage === 5 ? 3.2 : 5.4;
		spawnHazard(sim, district);
	}
	if (heatCfg.roadblocks) {
		sim.spawnRoadblockTimer -= dt;
		if (sim.spawnRoadblockTimer <= 0) {
			sim.spawnRoadblockTimer = Math.max(7.5, 13.5 - sim.heat * 1.1);
			spawnRoadblock(sim);
		}
	}
}

export function stepSimulation(sim: MidnightApexSim, input: PlayerInput, rawDt: number): void {
	clearFrameEvents(sim.events);
	sim.sirenClock += rawDt;
	if (sim.screen !== 'racing') return;

	const dt = sim.hitStop > 0 ? rawDt * 0.18 : rawDt;
	if (sim.hitStop > 0) sim.hitStop = Math.max(0, sim.hitStop - rawDt);

	sim.elapsedSec += rawDt;
	if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - rawDt);
	if (sim.wallScrapeCd > 0) sim.wallScrapeCd = Math.max(0, sim.wallScrapeCd - rawDt);
	if (sim.playerCrashCd > 0) sim.playerCrashCd = Math.max(0, sim.playerCrashCd - rawDt);
	if (sim.phaseCloakTimer > 0) sim.phaseCloakTimer = Math.max(0, sim.phaseCloakTimer - dt);
	if (sim.frenzyTimer > 0) sim.frenzyTimer = Math.max(0, sim.frenzyTimer - dt);
	if (sim.spikeWobbleTimer > 0) sim.spikeWobbleTimer = Math.max(0, sim.spikeWobbleTimer - dt);
	if (sim.empCooldown > 0) sim.empCooldown = Math.max(0, sim.empCooldown - rawDt);
	if (sim.empPulseVisual > 0) sim.empPulseVisual = Math.max(0, sim.empPulseVisual - rawDt * 2.2);
	if (sim.shake > 0) sim.shake = Math.max(0, sim.shake - rawDt * 2.4);
	if (sim.comboTimer > 0) {
		sim.comboTimer -= dt;
		if (sim.comboTimer <= 0) sim.combo = 0;
	}
	if (sim.stats.hullRegenPerSec > 0 && sim.hull > 0) {
		sim.hull = Math.min(sim.maxHull, sim.hull + sim.stats.hullRegenPerSec * dt);
	}

	if (input.gadget) triggerEmpGadget(sim);

	const district = getDistrictByIndex(sim.stageIndex);
	const boosting = input.nitro && sim.nitro > 4 && !input.brake;
	if (input.nitro && !input.brake && sim.nitro <= 4 && !sim.prevNitroActive) {
		sim.events.nitroEmpty = true;
	}
	if (boosting && !sim.prevNitroActive) {
		sim.events.nitroIgnite = true;
		if (sim.stats.phaseCloakOnBoost) {
			sim.phaseCloakTimer = 2.5;
			sim.events.phaseCloak = true;
		}
		if (sim.stats.nitroIgnitionEmp) triggerEmpGadget(sim);
	}
	sim.prevNitroActive = boosting;
	sim.nitroActive = boosting;

	const targetSpeed = input.brake
		? BRAKE_TARGET_SPEED
		: boosting
			? sim.stats.boostSpeed
			: sim.stats.topSpeed;
	const accel = boosting
		? 245 * sim.stats.launchAccelMult
		: input.brake
			? 260
			: 78 * sim.stats.launchAccelMult;
	if (sim.speedKmh < targetSpeed) {
		sim.speedKmh = Math.min(targetSpeed, sim.speedKmh + accel * dt);
	} else {
		sim.speedKmh = Math.max(targetSpeed, sim.speedKmh - 140 * dt);
	}
	if (sim.speedKmh > sim.topSpeedKmh) sim.topSpeedKmh = sim.speedKmh;

	const nextGear = Math.min(sim.stats.maxGear, Math.max(1, Math.ceil(sim.speedKmh / 62)));
	if (nextGear > sim.gear) sim.events.gearShiftUp = true;
	else if (nextGear < sim.gear && input.brake) sim.events.gearShiftBackfire = true;
	sim.gear = nextGear;

	const isDrifting = Math.abs(sim.vx) > sim.stats.handling * 0.45 && sim.speedKmh > 190;
	const regenRate =
		sim.stats.passiveNitroRegenPerSec * (isDrifting ? sim.stats.driftNitroFillMult : 1);
	sim.nitro = boosting
		? Math.max(0, sim.nitro - sim.stats.nitroDrainPerSec * dt)
		: Math.min(sim.stats.maxNitro, sim.nitro + regenRate * dt);
	if (boosting) sim.shake = Math.max(sim.shake, 0.14);

	sim.distanceKm += (sim.speedKmh / 3600) * dt;
	const heatCfg = HEAT_TIERS[sim.heat - 1];
	const scoreMult = (boosting ? 1.8 : 0.85) * (1 + sim.combo * 0.2) * heatCfg.scoreMult;
	sim.score += sim.speedKmh * dt * scoreMult * (sim.frenzyTimer > 0 ? 2 : 1);

	if (sim.distanceKm >= sim.nextCheckpointKm) {
		sim.nextCheckpointKm += 1.0;
		sim.events.checkpoint = true;
	}

	sim.heatProgress += (dt * sim.stats.heatRateMult) / 26;
	const nextHeat = Math.min(5, 1 + Math.floor(sim.distanceKm / 0.9 + sim.heatProgress)) as
		1 | 2 | 3 | 4 | 5;
	if (nextHeat > sim.heat) {
		sim.heat = nextHeat;
		sim.events.heatUp = true;
		pushCallout(sim, `HEAT LEVEL ★${sim.heat}`, 'crimson');
	}

	sim.curveTimer -= dt;
	if (sim.curveTimer <= 0) {
		sim.curveTimer = 4.2 + nextRandom(sim) * 3.8;
		sim.targetCurve = (nextRandom(sim) * 2 - 1) * district.maxCurve;
	}
	sim.curve += (sim.targetCurve - sim.curve) * Math.min(1, dt * 0.72);

	const wobble = sim.spikeWobbleTimer > 0 ? Math.sin(sim.sirenClock * 18) * 5.2 : 0;
	const steerDir = (input.steerRight ? 1 : 0) - (input.steerLeft ? 1 : 0);
	const targetVx = steerDir * sim.stats.handling + wobble;
	const steerResponse = sim.stats.isF1 ? 16.8 : 11.5;
	sim.vx += (targetVx - sim.vx) * Math.min(1, dt * steerResponse);
	const centrifugal = sim.stats.curveImmunity
		? 0
		: -sim.curve * (sim.speedKmh / 320) * (3.1 / sim.stats.driftGrip);
	sim.roadX += (sim.vx + centrifugal) * dt;

	const wallLimit = computeRoadHalfLimit(sim.stats.carHalfWidth);
	if (Math.abs(sim.roadX) > wallLimit) {
		const side = Math.sign(sim.roadX);
		const impactSpeed = Math.abs(sim.vx);
		sim.roadX = side * wallLimit;
		const restitution = impactSpeed >= 10 ? 0.45 : 0.18;
		sim.vx = -side * Math.max(1.2, impactSpeed * restitution);
		sim.yawKick = -side * Math.min(0.24, 0.04 + impactSpeed * 0.01);
		sim.tilt += side * Math.min(sim.stats.isF1 ? 0.04 : 0.14, impactSpeed * 0.008);

		const scrapeLoss = (16 + impactSpeed * 1.4) * sim.stats.driftSpeedLossMult;
		sim.speedKmh = Math.max(MIN_DRIVE_SPEED, sim.speedKmh - scrapeLoss * dt);
		if (impactSpeed >= 12) {
			sim.speedKmh = Math.max(MIN_DRIVE_SPEED, sim.speedKmh * 0.92);
		}
		if (sim.wallScrapeCd <= 0) {
			sim.events.scrape = true;
			pushSpark(
				sim,
				sim.roadX + side * sim.stats.carHalfWidth,
				0.65,
				0.4,
				impactSpeed >= 11 ? 12 : 4,
				0xf97316
			);
			if (impactSpeed >= 11) {
				sim.wallScrapeCd = 0.35;
				sim.shake = Math.max(sim.shake, Math.min(0.68, 0.25 + impactSpeed * 0.016));
				if (impactSpeed >= 18) sim.hitStop = Math.max(sim.hitStop, 0.03);
				if (sim.invulnTimer <= 0 && sim.shieldCharges <= 0) {
					const wallDmg = Math.max(
						2,
						Math.min(
							18,
							Math.round(
								(impactSpeed - 9) * 0.75 * sim.stats.wallScrapeDamageMult * sim.stats.damageMult
							)
						)
					);
					sim.hull = Math.max(0, sim.hull - wallDmg);
					sim.hitsTaken += 1;
					sim.invulnTimer = 0.45;
					pushCallout(sim, `RAIL SLAM -${wallDmg}%`, 'amber');
				}
			} else {
				sim.wallScrapeCd = 0.16;
			}
		}
	}

	const rollFactor = sim.stats.isF1 ? -0.022 : -0.13;
	const maxRoll = sim.stats.isF1 ? 0.06 : 0.26;
	sim.yawKick *= Math.exp(-9 * dt);
	sim.tilt += ((sim.vx / sim.stats.handling) * rollFactor - sim.tilt) * Math.min(1, dt * 10);
	sim.tilt = Math.max(-maxRoll, Math.min(maxRoll, sim.tilt));
	sim.pitch += ((boosting ? -0.035 : input.brake ? 0.03 : 0) - sim.pitch) * Math.min(1, dt * 10);

	updateSpawners(sim, district, dt);

	if (sim.hull <= 0) {
		finishGameOver(sim);
		return;
	}

	if (
		updateTraffic(sim, dt, boosting) ||
		updateCopsAndRoadblocks(sim, district, dt, boosting) ||
		updatePickupsAndHazards(sim, dt) ||
		updateChopperAndBoss(sim, district, dt, boosting)
	) {
		finishGameOver(sim);
		return;
	}

	if (sim.mode === 'campaign' && sim.distanceKm >= sim.targetKm) {
		finishStageClear(sim, district);
	}
}
