import {
	addFlash,
	addShake,
	spawnBurst,
	spawnFloatingText,
	spawnShockwave
} from '#lib/games/nebula-dash/game/abilities.js';
import { FLEET_SHIPS, type FleetShipId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_H,
	NEBULA_WORLD_W,
	type BulletSlot,
	type ComputedPlayerStats,
	type EnemySlot,
	type PlayerState,
	type SpriteKey
} from '#lib/games/nebula-dash/game/types.js';

export type WeaponSpecialTag =
	| 'none'
	| 'armor_melt'
	| 'burn_dot'
	| 'sonic_eraser'
	| 'gravity_well'
	| 'tesla_chain'
	| 'hyper_beam';

export interface EnemyStatusState {
	armorMeltStacks: number;
	armorMeltTimer: number;
	burnTimer: number;
	burnDps: number;
}

const visitedScratch: number[] = [];

function distSq(x1: number, y1: number, x2: number, y2: number): number {
	const dx = x2 - x1;
	const dy = y2 - y1;
	return dx * dx + dy * dy;
}

function spawnSpecialBullet(
	pools: NebulaPools,
	x: number,
	y: number,
	vx: number,
	vy: number,
	damage: number,
	color: string,
	radius: number,
	pierce: number,
	homing: boolean,
	life: number,
	specialTag: WeaponSpecialTag = 'none',
	spriteKey: SpriteKey = 'wpn_vulcan_bolt'
): BulletSlot | null {
	const b = pools.acquire(pools.playerBullets);
	if (!b) return null;
	b.x = x;
	b.y = y;
	b.prevX = x;
	b.prevY = y;
	b.vx = vx;
	b.vy = vy;
	b.damage = damage;
	b.color = color;
	b.radius = radius;
	b.pierce = pierce;
	b.homing = homing;
	b.cryo = 0;
	b.life = life;
	b.isMine = false;
	b.grazed = false;
	b.spriteKey = spriteKey;
	b.specialTag = specialTag;
	b.lastHitA = -1;
	b.lastHitB = -1;
	b.lastHitC = -1;
	b.lastHitD = -1;
	return b;
}

export function applyArmorMelt(status: EnemyStatusState): void {
	status.armorMeltStacks = Math.min(5, status.armorMeltStacks + 1);
	status.armorMeltTimer = 3.2;
}

export function getArmorMeltMultiplier(status: EnemyStatusState): number {
	return 1 + status.armorMeltStacks * 0.15;
}

export function applyIgniteBurn(status: EnemyStatusState, dps: number): void {
	status.burnTimer = 3.0;
	status.burnDps = Math.max(status.burnDps, dps);
}

/**
 * Ticks Armor Melt decay and Burn DoT on an active enemy without heap allocation.
 */
export function stepEnemySpecialStatus(
	status: EnemyStatusState,
	dt: number,
	onBurnDamage: (dmg: number) => void
): void {
	if (status.armorMeltTimer > 0) {
		status.armorMeltTimer = Math.max(0, status.armorMeltTimer - dt);
		if (status.armorMeltTimer <= 0) status.armorMeltStacks = 0;
	}
	if (status.burnTimer > 0) {
		const step = Math.min(dt, status.burnTimer);
		status.burnTimer = Math.max(0, status.burnTimer - dt);
		onBurnDamage(status.burnDps * step);
		if (status.burnTimer <= 0) status.burnDps = 0;
	}
}

/**
 * Erases enemy projectiles touching a Sonic Crescent wave or Gravity Well.
 */
export function eraseEnemyBulletsInRadius(
	pools: NebulaPools,
	rng: () => number,
	cx: number,
	cy: number,
	radius: number,
	color: string
): number {
	const r2 = radius * radius;
	let cleared = 0;
	for (let i = 0; i < pools.enemyBullets.length; i += 1) {
		const eb = pools.enemyBullets[i];
		if (!eb.active) continue;
		if (distSq(cx, cy, eb.x, eb.y) <= r2) {
			spawnBurst(pools, rng, eb.x, eb.y, color, 2, 70);
			eb.active = false;
			cleared += 1;
		}
	}
	return cleared;
}

/**
 * Pulls active non-boss enemies inward toward a Singularity Black Hole vortex.
 */
