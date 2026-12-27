import { describe, expect, it, vi } from 'vitest';
import { getShooterArena, SHOOTER_ARENAS } from '#lib/games/shooter/game/arenas.js';
import { hasLineOfSight } from '#lib/games/shooter/game/collision.js';
import { stepEnemiesCombat } from '#lib/games/shooter/game/combat.js';
import { ArenaNavigationGrid } from '#lib/games/shooter/game/navigation.js';
import { createInitialPlayerSnapshot, createShooterPools } from '#lib/games/shooter/game/pools.js';
import { ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';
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
});
