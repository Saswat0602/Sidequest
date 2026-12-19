import { SHIP_CLASSES } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import type {
	BulletSlot,
	ComputedPlayerStats,
	PlayerState
} from '#lib/games/nebula-dash/game/types.js';

function spawnBullet(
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
	cryo: number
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
	b.cryo = cryo;
	b.life = homing ? 3.4 : 1.9;
	b.isMine = false;
	b.grazed = false;
	b.lastHitA = -1;
	b.lastHitB = -1;
	b.lastHitC = -1;
	b.lastHitD = -1;
	return b;
}

export function firePrimaryWeapons(
	player: PlayerState,
	stats: ComputedPlayerStats,
	pools: NebulaPools,
	ev: NebulaFrameEvents
): void {
	const spec = SHIP_CLASSES[player.shipId];
	const multi = player.modules.multishot;
	const cryo = player.modules.cryo;
	const color = player.powerups.overdrive > 0 ? '#d49a4c' : spec.accent;
	const pierce = stats.pierce;

	if (cryo > 0) ev.cryoShot = true;

	if (player.powerups.beam > 0) {
		for (let i = -3; i <= 3; i += 1) {
			const ang = i * 0.105;
			spawnBullet(
				pools,
				player.x + i * 6,
				player.y - 16,
				Math.sin(ang) * stats.bulletSpeed * 1.1,
				-Math.cos(ang) * stats.bulletSpeed * 1.1,
				stats.damage * 0.85,
				'#68c3c9',
				5,
				pierce + 1,
				false,
				cryo
			);
		}
		ev.shotHyper = true;
		return;
	}

	if (spec.pattern === 'twin') {
		spawnBullet(
			pools,
			player.x - 11,
			player.y - 14,
			0,
			-stats.bulletSpeed,
			stats.damage * 0.65,
			color,
			4,
			pierce,
			false,
			cryo
		);
		spawnBullet(
			pools,
			player.x + 11,
			player.y - 14,
			0,
			-stats.bulletSpeed,
			stats.damage * 0.65,
			color,
			4,
			pierce,
			false,
			cryo
		);
		for (let k = 1; k <= multi; k += 1) {
			const ang = k * 0.09;
			spawnBullet(
				pools,
				player.x - 14,
				player.y - 10,
				-Math.sin(ang) * stats.bulletSpeed,
				-Math.cos(ang) * stats.bulletSpeed,
				stats.damage * 0.62,
				color,
				3.8,
				pierce,
				false,
				cryo
			);
			spawnBullet(
				pools,
				player.x + 14,
				player.y - 10,
				Math.sin(ang) * stats.bulletSpeed,
				-Math.cos(ang) * stats.bulletSpeed,
				stats.damage * 0.62,
				color,
				3.8,
				pierce,
				false,
				cryo
			);
		}
	} else if (spec.pattern === 'triple') {
		const barrels = 3 + multi * 2;
		for (let i = 0; i < barrels; i += 1) {
			const idx = i - (barrels - 1) * 0.5;
			const ang = idx * 0.08;
			spawnBullet(
				pools,
				player.x + idx * 8,
				player.y - 14,
				Math.sin(ang) * stats.bulletSpeed * 0.92,
				-Math.cos(ang) * stats.bulletSpeed * 0.92,
				stats.damage * (idx === 0 ? 0.85 : 0.72),
				color,
				5.2,
				pierce,
				false,
				cryo
			);
		}
	} else {
		const barrels = 1 + multi * 2;
		for (let i = 0; i < barrels; i += 1) {
			const idx = i - (barrels - 1) * 0.5;
			const ang = idx * 0.07;
			spawnBullet(
				pools,
				player.x + idx * 7,
				player.y - 18,
				Math.sin(ang) * stats.bulletSpeed * 1.24,
				-Math.cos(ang) * stats.bulletSpeed * 1.24,
				stats.damage * (idx === 0 ? 1.15 : 0.8),
				'#a98cc9',
				5.2,
				pierce,
				false,
				cryo
			);
		}
	}

	ev.shotShip = spec.id;
}

export function fireAuxiliaryWeapons(
	player: PlayerState,
	stats: ComputedPlayerStats,
	hasEnemies: boolean,
	dt: number,
	pools: NebulaPools,
	ev: NebulaFrameEvents
): void {
	if (player.modules.homing > 0) {
		player.missileCooldown -= dt;
		if (player.missileCooldown <= 0 && hasEnemies) {
			player.missileCooldown = 1.05;
			ev.missileLaunched = true;
			const total = 1 + player.modules.homing;
			for (let i = 0; i < total; i += 1) {
				const side = i % 2 === 0 ? -1 : 1;
				const spread = side * (0.35 + i * 0.12);
				spawnBullet(
					pools,
					player.x + side * 16,
					player.y - 6,
					Math.sin(spread) * 440,
					-Math.cos(spread) * 440,
					stats.damage * 1.5,
					'#d49a4c',
					5.5,
					0,
					true,
					0
				);
			}
		}
	}

	const droneCount = player.modules.drone;
	if (droneCount > 0) {
		player.droneAngle += dt * 3.0;
		player.droneFireCooldown -= dt;
		if (player.droneFireCooldown <= 0 && hasEnemies) {
			player.droneFireCooldown = 0.4;
			for (let d = 0; d < droneCount; d += 1) {
				const ang = player.droneAngle + (d / droneCount) * Math.PI * 2;
				spawnBullet(
					pools,
					player.x + Math.cos(ang) * 48,
					player.y + Math.sin(ang) * 48 - 8,
					0,
					-700,
					stats.damage * 0.55,
					'#62b38a',
					3.5,
					0,
					false,
					0
				);
			}
		}
	}

	if (player.powerups.wingmen > 0) {
		player.wingmanFireCooldown -= dt;
		if (player.wingmanFireCooldown <= 0) {
			player.wingmanFireCooldown = 0.22;
			ev.shotWingman = true;
			spawnBullet(
				pools,
				player.x - 58,
				player.y + 4,
				0,
				-760,
				stats.damage * 0.65,
				'#5fb4ad',
				4,
				0,
				false,
				0
			);
			spawnBullet(
				pools,
				player.x + 58,
				player.y + 4,
				0,
				-760,
				stats.damage * 0.65,
				'#5fb4ad',
				4,
				0,
				false,
				0
			);
		}
	}
}
