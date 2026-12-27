import { describe, expect, it, vi } from 'vitest';
import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import { damageBarrelInPool, stepBarrelsInPool } from '#lib/games/shooter/game/barrels.js';
import { stepEnemiesCombat } from '#lib/games/shooter/game/combat.js';
import { ShooterSimulation } from '#lib/games/shooter/game/engine.js';
import {
	createGrenadeState,
	stepGrenade,
	tryThrowGrenade
} from '#lib/games/shooter/game/gadgets.js';
import {
	ACTIVE_RELOAD_BONUS_MULT,
	ACTIVE_RELOAD_MIN
} from '#lib/games/shooter/game/player-step.js';
import type { ShooterInputFrame } from '#lib/games/shooter/game/types.js';
import {
	createInitialPlayerSnapshot,
	createShooterPools,
	resetBarrelsInPool
} from '#lib/games/shooter/game/pools.js';
import {
	CRYO_CHILL_SEC,
	CRYO_SLOW_MULT,
	ENEMY_SPECS,
	GRENADE_COOLDOWN_SEC,
	SHOCK_MAX_TARGETS,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';
import { FIXED_DT } from '#lib/platform/loop.js';

function idleInput(overrides: Partial<ShooterInputFrame> = {}): ShooterInputFrame {
	return {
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
		cycleWeaponDelta: 0,
		...overrides
	};
}

describe('Shooter gadgets & interactive arena props', () => {
	it('throws a frag grenade with cooldown, bounces once off walls, arcs, and detonates AoE', () => {
		const arena = getShooterArena('warehouse');
		const pools = createShooterPools();
		const g = createGrenadeState();

		expect(tryThrowGrenade(g, 600, 120, 600, 0, pools)).toBe(true);
		expect(g.active).toBe(true);
		expect(g.cooldownTimer).toBe(GRENADE_COOLDOWN_SEC);
		expect(pools.events.grenadeThrown).toBe(true);
		// Second throw blocked while active / cooling down
		expect(tryThrowGrenade(g, 600, 120, 600, 200, pools)).toBe(false);

		const enemy = pools.enemies[0];
		Object.assign(enemy, {
			active: true,
			kind: 'rusher',
			x: 600,
			y: 90,
			hp: 60,
			maxHp: 60,
			radius: ENEMY_SPECS.rusher.radius,
			spawnTimer: 0,
			spawnRatio: 0
		});

		const onDmg = vi.fn((idx: number, dmg: number) => {
			pools.enemies[idx].hp -= dmg;
		});

		let sawArc = false;
		let sawBounce = false;
		let prevVy = g.vy;
		for (let i = 0; i < 80; i++) {
			stepGrenade(g, arena, pools, FIXED_DT, onDmg);
			if (g.z > 10) sawArc = true;
			if (g.active && prevVy < 0 && g.vy > 0) sawBounce = true;
			prevVy = g.vy;
		}
		expect(sawArc).toBe(true);
		expect(sawBounce).toBe(true);
		expect(g.active).toBe(false);
		expect(pools.events.grenadeExploded).toBe(true);
		expect(onDmg).toHaveBeenCalled();
		expect(enemy.hp).toBeLessThan(60);
	});

	it('chills enemies via Cryo canister and slows them by 35%', () => {
		const arena = getShooterArena('warehouse');
		const pools = createShooterPools();
		resetBarrelsInPool(pools.barrels, arena);
		const cryo = pools.barrels.find((b) => b.active && b.kind === 'cryo');
		expect(cryo).toBeDefined();
		if (!cryo) return;

		const enemy = pools.enemies[0];
		Object.assign(enemy, {
			active: true,
			kind: 'rusher',
			x: cryo.x + 40,
			y: cryo.y,
			hp: 200,
			maxHp: 200,
			radius: ENEMY_SPECS.rusher.radius,
			spawnTimer: 0,
			spawnRatio: 0,
			chillTimer: 0,
			chillRatio: 0
		});

		damageBarrelInPool(pools, cryo, 50);
		stepBarrelsInPool(pools, FIXED_DT, (idx, dmg) => {
			pools.enemies[idx].hp -= dmg;
		});
		expect(enemy.chillTimer).toBeCloseTo(CRYO_CHILL_SEC);
		expect(enemy.chillRatio).toBe(1);

		// Compare 1-tick displacement of chilled vs unchilled rusher
		const normal = pools.enemies[1];
		Object.assign(normal, {
			active: true,
			kind: 'rusher',
			x: enemy.x,
			y: enemy.y + 80,
			hp: 200,
			maxHp: 200,
			radius: ENEMY_SPECS.rusher.radius,
			spawnTimer: 0,
			spawnRatio: 0,
			chillTimer: 0,
			chillRatio: 0
		});
		const player = createInitialPlayerSnapshot(arena);
		player.x = enemy.x - 200;
		player.y = enemy.y;
		const startX = enemy.x;
		const startY = enemy.y;
		const normalStartY = normal.y;
		const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };
		stepEnemiesCombat(pools, arena, player, FIXED_DT, cb);
		const chilledMove = Math.hypot(enemy.x - startX, enemy.y - startY);
		const normalMove = Math.hypot(normal.x - startX, normal.y - normalStartY);
		expect(chilledMove).toBeLessThan(normalMove * (CRYO_SLOW_MULT + 0.08));
	});

	it('arcs Shock Node lightning to at most 4 nearby enemies', () => {
		const arena = getShooterArena('warehouse');
		const pools = createShooterPools();
		resetBarrelsInPool(pools.barrels, arena);
		const shock = pools.barrels.find((b) => b.active && b.kind === 'shock');
		expect(shock).toBeDefined();
		if (!shock) return;

		for (let i = 0; i < 6; i++) {
			const e = pools.enemies[i];
			Object.assign(e, {
				active: true,
				kind: 'rusher',
				x: shock.x + (i - 2.5) * 28,
				y: shock.y + 30,
				hp: 200,
				maxHp: 200,
				radius: ENEMY_SPECS.rusher.radius,
				spawnTimer: 0,
				spawnRatio: 0
			});
		}

		const hitFn = vi.fn();
		damageBarrelInPool(pools, shock, 50);
		stepBarrelsInPool(pools, FIXED_DT, hitFn);
		expect(hitFn).toHaveBeenCalledTimes(SHOCK_MAX_TARGETS);
		expect(pools.beams.filter((b) => b.active)).toHaveLength(SHOCK_MAX_TARGETS);
	});

	it('supports Gears-style active reload sweet-spot boost and miss lockout', () => {
		const sim = new ShooterSimulation('warehouse');
		sim.startRun('warehouse', 11, 'pistol');
		// Fire one shot and begin reload
		sim.stepFixed(FIXED_DT, idleInput({ firePressed: true, firing: true }));
		sim.stepFixed(FIXED_DT, idleInput({ reloadPressed: true }));
		expect(sim.getSummary().reloading).toBe(true);

		// Advance until reload progress enters [45%, 65%] sweet spot
		while (sim.getSummary().reloadProgress < ACTIVE_RELOAD_MIN + 0.04) {
			sim.stepFixed(FIXED_DT, idleInput());
		}
		const activeEv = sim.stepFixed(FIXED_DT, idleInput({ reloadPressed: true }));
		expect(activeEv.activeReloadSuccess).toBe(true);
		expect(sim.getSummary().reloading).toBe(false);
		expect(sim.getSummary().mag).toBe(WEAPON_SPECS.pistol.magSize);
		expect(sim.getSummary().empoweredMag).toBe(true);

		// Fired projectile inherits +20% damage bonus (32 * 1.2 = 38.4 -> 38)
		const target = sim.getSnapshot().enemies.find((e) => e.active);
		expect(target).toBeDefined();
		const targetHpBefore = target ? Math.round(target.hpRatio * 100) : 0;
		const player = sim.getSnapshot().player;
		if (target) {
			Object.assign(target, {
				x: player.x + 80,
				y: player.y,
				prevX: player.x + 80,
				prevY: player.y,
				hp: 100,
				maxHp: 100,
				hpRatio: 1,
				spawnTimer: 0,
				spawnRatio: 0
			});
		}
		sim.stepFixed(
			FIXED_DT,
			idleInput({ firePressed: true, firing: true, aimX: player.x + 80, aimY: player.y })
		);
		const bullet = sim.getSnapshot().projectiles.find((p) => p.active && p.fromPlayer);
		expect(bullet).toBeDefined();
		let dealtDamage = 0;
		for (let i = 0; i < 15 && dealtDamage === 0; i++) {
			const ev = sim.stepFixed(FIXED_DT, idleInput({ aimX: player.x + 80, aimY: player.y }));
			for (const hit of ev.hits) {
				if (hit.damage > 0) dealtDamage = hit.damage;
			}
		}
		expect(dealtDamage).toBeGreaterThanOrEqual(Math.round(WEAPON_SPECS.pistol.damage * 1.2));
		expect(targetHpBefore).toBeGreaterThan(0);
		// Test miss lockout next
		sim.stepFixed(FIXED_DT, idleInput({ reloadPressed: true }));
		while (sim.getSummary().reloadProgress < 0.2) {
			sim.stepFixed(FIXED_DT, idleInput());
		}
		const failEv = sim.stepFixed(FIXED_DT, idleInput({ reloadPressed: true }));
		expect(failEv.activeReloadFailed).toBe(true);
		expect(sim.getSummary().activeReloadLocked).toBe(true);
		expect(ACTIVE_RELOAD_BONUS_MULT).toBe(1.2);
	});
});
