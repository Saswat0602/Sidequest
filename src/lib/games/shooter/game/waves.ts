import type { InternalEnemy, ShooterPools } from '#lib/games/shooter/game/pools.js';
import { pickNextWaveEnemyKind, type WaveRoster } from '#lib/games/shooter/game/rules.js';
import type { ShooterArenaDef } from '#lib/games/shooter/game/types.js';
import {
	ENEMY_SPAWN_DELAY_SEC,
	ENEMY_SPECS,
	MAX_ENEMIES
} from '#lib/games/shooter/game/weapons.js';

export function countActiveEnemiesInPool(pools: ShooterPools): number {
	let count = 0;
	for (let i = 0; i < MAX_ENEMIES; i++) {
		if (pools.enemies[i].active) count += 1;
	}
	return count;
}

export function spawnWaveEnemyInPool(
	pools: ShooterPools,
	arena: ShooterArenaDef,
	wave: number,
	gateCursor: number,
	remaining: WaveRoster,
	rng: () => number
): boolean {
	let slot: InternalEnemy | null = null;
	for (let i = 0; i < MAX_ENEMIES; i++) {
		if (!pools.enemies[i].active) {
			slot = pools.enemies[i];
			break;
		}
	}
	if (!slot) return false;

	const kind = pickNextWaveEnemyKind(remaining, rng);
	if (!kind) return false;

	const spec = ENEMY_SPECS[kind];
	const gate = arena.enemySpawns[gateCursor % arena.enemySpawns.length];

	slot.active = true;
	slot.kind = kind;
	slot.prevX = gate.x;
	slot.prevY = gate.y;
	slot.x = gate.x;
	slot.y = gate.y;
	slot.radius = spec.radius;
	slot.maxHp = spec.maxHp + Math.min(80, (wave - 1) * 6);
	slot.hp = slot.maxHp;
	slot.hpRatio = 1;
	slot.hitFlash = 0;
	slot.knockVx = 0;
	slot.knockVy = 0;
	slot.shootTimer = spec.shootCooldownSec > 0 ? spec.shootCooldownSec * (0.55 + rng() * 0.45) : 0;
	slot.telegraphRatio = 0;
	slot.aimAngle = Math.atan2(arena.playerSpawn.y - slot.y, arena.playerSpawn.x - slot.x);
	slot.windup = 0;
	slot.charge = 0;
	slot.spawnTimer = ENEMY_SPAWN_DELAY_SEC;
	slot.spawnRatio = 1;
	slot.chillTimer = 0;
	slot.chillRatio = 0;
	slot.bossPhase = kind === 'juggernaut' ? 1 : 0;
	slot.staggerTimer = 0;
	slot.bossSummoned = false;
	slot.strafeSign = rng() < 0.5 ? -1 : 1;
	slot.strafeTimer = 1.2 + rng() * 1.4;
	return true;
}

export function spawnBossMinionsInPool(
	pools: ShooterPools,
	arena: ShooterArenaDef,
	wave: number,
	count: number,
	playerX: number,
	playerY: number
): number {
	const spec = ENEMY_SPECS.rusher;
	let spawned = 0;
	let firstGate = 0;
	let firstDist = -1;
	let secondGate = 0;
	let secondDist = -1;
	for (let i = 0; i < arena.enemySpawns.length; i++) {
		const pt = arena.enemySpawns[i];
		const dSq = (pt.x - playerX) ** 2 + (pt.y - playerY) ** 2;
		if (dSq > firstDist) {
			secondDist = firstDist;
			secondGate = firstGate;
			firstDist = dSq;
			firstGate = i;
		} else if (dSq > secondDist) {
			secondDist = dSq;
			secondGate = i;
		}
	}
	for (let s = 0; s < count; s++) {
		let slot: InternalEnemy | null = null;
		for (let i = 0; i < MAX_ENEMIES; i++) {
			if (!pools.enemies[i].active) {
				slot = pools.enemies[i];
				break;
			}
		}
		if (!slot) break;
		const gateIdx = s % 2 === 0 ? firstGate : secondGate;
		const gate = arena.enemySpawns[gateIdx];
		slot.active = true;
		slot.kind = 'rusher';
		slot.prevX = gate.x;
		slot.prevY = gate.y;
		slot.x = gate.x;
		slot.y = gate.y;
		slot.radius = spec.radius;
		slot.maxHp = spec.maxHp + Math.min(80, (wave - 1) * 6);
		slot.hp = slot.maxHp;
		slot.hpRatio = 1;
		slot.hitFlash = 0;
		slot.knockVx = 0;
		slot.knockVy = 0;
		slot.shootTimer = 0;
		slot.telegraphRatio = 0;
		slot.aimAngle = Math.atan2(playerY - gate.y, playerX - gate.x);
		slot.windup = 0;
		slot.charge = 0;
		slot.spawnTimer = ENEMY_SPAWN_DELAY_SEC;
		slot.spawnRatio = 1;
		slot.chillTimer = 0;
		slot.chillRatio = 0;
		slot.bossPhase = 0;
		slot.staggerTimer = 0;
		slot.bossSummoned = false;
		slot.strafeSign = s % 2 === 0 ? 1 : -1;
		slot.strafeTimer = 1.4;
		spawned += 1;
	}
	return spawned;
}
