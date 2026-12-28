import {
	HEAT_TIERS,
	LANE_COUNT,
	LANE_XS,
	MAX_CALLOUTS_PER_FRAME,
	MAX_SPARKS_PER_FRAME,
	TRAFFIC_PALETTE
} from '#lib/games/midnight-apex/game/constants.js';
import { RUN_PERKS } from '#lib/games/midnight-apex/game/upgrades.js';
import type {
	CopKind,
	DistrictLevelDef,
	FrameCallout,
	HazardKind,
	MidnightApexSim,
	PickupKind,
	TrafficKind
} from '#lib/games/midnight-apex/game/types.js';

export function nextRandom(sim: MidnightApexSim): number {
	sim.rngState = (Math.imul(sim.rngState, 1664525) + 1013904223) >>> 0;
	return sim.rngState / 4294967296;
}

export function pushCallout(sim: MidnightApexSim, text: string, tone: FrameCallout['tone']): void {
	const idx = sim.events.calloutCount;
	if (idx >= MAX_CALLOUTS_PER_FRAME) return;
	sim.callouts[idx] = { text, tone };
	sim.events.calloutCount = idx + 1;
}

export function pushSpark(
	sim: MidnightApexSim,
	x: number,
	y: number,
	z: number,
	count: number,
	colorHex: number
): void {
	const idx = sim.events.sparkCount;
	if (idx >= MAX_SPARKS_PER_FRAME) return;
	const slot = sim.sparks[idx];
	slot.x = x;
	slot.y = y;
	slot.z = z;
	slot.count = count;
	slot.colorHex = colorHex;
	sim.events.sparkCount = idx + 1;
}

export function spawnTrafficCar(sim: MidnightApexSim, district: DistrictLevelDef): void {
	let slot = null;
	for (let i = 0; i < sim.traffic.length; i += 1) {
		if (!sim.traffic[i].active) {
			slot = sim.traffic[i];
			break;
		}
	}
	if (!slot) return;

	const lane = Math.floor(nextRandom(sim) * LANE_COUNT);
	const spawnZ = -260 - nextRandom(sim) * 35;
	for (let i = 0; i < sim.traffic.length; i += 1) {
		const other = sim.traffic[i];
		if (other.active && other.lane === lane && Math.abs(other.z - spawnZ) < 28) return;
	}

	const roll = nextRandom(sim);
	const haulerBias = district.stage === 3 ? 0.28 : district.stage >= 4 ? 0.2 : 0.14;
	let kind: TrafficKind = 'coupe';
	let width = 2.0;
	let len = 4.4;
	if (roll < haulerBias) {
		kind = 'hauler';
		width = 2.38;
		len = 8.4;
	} else if (roll < haulerBias + 0.34) {
		kind = 'suv';
		width = 2.15;
		len = 4.9;
	}

	slot.active = true;
	slot.wrecked = false;
	slot.nearMissed = false;
	slot.whooshed = false;
	slot.kind = kind;
	slot.lane = lane;
	slot.targetLane = lane;
	slot.laneChangeTimer = 2.2 + nextRandom(sim) * 3.5;
	slot.laneSignalDir = 0;
	slot.roadX = LANE_XS[lane];
	slot.z = spawnZ;
	slot.y = 0;
	slot.width = width;
	slot.len = len;
	slot.colorIndex = Math.floor(nextRandom(sim) * TRAFFIC_PALETTE.length);
	slot.speedKmh =
		kind === 'hauler' ? 85 + nextRandom(sim) * 20 : 100 + nextRandom(sim) * 65 + sim.heat * 7;
	slot.vx = 0;
	slot.vy = 0;
	slot.vz = 0;
	slot.rx = 0;
	slot.ry = 0;
}

