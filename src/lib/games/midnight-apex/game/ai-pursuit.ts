import {
	HEAT_TIERS,
	LANE_COUNT,
	LANE_XS,
	ROAD_HALF_LIMIT,
	WORLD_SPEED_SCALE
} from '#lib/games/midnight-apex/game/constants.js';
import {
	nextRandom,
	pushCallout,
	pushSpark,
	spawnHazard
} from '#lib/games/midnight-apex/game/spawner.js';
import type {
	CopEntity,
	DistrictLevelDef,
	MidnightApexSim,
	TrafficEntity
} from '#lib/games/midnight-apex/game/types.js';

function applyHullDamage(sim: MidnightApexSim, rawDmg: number, label: string): boolean {
	if (sim.invulnTimer > 0) return false;
	if (sim.shieldCharges > 0) {
		sim.shieldCharges -= 1;
		sim.invulnTimer = 0.75;
		sim.shake = Math.max(sim.shake, 0.45);
		pushCallout(sim, 'AEGIS SHIELD ABSORBED', 'cyan');
		pushSpark(sim, sim.roadX, 1.1, -0.8, 16, 0x38bdf8);
		return false;
	}
	const dmg = Math.max(1, Math.round(rawDmg * sim.stats.damageMult));
	sim.hull = Math.max(0, sim.hull - dmg);
	sim.hitsTaken += 1;
	sim.combo = 0;
	sim.comboTimer = 0;
	sim.invulnTimer = 0.85;
	sim.shake = Math.max(sim.shake, 0.8);
	sim.events.heavyCrash = true;
	pushCallout(sim, `${label} -${dmg}%`, 'crimson');
	return sim.hull <= 0;
}

function wreckTraffic(t: TrafficEntity, pushDir: number, vz: number, vy = 10): void {
	t.wrecked = true;
	t.vx = pushDir * 24;
	t.vy = vy;
	t.vz = vz;
	t.rx = 6;
	t.ry = 8;
}

