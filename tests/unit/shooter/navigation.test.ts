import { describe, expect, it, vi } from 'vitest';
import { getShooterArena, SHOOTER_ARENAS } from '#lib/games/shooter/game/arenas.js';
import { hasLineOfSight } from '#lib/games/shooter/game/collision.js';
import {
	spawnProjectileInPool,
	stepEnemiesCombat,
	stepProjectilesCombat
} from '#lib/games/shooter/game/combat.js';
import { ArenaNavigationGrid } from '#lib/games/shooter/game/navigation.js';
import { createInitialPlayerSnapshot, createShooterPools } from '#lib/games/shooter/game/pools.js';
import { computeWaveRoster } from '#lib/games/shooter/game/rules.js';
import { spawnWaveEnemyInPool } from '#lib/games/shooter/game/waves.js';
import { ENEMY_SPAWN_DELAY_SEC, ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';
import { FIXED_DT } from '#lib/platform/loop.js';

describe('Shooter flow-field navigation & spatial separation', () => {
	it('bakes walkable flow fields reaching player spawn from every enemy spawn across all 4 arenas', () => {
		const nav = new ArenaNavigationGrid();
		const dir = { x: 0, y: 0 };
		for (const arena of SHOOTER_ARENAS) {
			nav.configure(arena);
			expect(nav.isWorldPointBlocked(arena.playerSpawn.x, arena.playerSpawn.y)).toBe(false);
			nav.updateTarget(arena.playerSpawn.x, arena.playerSpawn.y, true);
			for (const spawn of arena.enemySpawns) {
				expect(nav.isWorldPointBlocked(spawn.x, spawn.y)).toBe(false);
				nav.sampleFlowDir(spawn.x, spawn.y, arena.playerSpawn.x, arena.playerSpawn.y, dir);
				expect(Math.hypot(dir.x, dir.y)).toBeCloseTo(1, 2);
			}
		}
	});

	it.each([
		['warehouse', 340, 400, 600, 400],
		['foundry', 600, 74, 600, 320],
		['reactor', 600, 180, 600, 400],
		['courtyard', 280, 355, 600, 355]
	] as const)(
		'routes an enemy behind %s cover around the obstacle within 2.5s',
		(arenaId, ex, ey, px, py) => {
			const arena = getShooterArena(arenaId);
			const nav = new ArenaNavigationGrid();
			nav.configure(arena);
			const pools = createShooterPools();
			const player = createInitialPlayerSnapshot(arena);
			player.x = px;
			player.y = py;

			const enemy = pools.enemies[0];
			Object.assign(enemy, {
				active: true,
				kind: 'rusher',
				prevX: ex,
				prevY: ey,
				x: ex,
				y: ey,
				radius: ENEMY_SPECS.rusher.radius,
				hp: 60,
				maxHp: 60
			});

			expect(hasLineOfSight(ex, ey, px, py, arena)).toBe(false);
			const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };
			let reachedLosOrHit = false;
			for (let tick = 0; tick < 150; tick++) {
				stepEnemiesCombat(pools, arena, player, FIXED_DT, cb, nav);
				const d = Math.hypot(enemy.x - px, enemy.y - py);
				if (d < 50 || hasLineOfSight(enemy.x, enemy.y, px, py, arena)) {
					reachedLosOrHit = true;
					break;
				}
			}
			expect(reachedLosOrHit).toBe(true);
		}
	);

	it('separates 16 tightly clustered rushers instead of collapsing into a single pixel', () => {
		const arena = getShooterArena('warehouse');
		const nav = new ArenaNavigationGrid();
		nav.configure(arena);
		const pools = createShooterPools();
		const player = createInitialPlayerSnapshot(arena);
		player.x = 600;
		player.y = 400;

		for (let i = 0; i < 16; i++) {
			const e = pools.enemies[i];
			Object.assign(e, {
				active: true,
				kind: 'rusher',
				prevX: 200,
				prevY: 400,
				x: 200 + (i % 4) * 2,
				y: 400 + Math.floor(i / 4) * 2,
				radius: ENEMY_SPECS.rusher.radius,
				hp: 50,
				maxHp: 50
			});
		}

		const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };
		for (let tick = 0; tick < 40; tick++) {
			stepEnemiesCombat(pools, arena, player, FIXED_DT, cb, nav);
		}

		let minPairDist = Infinity;
		let avgPairDist = 0;
		let pairs = 0;
		for (let i = 0; i < 16; i++) {
			for (let j = i + 1; j < 16; j++) {
				const d = Math.hypot(
					pools.enemies[i].x - pools.enemies[j].x,
					pools.enemies[i].y - pools.enemies[j].y
				);
				minPairDist = Math.min(minPairDist, d);
				avgPairDist += d;
				pairs += 1;
			}
		}
		avgPairDist /= pairs;
		expect(minPairDist).toBeGreaterThanOrEqual(ENEMY_SPECS.rusher.radius);
		expect(avgPairDist).toBeGreaterThan(40);
	});

	it('telegraphs spawning enemies as non-colliding for 0.9s and prevents spawn damage', () => {
		const arena = getShooterArena('warehouse');
		const pools = createShooterPools();
		const roster = computeWaveRoster(1);
		expect(spawnWaveEnemyInPool(pools, arena, 1, 0, roster, () => 0.1)).toBe(true);
		const enemy = pools.enemies[0];
		expect(enemy.spawnTimer).toBeCloseTo(ENEMY_SPAWN_DELAY_SEC);
		expect(enemy.spawnRatio).toBe(1);

		const player = createInitialPlayerSnapshot(arena);
		player.x = enemy.x;
		player.y = enemy.y;
		const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };

		// Fire straight through spawning enemy
		spawnProjectileInPool(pools, true, enemy.x - 10, enemy.y, 600, 0, 4, 0, 50, 1, 0, 100, 1);
		stepProjectilesCombat(pools, arena, player, FIXED_DT, cb);
		expect(enemy.hp).toBe(enemy.maxHp);

		// Advance 0.5s — still spawning, zero touch damage
		for (let i = 0; i < 30; i++) stepEnemiesCombat(pools, arena, player, FIXED_DT, cb);
		expect(enemy.spawnRatio).toBeGreaterThan(0);
		expect(cb.onPlayerHit).not.toHaveBeenCalled();

		// Finish remaining telegraph -> enemy materializes and collides
		for (let i = 0; i < 30; i++) stepEnemiesCombat(pools, arena, player, FIXED_DT, cb);
		expect(enemy.spawnRatio).toBe(0);
		expect(cb.onPlayerHit).toHaveBeenCalled();
	});

	it('makes troopers strafe orthogonally at preferred range and bruisers lead moving players', () => {
		const arena = getShooterArena('warehouse');
		const pools = createShooterPools();
		const player = createInitialPlayerSnapshot(arena);
		player.x = 600;
		player.y = 400;

		const trooper = pools.enemies[0];
		Object.assign(trooper, {
			active: true,
			kind: 'trooper',
			prevX: 600,
			prevY: 180,
			x: 600,
			y: 180,
			radius: ENEMY_SPECS.trooper.radius,
			hp: 100,
			maxHp: 100,
			shootTimer: 5,
			spawnTimer: 0,
			spawnRatio: 0,
			strafeSign: 1,
			strafeTimer: 3
		});

		const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };
		for (let i = 0; i < 20; i++) stepEnemiesCombat(pools, arena, player, FIXED_DT, cb);
		// Strictly aligned on x=600 initially -> orthogonal strafe shifts x noticeably
		expect(Math.abs(trooper.x - 600)).toBeGreaterThan(15);

		// Bruiser lead aim check
		trooper.active = false;
		const bruiser = pools.enemies[1];
		Object.assign(bruiser, {
			active: true,
			kind: 'bruiser',
			prevX: 600,
			prevY: 180,
			x: 600,
			y: 180,
			radius: ENEMY_SPECS.bruiser.radius,
			hp: 200,
			maxHp: 200,
			shootTimer: 0.01,
			spawnTimer: 0,
			spawnRatio: 0
		});
		// Player moving swiftly right along +X
		player.prevX = 595;
		player.x = 600;
		player.prevY = 400;
		player.y = 400;
		stepEnemiesCombat(pools, arena, player, FIXED_DT, cb);
		const bolts = pools.projectiles.filter((p) => p.active && !p.fromPlayer);
		expect(bolts.length).toBe(2);
		const avgVx = (bolts[0].vx + bolts[1].vx) / 2;
		expect(avgVx).toBeGreaterThan(25);
	});
});