export function applyGravityPull(
	pools: NebulaPools,
	vx: number,
	vy: number,
	pullRadius: number,
	pullSpeed: number,
	dt: number
): void {
	const r2 = pullRadius * pullRadius;
	for (let i = 0; i < pools.enemies.length; i += 1) {
		const e = pools.enemies[i];
		if (!e.active || e.pendingKill || e.isBoss) continue;
		const dx = vx - e.x;
		const dy = vy - e.y;
		const d2 = dx * dx + dy * dy;
		if (d2 > 16 && d2 <= r2) {
			const dist = Math.sqrt(d2);
			e.x += (dx / dist) * pullSpeed * dt;
			e.y += (dy / dist) * pullSpeed * dt;
		}
	}
}

/**
 * 4-target Tesla Storm chain jump with brief micro-stun.
 */
export function triggerTeslaStormArc(
	source: EnemySlot,
	baseDamage: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): number {
	visitedScratch.length = 0;
	visitedScratch.push(source.uid);
	let cx = source.x;
	let cy = source.y;
	let jumped = 0;
	ev.arcLightning = true;
	for (let j = 0; j < 4; j += 1) {
		let nearest: EnemySlot | null = null;
		let best = 200 * 200;
		for (let i = 0; i < pools.enemies.length; i += 1) {
			const cand = pools.enemies[i];
			if (!cand.active || cand.pendingKill || cand.hp <= 0) continue;
			if (visitedScratch.indexOf(cand.uid) !== -1) continue;
			const d2 = distSq(cx, cy, cand.x, cand.y);
			if (d2 < best) {
				best = d2;
				nearest = cand;
			}
		}
		if (!nearest) break;
		visitedScratch.push(nearest.uid);
		const arc = pools.acquire(pools.arcs);
		if (arc) {
			arc.x1 = cx;
			arc.y1 = cy;
			arc.x2 = nearest.x;
			arc.y2 = nearest.y;
			arc.life = 0.16;
			arc.maxLife = 0.16;
		}
		nearest.stunTimer = Math.max(nearest.stunTimer, 0.35);
		onDamageEnemy(nearest, baseDamage * 0.62, '#9edbe0');
		cx = nearest.x;
		cy = nearest.y;
		jumped += 1;
	}
	return jumped;
}

/**
 * Tactical screen-clearing Mega Nuke Torpedo (hotkey `B` / mobile Bomb button).
 */
export function triggerMegaNukeBomb(
	player: PlayerState,
	stats: ComputedPlayerStats,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): void {
	ev.empNova = true;
	addShake(ev, 14, 0.42);
	addFlash(ev, 0.35, '#d49a4c');
	const fullR = Math.hypot(NEBULA_WORLD_W, NEBULA_WORLD_H);
	spawnShockwave(pools, player.x, player.y, fullR * 0.85, '#d49a4c', 0.58, 9);
	spawnFloatingText(pools, player.x, player.y - 40, 'MEGA NUKE', '#d49a4c', 1.25);
	eraseEnemyBulletsInRadius(
		pools,
		rng,
		NEBULA_WORLD_W * 0.5,
		NEBULA_WORLD_H * 0.5,
		fullR,
		'#d49a4c'
	);
	for (let i = 0; i < pools.enemies.length; i += 1) {
		const e = pools.enemies[i];
		if (!e.active || e.pendingKill) continue;
		onDamageEnemy(e, Math.max(260, stats.damage * 14), '#d49a4c');
	}
}

/**
 * Executes the signature Active Ultimate for the currently piloted fleet ship (`X` key / button).
 */
