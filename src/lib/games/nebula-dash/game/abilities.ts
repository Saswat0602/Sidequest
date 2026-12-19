import { POWERUPS, SHIP_CLASSES } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_H,
	NEBULA_WORLD_W,
	type BulletSlot,
	type ComputedPlayerStats,
	type EnemySlot,
	type NebulaInputFrame,
	type PlayerState,
	type PowerupId
} from '#lib/games/nebula-dash/game/types.js';

export const GRAZE_PADDING = 22;

export function addShake(ev: NebulaFrameEvents, mag: number, duration: number): void {
	if (mag > ev.shakeMag) ev.shakeMag = mag;
	if (duration > ev.shakeDuration) ev.shakeDuration = duration;
}

export function addFlash(ev: NebulaFrameEvents, alpha: number, color: string): void {
	if (alpha > ev.flashAlpha) {
		ev.flashAlpha = alpha;
		ev.flashColor = color;
	}
}

export function spawnShockwave(
	pools: NebulaPools,
	x: number,
	y: number,
	maxRadius: number,
	color: string,
	life = 0.32,
	lineWidth = 3.5
): void {
	const sw = pools.acquire(pools.shockwaves);
	if (!sw) return;
	sw.x = x;
	sw.y = y;
	sw.radius = 8;
	sw.prevRadius = 8;
	sw.maxRadius = maxRadius;
	sw.color = color;
	sw.life = life;
	sw.maxLife = life;
	sw.lineWidth = lineWidth;
}

export function spawnBurst(
	pools: NebulaPools,
	rng: () => number,
	x: number,
	y: number,
	color: string,
	count: number,
	maxSpeed: number
): void {
	for (let i = 0; i < count; i += 1) {
		const pt = pools.acquire(pools.particles);
		if (!pt) return;
		const ang = rng() * Math.PI * 2;
		const spd = maxSpeed * (0.2 + rng() * 0.8);
		const life = 0.22 + rng() * 0.32;
		pt.x = x;
		pt.y = y;
		pt.prevX = x;
		pt.prevY = y;
		pt.vx = Math.cos(ang) * spd;
		pt.vy = Math.sin(ang) * spd;
		pt.size = 2 + rng() * 2.8;
		pt.color = color;
		pt.life = life;
		pt.maxLife = life;
		pt.dragRate = 4.2;
	}
}

export function spawnFloatingText(
	pools: NebulaPools,
	x: number,
	y: number,
	text: string,
	color: string,
	scale = 1
): void {
	const ft = pools.acquire(pools.floatingTexts);
	if (!ft) return;
	ft.x = x;
	ft.y = y;
	ft.prevY = y;
	ft.vy = -44;
	ft.text = text;
	ft.color = color;
	ft.life = 0.85;
	ft.maxLife = 0.85;
	ft.scale = scale;
}

export function activatePowerup(
	player: PlayerState,
	id: PowerupId,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): void {
	const def = POWERUPS[id];
	ev.powerupPicked = id;
	if (id === 'overdrive') ev.overdriveActivated = true;
	spawnShockwave(pools, player.x, player.y, 92, def.color, 0.35, 4);
	spawnBurst(pools, rng, player.x, player.y, def.color, 18, 190);
	spawnFloatingText(pools, player.x, player.y - 28, def.name.toUpperCase(), def.color, 1.05);

	if (id === 'repair') {
		player.hull = Math.min(player.maxHull, player.hull + Math.round(player.maxHull * 0.35));
		player.empCharge = Math.min(100, player.empCharge + 35);
		return;
	}
	if (id === 'shield') {
		player.shield = player.maxShield;
	}
	const prev = player.powerups[id];
	player.powerups[id] = prev > def.duration ? prev : def.duration;
}

