import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import { stepPlayerBullets } from '#lib/games/nebula-dash/game/combat.js';
import {
	computeWaveScaling,
	spawnEnemy,
	stepEnemyAI
} from '#lib/games/nebula-dash/game/enemies.js';
import { applyPlayerDamage, resolveEnemyDeath } from '#lib/games/nebula-dash/game/resolution.js';
import {
	createDropPacer,
	PERMANENT_DROP_UNLOCK_SEC,
	POWERUP_DROP_COOLDOWN_S1,
	POWERUP_GRACE_KILLS,
	POWERUP_GRACE_SEC,
	spawnEnemyDrops
} from '#lib/games/nebula-dash/game/pickups-fx.js';
import { buildScriptedWaveQueue } from '#lib/games/nebula-dash/game/stage-scripts.js';
import { applySentinelShieldMitigation } from '#lib/games/nebula-dash/game/enemy-ai-special.js';
import { createEmptyFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import { FLEET_SHIP_ORDER } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import { createFreshPlayer, createStatsScratch } from '#lib/games/nebula-dash/game/player.js';
import { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import { CAMPAIGN_SECTORS } from '#lib/games/nebula-dash/game/sectors.js';
import {
	applyArmorMelt,
	applyGravityPull,
	applyIgniteBurn,
	eraseEnemyBulletsInRadius,
	fireFleetUltimate,
	getArmorMeltMultiplier,
	stepEnemySpecialStatus,
	triggerMegaNukeBomb,
	triggerTeslaStormArc,
	type EnemyStatusState
} from '#lib/games/nebula-dash/game/weapon-specials.js';

describe('nebula-dash weapon specials, new enemies, and Leviathan boss', () => {
	it('ticks Armor Melt, Burn DoT, bullet eraser, gravity vortex, and 4-target Tesla stun chain', () => {
		const status: EnemyStatusState = {
			armorMeltStacks: 0,
			armorMeltTimer: 0,
			burnTimer: 0,
			burnDps: 0
		};
		applyArmorMelt(status);
		applyArmorMelt(status);
		expect(getArmorMeltMultiplier(status)).toBeCloseTo(1.3);
		applyIgniteBurn(status, 20);
		let burned = 0;
		stepEnemySpecialStatus(status, 1.0, (d) => {
			burned += d;
		});
		expect(burned).toBeCloseTo(20);

		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const rng = () => 0.5;
		const eb = pools.acquire(pools.enemyBullets);
		expect(eb).not.toBeNull();
		if (eb) {
			eb.x = 200;
			eb.y = 200;
			eb.radius = 6;
		}
		expect(eraseEnemyBulletsInRadius(pools, rng, 200, 200, 60, '#5fb4ad')).toBe(1);

		const diff = DIFFICULTIES.ace;
		const e1 = spawnEnemy(pools, 1, 'scout', 220, 200, 0, diff, rng);
		const e2 = spawnEnemy(pools, 2, 'scout', 280, 200, 0, diff, rng);
		const e3 = spawnEnemy(pools, 3, 'scout', 340, 200, 0, diff, rng);
		expect(e1 && e2 && e3).toBeTruthy();
		if (e1 && e2) {
			const beforeX = e2.x;
			applyGravityPull(pools, 200, 200, 150, 100, 0.5);
			expect(e2.x).toBeLessThan(beforeX);

			let hits = 0;
			const jumps = triggerTeslaStormArc(e1, 20, pools, rng, ev, (target) => {
				target.hp -= 10;
				hits += 1;
			});
			expect(jumps).toBe(2);
			expect(hits).toBe(2);
			expect(e2.stunTimer).toBeGreaterThan(0);
		}
	});

	it('executes Mega Nuke Bomb and all 8 ship-unique Active Ultimates safely', () => {
		const pools = new NebulaPools();
		const player = createFreshPlayer('valkyrie');
		const stats = createStatsScratch();
		const ev = createEmptyFrameEvents();
		const rng = () => 0.5;
		for (const shipId of FLEET_SHIP_ORDER) {
			pools.clearAll();
			fireFleetUltimate(shipId, player, stats, pools, rng, ev, (e, d) => {
				e.hp -= d;
			});
		}
		const eb = pools.acquire(pools.enemyBullets);
		if (eb) {
			eb.x = 380;
			eb.y = 400;
		}
		let nukeHits = 0;
		const e = spawnEnemy(pools, 10, 'gunship', 380, 260, 0, DIFFICULTIES.ace, rng);
		expect(e).not.toBeNull();
		triggerMegaNukeBomb(player, stats, pools, rng, ev, () => {
			nukeHits += 1;
		});
		expect(nukeHits).toBe(1);
		expect(eb?.active).toBe(false);
	});

	it('runs dart_kamikaze, sentinel_shield mitigation, minelayer_hazard, and Campaign Leviathan', () => {
		expect(applySentinelShieldMitigation('sentinel', 100, false)).toBe(50);
		expect(applySentinelShieldMitigation('sentinel', 100, true)).toBe(100);
		expect(CAMPAIGN_SECTORS[4].boss?.id).toBe('leviathan');

		const pools = new NebulaPools();
		const player = createFreshPlayer('valkyrie');
		const ev = createEmptyFrameEvents();
		const diff = DIFFICULTIES.veteran;
		const dart = spawnEnemy(pools, 1, 'dart', 200, 120, 0, diff, () => 0.5);
		const mine = spawnEnemy(pools, 2, 'minelayer', 360, 120, 0, diff, () => 0.5);
		expect(dart && mine).toBeTruthy();
		if (dart && mine) {
			mine.fireTimer = 0.01;
			stepEnemyAI(
				dart,
				player,
				diff,
				0.1,
				0.1,
				pools,
				() => 0.5,
				ev,
				() => 99,
				0,
				2,
				() => {}
			);
			stepEnemyAI(
				mine,
				player,
				diff,
				0.1,
				0.1,
				pools,
				() => 0.5,
				ev,
				() => 99,
				0,
				2,
				() => {}
			);
			expect(ev.mineDeploy).toBe(true);
		}
	});

	it('scales enemy HP, speed, fire rate, bullet speed, and elite bonus strictly on every wave', () => {
		const sequence = [
			[0, 0],
			[0, 1],
			[0, 2],
			[1, 0],
			[1, 1],
			[2, 0],
			[2, 1],
			[2, 2],
			[3, 0]
		] as const;
		let prev = computeWaveScaling(0, 0);
		for (let i = 1; i < sequence.length; i += 1) {
			const [s, w] = sequence[i];
			const curr = computeWaveScaling(s, w);
			expect(curr.hpMult).toBeGreaterThan(prev.hpMult);
			expect(curr.speedMult).toBeGreaterThan(prev.speedMult);
			expect(curr.fireRateMult).toBeGreaterThan(prev.fireRateMult);
			expect(curr.bulletSpeedMult).toBeGreaterThan(prev.bulletSpeedMult);
			expect(curr.eliteBonus).toBeGreaterThan(prev.eliteBonus);
			prev = curr;
		}

		// Spawned enemies in later waves of the same sector have strictly higher HP and tighter fireRate
		const pools = new NebulaPools();
		const diff = DIFFICULTIES.ace;
		const neverElite = () => 0.99;
		const w1 = spawnEnemy(pools, 1, 'scout', 200, 100, 0, diff, neverElite, 0);
		const w2 = spawnEnemy(pools, 2, 'scout', 260, 100, 0, diff, neverElite, 1);
		const w3 = spawnEnemy(pools, 3, 'scout', 320, 100, 0, diff, neverElite, 2);
		expect(w1 && w2 && w3).toBeTruthy();
		if (w1 && w2 && w3) {
			expect(w2.maxHp).toBeGreaterThan(w1.maxHp);
			expect(w3.maxHp).toBeGreaterThan(w2.maxHp);
			expect(w2.fireRate).toBeLessThan(w1.fireRate);
			expect(w3.fireRate).toBeLessThan(w2.fireRate);
		}

		// Scripted waves grow in enemy count across Wave 1 -> Wave 2 -> Wave 3
		const q1 = buildScriptedWaveQueue(0, 0, DIFFICULTIES.veteran);
		const q2 = buildScriptedWaveQueue(0, 1, DIFFICULTIES.veteran);
		const q3 = buildScriptedWaveQueue(0, 2, DIFFICULTIES.veteran);
		expect(q1 && q2 && q3).toBeTruthy();
		expect(q2?.length ?? 0).toBeGreaterThan(q1?.length ?? 0);
		expect(q3?.length ?? 0).toBeGreaterThan(q2?.length ?? 0);
	});

	it('gates early power-up drops, enforces drop cooldown, and locks permanent pickups until later waves', () => {
		const pools = new NebulaPools();
		const diff = DIFFICULTIES.veteran;
		const forcedDropRng = () => 0.01; // Always triggers drop + selects 'weapon' bonusRoll if allowed
		const elite = spawnEnemy(pools, 1, 'gunship', 300, 200, 0, diff, () => 0.0, 0);
		expect(elite).not.toBeNull();
		if (!elite) return;

		const countPowerups = () =>
			pools.pickups.filter((p) => p.active && p.kind !== 'scrap' && p.kind !== 'crystal').length;

		// 1. Inside early Wave 1 grace window -> zero power-up drops
		const pacer = createDropPacer();
		pacer.elapsedRunSec = 4;
		pacer.kills = 2;
		spawnEnemyDrops(pools, elite, 1, forcedDropRng, true, pacer);
		expect(countPowerups()).toBe(0);

		// 2. Past grace window, still early (< PERMANENT_DROP_UNLOCK_SEC, Wave 1) -> drops temporary pickup only, starts cooldown
		pacer.elapsedRunSec = POWERUP_GRACE_SEC + 1;
		pacer.kills = POWERUP_GRACE_KILLS + 1;
		spawnEnemyDrops(pools, elite, 1, forcedDropRng, true, pacer);
		const firstDrop = pools.pickups.find(
			(p) => p.active && p.kind !== 'scrap' && p.kind !== 'crystal'
		);
		expect(firstDrop).toBeDefined();
		expect(['magnet', 'powerup']).toContain(firstDrop?.kind);
		expect(['weapon', 'spread', 'missile', 'nuke']).not.toContain(firstDrop?.kind);
		expect(pacer.powerupCooldown).toBe(POWERUP_DROP_COOLDOWN_S1);

		// 3. While on cooldown -> blocked
		pools.clearPool(pools.pickups);
		spawnEnemyDrops(pools, elite, 1, forcedDropRng, true, pacer);
		expect(countPowerups()).toBe(0);

		// 4. Cooldown expired & past permanent unlock -> weapon upgrade allowed
		pacer.powerupCooldown = 0;
		pacer.elapsedRunSec = PERMANENT_DROP_UNLOCK_SEC + 2;
		spawnEnemyDrops(pools, elite, 1, forcedDropRng, true, pacer);
		const permDrop = pools.pickups.find(
			(p) => p.active && p.kind !== 'scrap' && p.kind !== 'crystal'
		);
		expect(permDrop?.kind).toBe('weapon');

		// 5. Fresh player starts below 100% EMP charge so Wave 1 cannot be instantly wiped at t=0
		const fresh = createFreshPlayer('valkyrie');
		expect(fresh.empCharge).toBeLessThan(100);
	});

	it('resets stale spriteKey and specialTag on pooled Ultimate bullets', () => {
		const pools = new NebulaPools();
		// Pollute every slot in playerBullets with stale sonic_eraser state
		for (const slot of pools.playerBullets) {
			slot.active = false;
			slot.spriteKey = 'wpn_sonic_wave';
			slot.specialTag = 'sonic_eraser';
		}
		const player = createFreshPlayer('valkyrie');
		const stats = createStatsScratch();
		const ev = createEmptyFrameEvents();
		const rng = () => 0.5;
		fireFleetUltimate('mk1_viper', player, stats, pools, rng, ev, (e, d) => {
			e.hp -= d;
		});
		const fired = pools.playerBullets.filter((b) => b.active);
		expect(fired.length).toBeGreaterThan(0);
		for (const b of fired) {
			expect(b.specialTag).not.toBe('sonic_eraser');
			expect(b.spriteKey).not.toBe('wpn_sonic_wave');
		}
	});

	it('applies critChance, executeBonus, phaseDodge, and deathAoeRatio passives deterministically', () => {
		const pools = new NebulaPools();
		const player = createFreshPlayer('valkyrie');
		player.critChance = 1;
		player.executeBonus = 0.5;
		const stats = createStatsScratch();
		stats.deathAoeRatio = 0.5;
		const ev = createEmptyFrameEvents();
		const rng = () => 0.2;

		const target = spawnEnemy(pools, 1, 'gunship', 300, 300, 0, DIFFICULTIES.ace, rng);
		const neighbor = spawnEnemy(pools, 2, 'gunship', 340, 300, 0, DIFFICULTIES.ace, rng);
		expect(target && neighbor).not.toBeNull();
		if (!target || !neighbor) return;

		target.hp = target.maxHp * 0.3;
		const startHp = target.hp;
		const b = pools.acquire(pools.playerBullets);
		expect(b).not.toBeNull();
		if (b) {
			b.x = target.x;
			b.y = target.y;
			b.prevX = target.x;
			b.prevY = target.y;
			b.vx = 0;
			b.vy = 0;
			b.damage = 10;
			b.radius = 6;
			b.pierce = 0;
			b.homing = false;
			b.cryo = 0;
			b.life = 1;
			b.isMine = false;
			b.specialTag = 'none';
			b.lastHitA = -1;
			b.lastHitB = -1;
			b.lastHitC = -1;
			b.lastHitD = -1;
		}
		stepPlayerBullets(pools, player, null, 1 / 60, rng, ev);
		// 10 * 1.5 (execute) * 1.75 (crit) = 26.25
		expect(startHp - target.hp).toBeCloseTo(26.25, 2);

		// Phase dodge evades incoming damage cleanly
		player.phaseDodge = 1;
		const hullBefore = player.hull;
		const shieldBefore = player.shield;
		expect(applyPlayerDamage(player, 25, pools, rng, ev)).toBe(false);
		expect(player.hull).toBe(hullBefore);
		expect(player.shield).toBe(shieldBefore);

		// Death AoE damages nearby enemy when target dies
		const neighborHpBefore = neighbor.hp;
		resolveEnemyDeath(target, 1, pools, stats, rng, ev);
		expect(neighbor.hp).toBeLessThan(neighborHpBefore);
	});
});