export function spawnCopUnit(sim: MidnightApexSim): void {
	let slot = null;
	for (let i = 0; i < sim.cops.length; i += 1) {
		if (!sim.cops[i].active) {
			slot = sim.cops[i];
			break;
		}
	}
	if (!slot) return;

	let kind: CopKind = 'cruiser';
	let maxHp = 95 + sim.heat * 18;
	if (sim.heat >= 4 && nextRandom(sim) < 0.65) {
		kind = 'blackops';
		maxHp = 165;
	} else if (sim.heat >= 3 && nextRandom(sim) < 0.5) {
		kind = 'swat';
		maxHp = 220;
	}

	slot.active = true;
	slot.wrecked = false;
	slot.kind = kind;
	// Pick a clear outer lane behind the player so cops never pop inside active traffic.
	const preferred = sim.roadX > 0 ? [0, 1, 3, 2] : [3, 2, 0, 1];
	let chosenLane = preferred[0];
	for (let p = 0; p < preferred.length; p += 1) {
		const cand = preferred[p];
		let blocked = false;
		for (let i = 0; i < sim.traffic.length; i += 1) {
			const other = sim.traffic[i];
			if (other.active && Math.abs(other.roadX - LANE_XS[cand]) < 2.2 && other.z > -10) {
				blocked = true;
				break;
			}
		}
		if (!blocked) {
			chosenLane = cand;
			break;
		}
	}
	slot.roadX = LANE_XS[chosenLane];
	slot.z = 36;
	slot.y = 0;
	slot.hp = maxHp;
	slot.maxHp = maxHp;
	slot.ramCd = 0;
	slot.stunTimer = 0;
	slot.spikeDropTimer = 4.5 + nextRandom(sim) * 3.5;
	slot.vx = 0;
	slot.vy = 0;
	slot.vz = 0;
	slot.ry = 0;
	slot.rz = 0;
	pushCallout(
		sim,
		kind === 'blackops'
			? 'BLACK-OPS INTERCEPTOR!'
			: kind === 'swat'
				? 'SWAT ENFORCER INBOUND!'
				: 'INTERCEPTOR INCOMING!',
		'crimson'
	);
	sim.events.bossWarning = false;
}

export function spawnPickup(sim: MidnightApexSim): void {
	let slot = null;
	for (let i = 0; i < sim.pickups.length; i += 1) {
		if (!sim.pickups[i].active) {
			slot = sim.pickups[i];
			break;
		}
	}
	if (!slot) return;

	const roll = nextRandom(sim);
	let kind: PickupKind;
	if (roll < 0.24) kind = 'nitro';
	else if (roll < 0.46) kind = 'cash';
	else if (roll < 0.62) kind = 'repair';
	else if (roll < 0.72) kind = 'emp';
	else if (roll < 0.82) kind = 'shield';
	else kind = 'frenzy';

	const lane = Math.floor(nextRandom(sim) * LANE_COUNT);
	slot.active = true;
	slot.kind = kind;
	slot.roadX = LANE_XS[lane];
	slot.z = -245 - nextRandom(sim) * 30;
	slot.spinPhase = nextRandom(sim) * Math.PI * 2;
}

export function spawnHazard(
	sim: MidnightApexSim,
	district: DistrictLevelDef,
	forcedKind?: HazardKind,
	forcedX?: number,
	forcedZ?: number
): void {
	let slot = null;
	for (let i = 0; i < sim.hazards.length; i += 1) {
		if (!sim.hazards[i].active) {
			slot = sim.hazards[i];
			break;
		}
	}
	if (!slot) return;

	const heatCfg = HEAT_TIERS[sim.heat - 1];
	const lane = Math.floor(nextRandom(sim) * LANE_COUNT);
	let kind: HazardKind;
	if (forcedKind) {
		kind = forcedKind;
	} else {
		const roll = nextRandom(sim);
		if (roll < 0.46) kind = 'boost_pad';
		else if (heatCfg.spikes && roll < 0.76) kind = 'spike_strip';
		else if (district.stage >= 3) kind = 'lane_closure';
		else kind = 'boost_pad';
	}

	slot.active = true;
	slot.kind = kind;
	slot.lane = lane;
	slot.roadX = forcedX ?? LANE_XS[lane];
	slot.z = forcedZ ?? -235 - nextRandom(sim) * 30;
	slot.fuseTimer = kind === 'emp_mine' ? 1.2 : 0;
	slot.triggered = false;
}

export function spawnRoadblock(sim: MidnightApexSim): void {
	let slot = null;
	for (let i = 0; i < sim.roadblocks.length; i += 1) {
		if (!sim.roadblocks[i].active) {
			slot = sim.roadblocks[i];
			break;
		}
	}
	if (!slot) return;
	slot.active = true;
	slot.z = -255;
	slot.gapLane = Math.floor(nextRandom(sim) * LANE_COUNT);
	slot.warned = false;
	slot.disabled = false;
	slot.hit = false;
	pushCallout(sim, 'LASER ROADBLOCK AHEAD', 'crimson');
}

export function populatePerkChoices(sim: MidnightApexSim): void {
	const available: string[] = [];
	for (let i = 0; i < RUN_PERKS.length; i += 1) {
		const id = RUN_PERKS[i].id;
		if (!sim.activePerkIds.includes(id)) available.push(id);
	}
	const pool = available.length >= 3 ? available : RUN_PERKS.map((p) => p.id);
	sim.perkChoices.length = 0;
	while (sim.perkChoices.length < 3 && pool.length > 0) {
		const pickIdx = Math.floor(nextRandom(sim) * pool.length);
		const picked = pool.splice(pickIdx, 1)[0];
		if (picked) sim.perkChoices.push(picked);
	}
}