export function triggerPhaseDash(
	player: PlayerState,
	input: NebulaInputFrame,
	stats: ComputedPlayerStats,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): boolean {
	if (player.dashCooldown > 0 || player.dashActiveTimer > 0) return false;

	const dx = input.moveX;
	let dy = input.moveY;
	if (dx === 0 && dy === 0) dy = -1;
	const len = Math.hypot(dx, dy) || 1;
	player.dashDirX = dx / len;
	player.dashDirY = dy / len;
	player.dashActiveTimer = 0.16;
	player.invulnTimer = Math.max(player.invulnTimer, 0.3);
	player.dashCooldown = stats.dashCooldownMax;

	ev.phaseDash = true;
	addShake(ev, 5, 0.14);
	spawnShockwave(pools, player.x, player.y, 82, SHIP_CLASSES[player.shipId].accent, 0.25, 3.5);

	const novaRank = player.modules.dashnova;
	if (novaRank > 0) {
		ev.phaseShockwave = true;
		const radius = 125 + novaRank * 35;
		const r2 = radius * radius;
		const dmg = stats.damage * (2.0 + novaRank * 0.9);
		spawnShockwave(pools, player.x, player.y, radius, '#62b38a', 0.34, 4.5);
		clearEnemyBulletsInRadius(pools, rng, player.x, player.y, r2, '#62b38a', 3);
		damageEnemiesInRadius(pools, player.x, player.y, radius, dmg, '#62b38a', 0, onDamageEnemy);
	}
	return true;
}

export function triggerEmpNova(
	player: PlayerState,
	stats: ComputedPlayerStats,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): boolean {
	if (player.empCharge < 100) return false;

	player.empCharge = 0;
	player.empWasReady = false;
	player.invulnTimer = Math.max(player.invulnTimer, 0.5);
	const overclockRank = player.modules.overclock;
	if (overclockRank > 0) {
		const dur = 3.5 + overclockRank * 1.4;
		if (dur > player.powerups.overdrive) player.powerups.overdrive = dur;
		ev.overdriveActivated = true;
	}

	ev.empNova = true;
	addShake(ev, 11, 0.3);
	addFlash(ev, 0.26, '#a98cc9');

	const blastRadius = Math.max(NEBULA_WORLD_W, NEBULA_WORLD_H) * 0.62;
	const r2 = blastRadius * blastRadius;
	spawnShockwave(pools, player.x, player.y, blastRadius, '#a98cc9', 0.48, 7);
	clearEnemyBulletsInRadius(pools, rng, player.x, player.y, r2, '#a98cc9', 2);
	damageEnemiesInRadius(
		pools,
		player.x,
		player.y,
		blastRadius,
		stats.damage * 3.4,
		'#a98cc9',
		1.4,
		onDamageEnemy
	);
	return true;
}

function clearEnemyBulletsInRadius(
	pools: NebulaPools,
	rng: () => number,
	cx: number,
	cy: number,
	radiusSq: number,
	color: string,
	burstCount: number
): void {
	for (let i = 0; i < pools.enemyBullets.length; i += 1) {
		const b = pools.enemyBullets[i];
		if (!b.active) continue;
		const dx = b.x - cx;
		const dy = b.y - cy;
		if (dx * dx + dy * dy <= radiusSq) {
			spawnBurst(pools, rng, b.x, b.y, color, burstCount, 85);
			b.active = false;
		}
	}
}

function damageEnemiesInRadius(
	pools: NebulaPools,
	cx: number,
	cy: number,
	radius: number,
	dmg: number,
	color: string,
	stunSec: number,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): void {
	for (let i = 0; i < pools.enemies.length; i += 1) {
		const e = pools.enemies[i];
		if (!e.active || e.pendingKill) continue;
		const dx = e.x - cx;
		const dy = e.y - cy;
		const limit = radius + e.radius;
		if (dx * dx + dy * dy <= limit * limit) {
			if (stunSec > e.stunTimer) e.stunTimer = stunSec;
			onDamageEnemy(e, dmg, color);
		}
	}
}

export function tryGrazeBullet(
	player: PlayerState,
	bullet: BulletSlot,
	stats: ComputedPlayerStats
): boolean {
	if (bullet.grazed || player.dashActiveTimer > 0) return false;
	const dx = bullet.x - player.x;
	const dy = bullet.y - player.y;
	const grazeR = bullet.radius + player.radius + GRAZE_PADDING;
	if (dx * dx + dy * dy > grazeR * grazeR) return false;
	bullet.grazed = true;
	player.grazeFlashTimer = 0.14;
	player.empCharge = Math.min(100, player.empCharge + 3.5 * stats.empChargeMultiplier);
	return true;
}
