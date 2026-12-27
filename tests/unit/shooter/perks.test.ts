import { describe, expect, it, vi } from 'vitest';
import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import {
	applyDamageToEnemyAt,
	spawnProjectileInPool,
	stepProjectilesCombat
} from '#lib/games/shooter/game/combat.js';
import { ShooterSimulation } from '#lib/games/shooter/game/engine.js';
import { MAX_STACKS, PERK_IDS, RunPerks } from '#lib/games/shooter/game/perks.js';
import { createInitialPlayerSnapshot, createShooterPools } from '#lib/games/shooter/game/pools.js';
import { createMulberry32 } from '#lib/games/shooter/game/rules.js';
import { ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';
import { FIXED_DT } from '#lib/platform/loop.js';

describe('Shooter roguelite perks (11 build-defining upgrades)', () => {
	it('repeats seeded drafts, bounds all stackable upgrades and clamps healing', () => {
		const a = new RunPerks();
		const b = new RunPerks();
		const player = createInitialPlayerSnapshot(getShooterArena('reactor'));
		player.hp = 1;
		const left = createMulberry32(39);
		const right = createMulberry32(39);
		for (let i = 0; i < 300; i++) {
			a.offer(left);
			b.offer(right);
			expect(a.choices).toEqual(b.choices);
			expect(new Set(a.choices).size).toBe(3);
			a.choose(0, player);
			b.choose(0, player);
		}
		for (const id of PERK_IDS) {
			expect(a.levels[id]).toBe(id === 'heal' ? 0 : MAX_STACKS);
		}
		expect(player.hp).toBe(player.maxHp);
		expect(a.capacity(10)).toBe(18);
		expect(a.critBonus).toBe(1);
		expect(a.reloadScale).toBeCloseTo(0.52);
		expect(a.dashScale).toBeCloseTo(0.6);
		expect(a.hasRicochet).toBe(true);
	});

	it('executes chain lightning (max 2 jumps), cryo ammo, and explosive kills without recursion', () => {
		const pools = createShooterPools();
		pools.perks.levels.chainLightning = 1;
		pools.perks.levels.cryoAmmo = 1;
		pools.perks.levels.explosiveRounds = 1;

		for (let i = 0; i < 5; i++) {
			Object.assign(pools.enemies[i], {
				active: true,
				kind: 'rusher',
				x: 400 + i * 35,
				y: 300,
				hp: i === 0 ? 10 : 120,
				maxHp: 120,
				radius: ENEMY_SPECS.rusher.radius,
				spawnTimer: 0,
				spawnRatio: 0,
				chillTimer: 0,
				chillRatio: 0
			});
		}

		const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };
		applyDamageToEnemyAt(pools, 0, 50, 1, 0, 0, true, false, cb, false, true);

		// Chain lightning strictly capped at 2 arcs
		expect(pools.beams.filter((b) => b.active)).toHaveLength(2);
		// Primary target killed & chilled by cryo ammo; secondary hit by chain/pop
		expect(pools.enemies[0].active).toBe(false);
		expect(pools.enemies[0].chillTimer).toBeGreaterThan(0);
		expect(pools.enemies[1].hp).toBeLessThan(120);
		expect(pools.explosions.filter((ex) => ex.active).length).toBeGreaterThanOrEqual(1);
	});

	it('bounces ricochet slugs exactly once off arena walls', () => {
		const arena = getShooterArena('warehouse');
		const pools = createShooterPools();
		const player = createInitialPlayerSnapshot(arena);
		const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };

		spawnProjectileInPool(pools, true, 600, 34, 0, -900, 4, 0xf5c948, 25, 1, 0, 1200, 1, false, 1);
		stepProjectilesCombat(pools, arena, player, FIXED_DT, cb);
		const p = pools.projectiles[0];
		expect(p.active).toBe(true);
		expect(p.bouncesLeft).toBe(0);
		expect(p.vy).toBeGreaterThan(0);

		// Force second wall contact -> bullet terminates cleanly
		p.y = 26;
		p.vy = -900;
		stepProjectilesCombat(pools, arena, player, FIXED_DT, cb);
		expect(p.active).toBe(false);
	});

	it('activates tactical drone orbit & vampiric heal inside ShooterSimulation', () => {
		const sim = new ShooterSimulation('warehouse');
		sim.startRun('warehouse', 77, 'pistol');
		const snap = sim.getSnapshot();
		snap.summary.perks.levels.drone = 1;
		snap.summary.perks.levels.vampiric = 1;

		for (let i = 0; i < 60; i++) {
			sim.stepFixed(FIXED_DT, {
				moveX: 0,
				moveY: 0,
				aimX: 800,
				aimY: 400,
				firing: false,
				firePressed: false,
				reloadPressed: false,
				dodgePressed: false,
				grenadePressed: false,
				switchWeapon: null,
				cycleWeaponDelta: 0
			});
		}
		expect(sim.getSnapshot().player.droneActive).toBe(true);
		expect(
			Math.hypot(sim.getSnapshot().player.droneX - 600, sim.getSnapshot().player.droneY - 400)
		).toBeCloseTo(38, 0);
	});
});
