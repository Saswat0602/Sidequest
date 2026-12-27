import { spawnExplosionInPool, type EnemyDamageHandler } from '#lib/games/shooter/game/barrels.js';
import { pointInsideCover } from '#lib/games/shooter/game/collision.js';
import type { ShooterPools } from '#lib/games/shooter/game/pools.js';
import type { GrenadeSnapshot, ShooterArenaDef } from '#lib/games/shooter/game/types.js';
import {
	BARREL_CHAIN_DELAY_SEC,
	GRENADE_BLAST_DAMAGE,
	GRENADE_BLAST_RADIUS,
	GRENADE_COOLDOWN_SEC,
	GRENADE_FUSE_SEC,
	GRENADE_MAX_DIST,
	GRENADE_RADIUS,
	MAX_BARRELS,
	MAX_ENEMIES
} from '#lib/games/shooter/game/weapons.js';

export interface InternalGrenade extends GrenadeSnapshot {
	vx: number;
	vy: number;
	fuseTimer: number;
	cooldownTimer: number;
	bouncesLeft: number;
}

export function createGrenadeState(): InternalGrenade {
	return {
		active: false,
		x: 0,
		y: 0,
		z: 0,
		fuseRatio: 0,
		blastRadius: GRENADE_BLAST_RADIUS,
		vx: 0,
		vy: 0,
		fuseTimer: 0,
		cooldownTimer: 0,
		bouncesLeft: 1
	};
}

export function resetGrenadeState(g: InternalGrenade): void {
	g.active = false;
	g.x = 0;
	g.y = 0;
	g.z = 0;
	g.fuseRatio = 0;
	g.vx = 0;
	g.vy = 0;
	g.fuseTimer = 0;
	g.cooldownTimer = 0;
	g.bouncesLeft = 1;
}

export function tryThrowGrenade(
	g: InternalGrenade,
	originX: number,
	originY: number,
	targetX: number,
	targetY: number,
	pools: ShooterPools,
	cooldownScale = 1
): boolean {
	if (g.active || g.cooldownTimer > 0) return false;
	const dx = targetX - originX;
	const dy = targetY - originY;
	const rawDist = Math.hypot(dx, dy) || 1;
	const dist = Math.min(GRENADE_MAX_DIST, Math.max(60, rawDist));
	const nx = dx / rawDist;
	const ny = dy / rawDist;
	// With drag factor ~2.6/s over 1.05s fuse, initial speed ≈ dist * 2.5 lands nicely near cursor
	const speed = dist * 2.4;

	g.active = true;
	g.x = originX;
	g.y = originY;
	g.z = 8;
	g.vx = nx * speed;
	g.vy = ny * speed;
	g.fuseTimer = GRENADE_FUSE_SEC;
	g.fuseRatio = 1;
	g.cooldownTimer = GRENADE_COOLDOWN_SEC * cooldownScale;
	g.bouncesLeft = 1;
	pools.events.grenadeThrown = true;
	return true;
}

export function stepGrenade(
	g: InternalGrenade,
	arena: ShooterArenaDef,
	pools: ShooterPools,
	dt: number,
	damageEnemy: EnemyDamageHandler,
	damageMult = 1
): void {
	if (g.cooldownTimer > 0) {
		g.cooldownTimer = Math.max(0, g.cooldownTimer - dt);
	}
	if (!g.active) return;

	const prevY = g.y;
	const nextX = g.x + g.vx * dt;
	const nextY = g.y + g.vy * dt;

	if (pointInsideCover(nextX, prevY, arena, GRENADE_RADIUS)) {
		if (g.bouncesLeft > 0) {
			g.vx = -g.vx * 0.55;
			g.bouncesLeft -= 1;
		} else {
			g.vx = 0;
		}
	} else {
		g.x = nextX;
	}

	if (pointInsideCover(g.x, nextY, arena, GRENADE_RADIUS)) {
		if (g.bouncesLeft > 0) {
			g.vy = -g.vy * 0.55;
			g.bouncesLeft -= 1;
		} else {
			g.vy = 0;
		}
	} else {
		g.y = nextY;
	}

	const drag = Math.max(0, 1 - dt * 2.6);
	g.vx *= drag;
	g.vy *= drag;
	g.fuseTimer = Math.max(0, g.fuseTimer - dt);
	g.fuseRatio = g.fuseTimer / GRENADE_FUSE_SEC;
	const progress = 1 - g.fuseRatio;
	// Clean parabolic arc height during first 70% of fuse, then settles on floor
	g.z = progress < 0.7 ? Math.sin((progress / 0.7) * Math.PI) * 28 : 0;

	if (g.fuseTimer <= 0) {
		detonateGrenade(g, pools, damageEnemy, damageMult);
	}
}

function detonateGrenade(
	g: InternalGrenade,
	pools: ShooterPools,
	damageEnemy: EnemyDamageHandler,
	damageMult: number
): void {
	g.active = false;
	g.z = 0;
	g.fuseRatio = 0;
	pools.events.grenadeExploded = true;
	pools.events.grenadeX = g.x;
	pools.events.grenadeY = g.y;
	spawnExplosionInPool(pools, g.x, g.y, GRENADE_BLAST_RADIUS);

	const blastSq = GRENADE_BLAST_RADIUS * GRENADE_BLAST_RADIUS;
	for (let i = 0; i < MAX_ENEMIES; i++) {
		const e = pools.enemies[i];
		if (!e.active || e.spawnTimer > 0) continue;
		const dx = e.x - g.x;
		const dy = e.y - g.y;
		const dSq = dx * dx + dy * dy;
		if (dSq > blastSq) continue;
		const d = Math.sqrt(dSq) || 1;
		const falloff = 1 - (d / GRENADE_BLAST_RADIUS) * 0.42;
		const dmg = Math.round(GRENADE_BLAST_DAMAGE * damageMult * falloff);
		damageEnemy(i, dmg, dx / d, dy / d, 360, false, true);
	}

	for (let i = 0; i < MAX_BARRELS; i++) {
		const b = pools.barrels[i];
		if (!b.active || b.detonating) continue;
		const dx = b.x - g.x;
		const dy = b.y - g.y;
		if (dx * dx + dy * dy <= blastSq) {
			b.detonating = true;
			b.chainTimer = BARREL_CHAIN_DELAY_SEC;
		}
	}
}