export function updateTraffic(sim: MidnightApexSim, dt: number, boosting: boolean): boolean {
	for (let i = 0; i < sim.traffic.length; i += 1) {
		const t = sim.traffic[i];
		if (!t.active) continue;
		if (t.wrecked) {
			t.vy -= 28 * dt;
			t.roadX += t.vx * dt;
			t.y += t.vy * dt;
			t.z += t.vz * dt;
			if (t.z > 40 || t.y < -10) t.active = false;
			continue;
		}

		// SUV telegraph lane shift
		if (t.kind === 'suv' && t.z < -28 && t.z > -160) {
			t.laneChangeTimer -= dt;
			if (t.laneChangeTimer <= 0.8 && t.laneSignalDir === 0) {
				const dir = nextRandom(sim) < 0.5 ? -1 : 1;
				const nextLane = t.lane + dir;
				if (nextLane >= 0 && nextLane < LANE_COUNT) {
					t.targetLane = nextLane;
					t.laneSignalDir = dir;
				} else {
					t.laneChangeTimer = 3.0;
				}
			}
			if (t.laneChangeTimer <= 0) {
				const targetX = LANE_XS[t.targetLane];
				const dxLane = targetX - t.roadX;
				t.roadX += Math.sign(dxLane) * Math.min(Math.abs(dxLane), 6.2 * dt);
				if (Math.abs(dxLane) < 0.08) {
					t.lane = t.targetLane;
					t.laneSignalDir = 0;
					t.laneChangeTimer = 3.2 + nextRandom(sim) * 2.5;
				}
			}
		}

		t.z += (sim.speedKmh - t.speedKmh) * WORLD_SPEED_SCALE * dt;
		if (!t.whooshed && t.z > -2 && t.z < 5) {
			t.whooshed = true;
			if (sim.speedKmh > 175) {
				sim.events.trafficWhoosh = t.kind === 'hauler' ? 2 : 1;
			}
		}

		const hitW = (t.width * 0.5 + 0.92) * sim.stats.hitboxScale;
		if (!t.nearMissed && t.z > -1.5 && t.z < 4.5 && sim.speedKmh > 185) {
			const dx = Math.abs(sim.roadX - t.roadX);
			if (dx >= hitW && dx < hitW + 1.85) {
				t.nearMissed = true;
				sim.nearMissCount += 1;
				sim.combo = Math.min(sim.stats.maxCombo, sim.combo + 1);
				if (sim.combo > sim.maxComboReached) sim.maxComboReached = sim.combo;
				sim.comboTimer = sim.stats.comboWindowSec;
				const heatMult = HEAT_TIERS[sim.heat - 1].scoreMult;
				const bonus = Math.round(350 * sim.combo * heatMult * (sim.frenzyTimer > 0 ? 2 : 1));
				sim.score += bonus;
				sim.nitro = Math.min(sim.stats.maxNitro, sim.nitro + sim.stats.nearMissNitroGain);
				sim.shake = Math.max(sim.shake, 0.2);
				sim.events.nearMissStep = Math.min(5, sim.combo);
				pushCallout(sim, `NEAR MISS ×${sim.combo} (+${bonus})`, 'amber');
			}
		}

		const hitL = t.len * 0.5 + 2.05;
		if (sim.phaseCloakTimer > 0 || Math.abs(t.z) >= hitL || Math.abs(sim.roadX - t.roadX) >= hitW) {
			if (t.z > 34) t.active = false;
			continue;
		}

		const pushDir = sim.roadX < t.roadX ? -1 : 1;
		const canPlow = boosting && (t.kind === 'coupe' || (t.kind === 'suv' && sim.stats.plowSuvSafe));
		if (canPlow) {
			wreckTraffic(t, -pushDir, -18, 11);
			sim.score += 600;
			sim.runCash += 75 * sim.stats.bountyMult;
			if (!sim.stats.plowSuvSafe) sim.hull = Math.max(1, sim.hull - 5);
			sim.shake = Math.max(sim.shake, 0.52);
			sim.events.takedown = true;
			pushSpark(sim, t.roadX, 1.2, t.z, 20, 0x38bdf8);
			pushCallout(sim, 'TRAFFIC SMASH +600', 'cyan');
		} else {
			sim.speedKmh = Math.max(115, sim.speedKmh * 0.58);
			sim.roadX = Math.max(-ROAD_HALF_LIMIT, Math.min(ROAD_HALF_LIMIT, sim.roadX + pushDir * 2.1));
			wreckTraffic(t, -pushDir, -10, 8);
			pushSpark(sim, sim.roadX, 1.0, -1.5, 22, 0xf97316);
			const dmg = t.kind === 'hauler' ? 28 : 16 + sim.speedKmh / 24;
			if (applyHullDamage(sim, dmg, 'IMPACT')) return true;
		}
		if (t.z > 34) t.active = false;
	}
	return false;
}

function resolveCopCollision(sim: MidnightApexSim, c: CopEntity, boosting: boolean): boolean {
	if (Math.abs(c.z) >= 4.4 || Math.abs(sim.roadX - c.roadX) >= 2.22 || c.ramCd > 0) {
		return false;
	}
	c.ramCd = 0.45;
	const slamming = boosting || Math.abs(sim.vx) > 9;
	if (!slamming) {
		sim.roadX = Math.max(
			-ROAD_HALF_LIMIT,
			Math.min(ROAD_HALF_LIMIT, sim.roadX + (sim.roadX >= c.roadX ? 1 : -1) * 2.3)
		);
		pushSpark(sim, sim.roadX, 0.9, 0, 14, 0xf43f5e);
		return applyHullDamage(sim, c.kind === 'swat' ? 16 : 11, 'SIDESWIPE');
	}

	const dmg = (boosting ? 95 : 55) * sim.stats.ramPower;
	c.hp -= dmg;
	pushSpark(sim, (sim.roadX + c.roadX) * 0.5, 1.0, c.z, 22, 0x38bdf8);
	sim.shake = Math.max(sim.shake, 0.62);
	if (c.hp > 0) {
		c.roadX = Math.max(
			-ROAD_HALF_LIMIT,
			Math.min(ROAD_HALF_LIMIT, c.roadX + (c.roadX >= sim.roadX ? 1 : -1) * 3.1)
		);
		sim.events.scrape = true;
		pushCallout(sim, 'SLAMMED INTERCEPTOR', 'cyan');
		return false;
	}

	c.wrecked = true;
	c.vx = (c.roadX >= sim.roadX ? 1 : -1) * 28;
	c.vy = 13;
	c.vz = 14;
	c.ry = 11;
	c.rz = 5;
	const scoreBonus = c.kind === 'blackops' ? 6000 : c.kind === 'swat' ? 4500 : 2500;
	const cashBonus = c.kind === 'blackops' ? 900 : c.kind === 'swat' ? 650 : 400;
	sim.takedowns += 1;
	sim.score += scoreBonus;
	sim.runCash += cashBonus * sim.stats.bountyMult;
	sim.nitro = sim.stats.maxNitro;
	sim.hitStop = 0.14;
	sim.shake = Math.max(sim.shake, 0.95);
	sim.events.takedown = true;
	pushCallout(sim, `TAKEDOWN +${scoreBonus.toLocaleString()}`, 'gold');
	return false;
}