export function fireFleetUltimate(
	shipId: FleetShipId,
	player: PlayerState,
	stats: ComputedPlayerStats,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): void {
	const spec = FLEET_SHIPS[shipId];
	ev.overdriveActivated = true;
	addShake(ev, 9, 0.28);
	addFlash(ev, 0.22, spec.accent);
	spawnShockwave(pools, player.x, player.y, 140, spec.accent, 0.4, 5);
	spawnFloatingText(
		pools,
		player.x,
		player.y - 36,
		spec.ultimateName.toUpperCase(),
		spec.accent,
		1.1
	);

	switch (spec.ultimateId) {
		case 'hyper_burst': {
			for (let i = 0; i < 14; i += 1) {
				const spread = (i - 6.5) * 0.055;
				spawnSpecialBullet(
					pools,
					player.x + (i % 2 === 0 ? -8 : 8),
					player.y - 16,
					Math.sin(spread) * 980,
					-Math.cos(spread) * 980,
					stats.damage * 1.45,
					spec.accent,
					5.5,
					1,
					false,
					1.6
				);
			}
			break;
		}
		case 'missile_swarm': {
			for (let i = 0; i < 8; i += 1) {
				const ang = -0.9 + (i / 7) * 1.8;
				spawnSpecialBullet(
					pools,
					player.x + Math.sin(ang) * 20,
					player.y - 8,
					Math.sin(ang) * 460,
					-Math.cos(ang) * 460,
					stats.damage * 2.4,
					'#d49a4c',
					6,
					0,
					true,
					3.4
				);
			}
			break;
		}
		case 'inferno_salvo': {
			for (let i = -4; i <= 4; i += 1) {
				const ang = i * 0.14;
				spawnSpecialBullet(
					pools,
					player.x,
					player.y - 14,
					Math.sin(ang) * 740,
					-Math.cos(ang) * 740,
					stats.damage * 2.1,
					'#d66970',
					7,
					2,
					false,
					1.8
				);
			}
			break;
		}
		case 'void_rail': {
			for (let i = -2; i <= 2; i += 1) {
				spawnSpecialBullet(
					pools,
					player.x + i * 26,
					player.y - 24,
					0,
					-1240,
					stats.damage * 3.1,
					'#a98cc9',
					8.5,
					12,
					false,
					1.3
				);
			}
			break;
		}
		case 'aegis_dome': {
			player.shield = player.maxShield;
			eraseEnemyBulletsInRadius(pools, rng, player.x, player.y, 460, '#62b38a');
			for (let i = 0; i < pools.enemies.length; i += 1) {
				const e = pools.enemies[i];
				if (!e.active || e.pendingKill) continue;
				if (distSq(player.x, player.y, e.x, e.y) <= 340 * 340) {
					e.stunTimer = Math.max(e.stunTimer, 2.0);
					onDamageEnemy(e, stats.damage * 2.8, '#62b38a');
				}
			}
			break;
		}
		case 'supernova': {
			eraseEnemyBulletsInRadius(pools, rng, player.x, player.y, 520, '#d4ab4e');
			for (let i = 0; i < 10; i += 1) {
				const ang = (i / 10) * Math.PI * 2;
				spawnSpecialBullet(
					pools,
					player.x,
					player.y,
					Math.cos(ang) * 560,
					Math.sin(ang) * 560,
					stats.damage * 2.6,
					'#d4ab4e',
					8,
					3,
					false,
					1.8
				);
			}
			break;
		}
		case 'dual_singularity': {
			applyGravityPull(pools, player.x - 150, player.y - 240, 260, 210, 0.35);
			applyGravityPull(pools, player.x + 150, player.y - 240, 260, 210, 0.35);
			eraseEnemyBulletsInRadius(pools, rng, player.x - 150, player.y - 240, 210, '#5fb4ad');
			eraseEnemyBulletsInRadius(pools, rng, player.x + 150, player.y - 240, 210, '#5fb4ad');
			spawnShockwave(pools, player.x - 150, player.y - 240, 175, '#5fb4ad', 0.65, 5);
			spawnShockwave(pools, player.x + 150, player.y - 240, 175, '#5fb4ad', 0.65, 5);
			for (let i = 0; i < pools.enemies.length; i += 1) {
				const e = pools.enemies[i];
				if (!e.active || e.pendingKill) continue;
				onDamageEnemy(e, stats.damage * 3.0, '#5fb4ad');
			}
			break;
		}
		case 'solar_eclipse': {
			player.invulnTimer = Math.max(player.invulnTimer, 2.4);
			for (let i = 0; i < 12; i += 1) {
				const ang = (i / 12) * Math.PI * 2;
				spawnSpecialBullet(
					pools,
					player.x,
					player.y,
					Math.cos(ang) * 700,
					Math.sin(ang) * 700,
					stats.damage * 2.8,
					'#c48cb8',
					7,
					4,
					false,
					1.6
				);
			}
			break;
		}
	}
}
