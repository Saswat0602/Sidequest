import { it, expect, vi } from 'vitest';
import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import {
	clearEventsInPlace,
	createShooterPools,
	createInitialPlayerSnapshot
} from '#lib/games/shooter/game/pools.js';
import { computeWaveRoster, remainingEnemies } from '#lib/games/shooter/game/rules.js';
import { spawnWaveEnemyInPool } from '#lib/games/shooter/game/waves.js';
import { MAX_ENEMIES, ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';
import {
	stepEnemiesCombat,
	spawnProjectileInPool,
	stepProjectilesCombat,
	fireHitscanBeam
} from '#lib/games/shooter/game/combat.js';
import { FIXED_DT } from '#lib/platform/loop.js';

const arena = getShooterArena('warehouse');
function setup(kind: 'shielder' | 'bomber' | 'juggernaut') {
	const pools = createShooterPools();
	const player = createInitialPlayerSnapshot(arena);
	const enemy = pools.enemies[0];
	Object.assign(enemy, {
		active: true,
		kind,
		x: 550,
		y: 400,
		hp: 100,
		maxHp: 100,
		radius: ENEMY_SPECS[kind].radius
	});
	const cb = { onEnemyKilled: vi.fn(), onPlayerHit: vi.fn(), onShotLanded: vi.fn() };
	const advance = (ticks: number) => {
		for (let i = 0; i < ticks; i++) stepEnemiesCombat(pools, arena, player, FIXED_DT, cb);
	};
	return { pools, player, enemy, cb, advance };
}

it('fills at most the available slots and recycles special attack state', () => {
	const pools = createShooterPools();
	for (let wave = 1; wave <= 200; wave++) {
		const queue = computeWaveRoster(wave);
		expect(queue.juggernaut).toBe(wave % 5 === 0 ? 1 : 0);
		expect(queue.shielder > 0).toBe(wave >= 3);
		expect(queue.bomber > 0).toBe(wave >= 4);
		expect(remainingEnemies(queue)).toBeLessThanOrEqual(MAX_ENEMIES);
		for (const enemy of pools.enemies) {
			enemy.active = false;
			enemy.charge = 1;
			enemy.windup = 1;
		}
		while (remainingEnemies(queue) > 0)
			expect(spawnWaveEnemyInPool(pools, arena, wave, 0, queue, () => 0.5)).toBe(true);
		expect(pools.enemies[0].charge + pools.enemies[0].windup).toBe(0);
		if (wave % 5 === 0) expect(pools.enemies[0].kind).toBe('juggernaut');
	}
});
it('blocks frontal bullets, takes flanking damage and allows a frontal railgun shot', () => {
	const { pools, enemy, player, cb } = setup('shielder');
	for (const sign of [1, -1]) {
		spawnProjectileInPool(
			pools,
			true,
			enemy.x + sign * 25,
			400,
			-sign * 600,
			0,
			4,
			0,
			10,
			1,
			0,
			200,
			1
		);
		stepProjectilesCombat(pools, arena, player, FIXED_DT, cb);
		expect(enemy.hp).toBe(sign === 1 ? 100 : 90);
	}
	fireHitscanBeam(pools, arena, 600, 400, Math.PI, 100, 20, 1, 0, 2, cb);
	expect(enemy.hp).toBe(70);
	const hit = pools.events.hits[0];
	expect(hit.damage).toBe(30);
	expect(hit.critical).toBe(true);
	clearEventsInPlace(pools.events);
	expect(pools.events.hits[0]).toBe(hit);
	expect(hit.damage).toBe(0);
	expect(hit.critical).toBe(false);
	fireHitscanBeam(pools, arena, 600, 400, Math.PI, 100, 80, 1, 0, 3, cb);
	expect(pools.events.heavyKill).toBe(true);
});
it.each(['bomber', 'juggernaut'] as const)('warns before %s damage', (kind) => {
	const { pools, enemy, advance, cb } = setup(kind);
	advance(30);
	expect(enemy.telegraphRatio).toBeGreaterThan(0);
	expect(cb.onPlayerHit).not.toHaveBeenCalled();
	advance(40);
	expect(cb.onPlayerHit).toHaveBeenCalled();
	if (kind === 'bomber') {
		expect(cb.onEnemyKilled).toHaveBeenCalledTimes(1);
		expect(enemy.active).toBe(false);
	} else expect(pools.projectiles.filter((p) => p.active)).toHaveLength(12);
});
it('lets players dodge a locked charge', () => {
	const { advance, player, enemy, cb } = setup('juggernaut');
	advance(15);
	player.y += 120;
	advance(38);
	expect(enemy.charge).toBeGreaterThan(0);
	expect(enemy.y).toBe(400);
	advance(17);
	expect(cb.onPlayerHit).not.toHaveBeenCalled();
});
