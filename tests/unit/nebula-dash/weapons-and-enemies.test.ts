import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import { spawnEnemy, stepEnemyAI } from '#lib/games/nebula-dash/game/enemies.js';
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
});