export function updateCopsAndRoadblocks(
	sim: MidnightApexSim,
	district: DistrictLevelDef,
	dt: number,
	boosting: boolean
): boolean {
	for (let i = 0; i < sim.cops.length; i += 1) {
		const c = sim.cops[i];
		if (!c.active) continue;
		if (c.wrecked) {
			c.vy -= 28 * dt;
			c.roadX += c.vx * dt;
			c.y += c.vy * dt;
			c.z += c.vz * dt;
			if (c.z > 45 || c.y < -12) c.active = false;
			continue;
		}
		if (c.ramCd > 0) c.ramCd -= dt;
		if (c.stunTimer > 0) {
			c.stunTimer -= dt;
			c.z += 22 * dt;
			if (c.z > 36) c.active = false;
			continue;
		}

		const targetZ = boosting ? 8.5 : c.kind === 'blackops' ? -0.5 : -1.2;
		c.z += (targetZ - c.z) * Math.min(1, dt * 1.9);
		const dx = sim.roadX - c.roadX;
		const pursue = c.kind === 'blackops' ? 8.5 : Math.abs(c.z) < 5 ? 6.2 : 9.4;
		c.roadX += Math.sign(dx) * Math.min(Math.abs(dx), pursue * dt);

		if (c.kind === 'blackops' && sim.heat >= 4) {
			c.spikeDropTimer -= dt;
			if (c.spikeDropTimer <= 0) {
				c.spikeDropTimer = 5.5 + nextRandom(sim) * 3;
				spawnHazard(sim, district, 'spike_strip', c.roadX, c.z + 4);
			}
		}
		if (resolveCopCollision(sim, c, boosting)) return true;
	}

	for (let i = 0; i < sim.roadblocks.length; i += 1) {
		const rb = sim.roadblocks[i];
		if (!rb.active) continue;
		rb.z += sim.speedKmh * WORLD_SPEED_SCALE * dt;
		if (rb.z > 24) {
			rb.active = false;
			continue;
		}
		if (rb.hit || rb.disabled || Math.abs(rb.z) >= 2.8) continue;
		const gapX = LANE_XS[rb.gapLane];
		if (Math.abs(sim.roadX - gapX) < 2.25) continue;
		rb.hit = true;
		pushSpark(sim, sim.roadX, 1.0, 0, 26, 0xf43f5e);
		if (boosting) {
			rb.disabled = true;
			sim.speedKmh = Math.max(130, sim.speedKmh * 0.72);
			sim.score += 400;
			pushCallout(sim, 'BARRIER BREACHED +400', 'amber');
		} else {
			sim.speedKmh = Math.max(110, sim.speedKmh * 0.55);
			if (applyHullDamage(sim, 22, 'ROADBLOCK')) return true;
		}
	}
	return false;
}

