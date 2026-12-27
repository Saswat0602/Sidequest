import { getGameBySlug } from '#lib/platform/game-catalog.js';
import { describe, expect, it } from 'vitest';
import {
	getShooterArena,
	isShooterArenaId,
	SHOOTER_ARENAS,
	SHOOTER_ARENA_HEIGHT,
	SHOOTER_ARENA_WIDTH,
	SHOOTER_WALL_THICKNESS
} from '#lib/games/shooter/game/arenas.js';
import type { CoverRect } from '#lib/games/shooter/game/types.js';
import {
	BARREL_RADIUS,
	ENEMY_SPECS,
	isWeaponId,
	PLAYER_RADIUS,
	WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';

function overlapsCircleRect(cx: number, cy: number, r: number, rect: CoverRect): boolean {
	const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
	const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
	const dx = cx - nearestX;
	const dy = cy - nearestY;
	return dx * dx + dy * dy < r * r;
}

describe('Shooter weapon specs & arena layouts', () => {
	it('defines 4 distinct weapons with unique slots and balanced reload/ammo specs', () => {
		const slots = new Set<number>();
		for (const id of WEAPON_ORDER) {
			const spec = WEAPON_SPECS[id];
			expect(isWeaponId(id)).toBe(true);
			expect(spec.magSize).toBeGreaterThan(0);
			expect(spec.fireCooldownSec).toBeGreaterThan(0);
			expect(spec.reloadDurationSec).toBeGreaterThan(0);
			expect(spec.damage).toBeGreaterThan(0);
			expect(spec.critMultiplier).toBeGreaterThan(1);
			slots.add(spec.slot);
		}
		expect(slots.size).toBe(4);
		expect(WEAPON_SPECS.pistol.infiniteReserve).toBe(true);
		expect(WEAPON_SPECS.railgun.hitscan).toBe(true);
		expect(WEAPON_SPECS.railgun.piercing).toBe(true);
		expect(WEAPON_SPECS.shotgun.pellets).toBeGreaterThanOrEqual(5);
		expect(Object.keys(ENEMY_SPECS)).toEqual([
			'rusher',
			'trooper',
			'bruiser',
			'shielder',
			'bomber',
			'sniper',
			'juggernaut'
		]);
	});

	it('keeps player spawn, barrels, and enemy spawns free of cover collisions', () => {
		expect(SHOOTER_ARENAS.map((a) => a.id)).toEqual([
			'warehouse',
			'foundry',
			'reactor',
			'courtyard'
		]);
		expect(getGameBySlug('shooter')?.leaderboard?.primaryOptions).toEqual(
			SHOOTER_ARENAS.map(({ id, name }) => ({ id, label: name }))
		);
		for (const arena of SHOOTER_ARENAS) {
			const positions = [arena.playerSpawn, ...arena.enemySpawns, ...arena.barrels];
			for (const [i, point] of positions.entries()) {
				for (const other of positions.slice(i + 1))
					expect(Math.hypot(point.x - other.x, point.y - other.y)).toBeGreaterThan(52);
			}

			expect(isShooterArenaId(arena.id)).toBe(true);
			expect(getShooterArena(arena.id).id).toBe(arena.id);
			expect(arena.width).toBe(SHOOTER_ARENA_WIDTH);
			expect(arena.height).toBe(SHOOTER_ARENA_HEIGHT);
			expect(arena.parMedals.bronze).toBeLessThan(arena.parMedals.silver);
			expect(arena.parMedals.silver).toBeLessThan(arena.parMedals.gold);

			for (const cover of arena.covers) {
				expect(cover.x).toBeGreaterThanOrEqual(SHOOTER_WALL_THICKNESS);
				expect(cover.y).toBeGreaterThanOrEqual(SHOOTER_WALL_THICKNESS);
				expect(cover.x + cover.w).toBeLessThanOrEqual(arena.width - SHOOTER_WALL_THICKNESS);
				expect(cover.y + cover.h).toBeLessThanOrEqual(arena.height - SHOOTER_WALL_THICKNESS);
				expect(
					overlapsCircleRect(arena.playerSpawn.x, arena.playerSpawn.y, PLAYER_RADIUS + 8, cover)
				).toBe(false);
			}

			for (const barrel of arena.barrels) {
				for (const cover of arena.covers) {
					expect(overlapsCircleRect(barrel.x, barrel.y, BARREL_RADIUS + 4, cover)).toBe(false);
				}
			}

			for (const spawn of arena.enemySpawns) {
				for (const cover of arena.covers) {
					expect(overlapsCircleRect(spawn.x, spawn.y, 26, cover)).toBe(false);
				}
			}
		}
	});
});