export function updateChopperAndBoss(
	sim: MidnightApexSim,
	district: DistrictLevelDef,
	dt: number,
	boosting: boolean
): boolean {
	const heatCfg = HEAT_TIERS[sim.heat - 1];
	sim.chopper.active = heatCfg.chopper && sim.screen === 'racing';
	if (sim.chopper.active) {
		sim.chopper.roadX += (sim.roadX - sim.chopper.roadX) * Math.min(1, dt * 1.4);
		sim.chopper.spotlightX = sim.chopper.roadX;
		sim.chopper.dropTimer -= dt;
		if (sim.chopper.dropTimer <= 0) {
			sim.chopper.dropTimer = 4.2 + nextRandom(sim) * 2.0;
			spawnHazard(sim, district, 'emp_mine', sim.roadX, -58);
		}
	}

	const bossSpec = district.boss;
	if (!bossSpec || sim.mode !== 'campaign' || sim.boss.defeated) return false;
	if (!sim.boss.entered && sim.distanceKm >= sim.targetKm * 0.72) {
		sim.boss.active = true;
		sim.boss.entered = true;
		sim.boss.phase = 1;
		sim.boss.phaseTransitionTimer = 0;
		sim.boss.hp = bossSpec.maxHp;
		sim.boss.maxHp = bossSpec.maxHp;
		sim.boss.roadX = 0;
		sim.boss.targetX = LANE_XS[1];
		sim.boss.z = -180;
		sim.boss.swayTimer = 2.0;
		sim.boss.empCooldown = 4.5;
		sim.boss.ramCd = 0;
		sim.boss.name = bossSpec.name;
		sim.boss.bodyHex = bossSpec.bodyHex;
		sim.boss.accentHex = bossSpec.accentHex;
		sim.boss.spoiler = bossSpec.spoiler;
		sim.events.bossWarning = true;
		pushCallout(sim, `BOSS RIVAL: ${bossSpec.name}`, 'crimson');
	}
	if (!sim.boss.active) return false;

	if (sim.boss.phaseTransitionTimer > 0) {
		sim.boss.phaseTransitionTimer = Math.max(0, sim.boss.phaseTransitionTimer - dt);
		return false;
	}

	const targetZ = boosting ? -6.5 : -13;
	sim.boss.z += (targetZ - sim.boss.z) * Math.min(1, dt * 1.4);
	sim.boss.swayTimer -= dt;
	if (sim.boss.swayTimer <= 0) {
		sim.boss.swayTimer = sim.boss.phase === 2 ? 1.15 : 1.9;
		sim.boss.targetX = LANE_XS[Math.floor(nextRandom(sim) * LANE_COUNT)];
	}
	const swayRate = sim.boss.phase === 2 ? 10.5 : 7.0;
	const bx = sim.boss.targetX - sim.boss.roadX;
	sim.boss.roadX += Math.sign(bx) * Math.min(Math.abs(bx), swayRate * dt);

	if (sim.boss.ramCd > 0) sim.boss.ramCd -= dt;
	if (
		Math.abs(sim.boss.z) < 6.0 &&
		Math.abs(sim.roadX - sim.boss.roadX) < 2.55 &&
		sim.boss.ramCd <= 0
	) {
		sim.boss.ramCd = 0.55;
		const hitDmg = (boosting ? 115 : 60) * sim.stats.ramPower;
		sim.boss.hp = Math.max(0, sim.boss.hp - hitDmg);
		sim.shake = Math.max(sim.shake, 0.72);
		pushSpark(sim, sim.boss.roadX, 1.1, sim.boss.z, 26, 0xfbbf24);
		sim.events.takedown = true;

		if (bossSpec.twoPhase && sim.boss.phase === 1 && sim.boss.hp <= sim.boss.maxHp * 0.5) {
			sim.boss.phase = 2;
			sim.boss.hp = Math.max(1, sim.boss.hp);
			sim.boss.phaseTransitionTimer = 1.0;
			sim.events.empBlast = true;
			pushCallout(sim, `${bossSpec.name} PHASE 2 OVERDRIVE`, 'gold');
			return false;
		}
		if (sim.boss.hp <= 0) {
			sim.boss.active = false;
			sim.boss.defeated = true;
			sim.takedowns += 1;
			sim.score += 12000;
			sim.runCash += bossSpec.bountyCash * sim.stats.bountyMult;
			sim.hitStop = 0.16;
			sim.shake = Math.max(sim.shake, 1.0);
			pushCallout(
				sim,
				`${bossSpec.name} DEFEATED +$${bossSpec.bountyCash.toLocaleString()}`,
				'gold'
			);
			return false;
		}
		pushCallout(sim, `BOSS HIT -${Math.round(hitDmg)}`, 'amber');
	}

	if (sim.boss.phase === 2) {
		sim.boss.empCooldown -= dt;
		if (sim.boss.empCooldown <= 0) {
			sim.boss.empCooldown = 4.2;
			spawnHazard(sim, district, 'emp_mine', sim.roadX, -42);
		}
	}
	return false;
}
