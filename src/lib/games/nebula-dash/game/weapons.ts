import { SHIP_CLASSES } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import { FLEET_SHIPS, type FleetShipId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import type {
	BulletSlot,
	ComputedPlayerStats,
	PlayerState,
	SpriteKey
} from '#lib/games/nebula-dash/game/types.js';

type BulletSpecialTag =
	'none' | 'armor_melt' | 'burn_dot' | 'sonic_eraser' | 'gravity_well' | 'tesla_chain';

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
	cryo: number,
	spriteKey: SpriteKey,
	specialTag: BulletSpecialTag = 'none'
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
	b.spriteKey = cryo > 0 && !homing ? 'wpn_cryo_shard' : spriteKey;
	b.specialTag = specialTag;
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
	ev: NebulaFrameEvents,
	activeFleetShip?: FleetShipId
): void {
	const legacySpec = SHIP_CLASSES[player.shipId];
	const fleetSpec = activeFleetShip ? FLEET_SHIPS[activeFleetShip] : null;
	const pattern = fleetSpec ? fleetSpec.pattern : legacySpec.pattern;
	const multi = player.modules.multishot;
	const cryo = player.modules.cryo;
	const color =
		player.powerups.overdrive > 0 ? '#d49a4c' : (fleetSpec?.accent ?? legacySpec.accent);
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
				6,
				pierce + 1,
				false,
				cryo,
				'wpn_hyper_beam'
			);
		}
		ev.shotHyper = true;
		return;
	}

	switch (pattern) {
		case 'vulcan':
		case 'twin': {
			const sprite: SpriteKey = pattern === 'vulcan' ? 'wpn_vulcan_bolt' : 'wpn_twin_plasma';
			const tag: BulletSpecialTag = pattern === 'twin' ? 'armor_melt' : 'none';
			spawnBullet(
				pools,
				player.x - 11,
				player.y - 14,
				0,
				-stats.bulletSpeed,
				stats.damage * 0.65,
				color,
				4.5,
				pierce,
				false,
				cryo,
				sprite,
				tag
			);
			spawnBullet(
				pools,
				player.x + 11,
				player.y - 14,
				0,
				-stats.bulletSpeed,
				stats.damage * 0.65,
				color,
				4.5,
				pierce,
				false,
				cryo,
				sprite,
				tag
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
					4,
					pierce,
					false,
					cryo,
					sprite,
					tag
				);
				spawnBullet(
					pools,
					player.x + 14,
					player.y - 10,
					Math.sin(ang) * stats.bulletSpeed,
					-Math.cos(ang) * stats.bulletSpeed,
					stats.damage * 0.62,
					color,
					4,
					pierce,
					false,
					cryo,
					sprite,
					tag
				);
			}
			break;
		}
		case 'spread': {
			const barrels = 3 + multi * 2;
			for (let i = 0; i < barrels; i += 1) {
				const idx = i - (barrels - 1) * 0.5;
				const ang = idx * 0.09;
				spawnBullet(
					pools,
					player.x + idx * 8,
					player.y - 14,
					Math.sin(ang) * stats.bulletSpeed * 0.94,
					-Math.cos(ang) * stats.bulletSpeed * 0.94,
					stats.damage * (idx === 0 ? 0.88 : 0.72),
					color,
					5.5,
					pierce,
					false,
					cryo,
					'wpn_spread_shard',
					'burn_dot'
				);
			}
			break;
		}
		case 'rail': {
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
					stats.damage * (idx === 0 ? 1.18 : 0.8),
					'#a98cc9',
					6,
					pierce + 1,
					false,
					cryo,
					'wpn_railgun_beam'
				);
			}
			break;
		}
		case 'sonic': {
			spawnBullet(
				pools,
				player.x,
				player.y - 16,
				0,
				-stats.bulletSpeed * 0.88,
				stats.damage * 1.1,
				'#62b38a',
				12,
				pierce + 1,
				false,
				cryo,
				'wpn_sonic_wave',
				'sonic_eraser'
			);
			for (let k = 1; k <= multi; k += 1) {
				const ang = k * 0.14;
				spawnBullet(
					pools,
					player.x,
					player.y - 12,
					-Math.sin(ang) * stats.bulletSpeed * 0.85,
					-Math.cos(ang) * stats.bulletSpeed * 0.85,
					stats.damage * 0.75,
					'#62b38a',
					9,
					pierce,
					false,
					cryo,
					'wpn_sonic_wave',
					'sonic_eraser'
				);
				spawnBullet(
					pools,
					player.x,
					player.y - 12,
					Math.sin(ang) * stats.bulletSpeed * 0.85,
					-Math.cos(ang) * stats.bulletSpeed * 0.85,
					stats.damage * 0.75,
					'#62b38a',
					9,
					pierce,
					false,
					cryo,
					'wpn_sonic_wave',
					'sonic_eraser'
				);
			}
			break;
		}
		case 'nova': {
			const barrels = 3 + multi * 2;
			for (let i = 0; i < barrels; i += 1) {
				const idx = i - (barrels - 1) * 0.5;
				const ang = idx * 0.11;
				spawnBullet(
					pools,
					player.x + idx * 9,
					player.y - 16,
					Math.sin(ang) * stats.bulletSpeed * 0.84,
					-Math.cos(ang) * stats.bulletSpeed * 0.84,
					stats.damage * 0.9,
					color,
					7.5,
					pierce,
					false,
					cryo,
					'wpn_nova_orb'
				);
			}
			break;
		}
		case 'gravity': {
			spawnBullet(
				pools,
				player.x,
				player.y - 18,
				0,
				-stats.bulletSpeed * 0.72,
				stats.damage * 1.15,
				color,
				11,
				pierce + 2,
				false,
				cryo,
				'wpn_gravity_well',
				'gravity_well'
			);
			for (let k = 1; k <= multi; k += 1) {
				spawnBullet(
					pools,
					player.x - k * 18,
					player.y - 10,
					-k * 28,
					-stats.bulletSpeed * 0.88,
					stats.damage * 0.65,
					'#68c3c9',
					5.5,
					pierce,
					false,
					cryo,
					'wpn_cryo_shard'
				);
				spawnBullet(
					pools,
					player.x + k * 18,
					player.y - 10,
					k * 28,
					-stats.bulletSpeed * 0.88,
					stats.damage * 0.65,
					'#68c3c9',
					5.5,
					pierce,
					false,
					cryo,
					'wpn_cryo_shard'
				);
			}
			break;
		}
		case 'tesla': {
			const barrels = 2 + multi;
			for (let i = 0; i < barrels; i += 1) {
				const idx = i - (barrels - 1) * 0.5;
				const ang = idx * 0.08;
				spawnBullet(
					pools,
					player.x + idx * 14,
					player.y - 16,
					Math.sin(ang) * stats.bulletSpeed * 1.05,
					-Math.cos(ang) * stats.bulletSpeed * 1.05,
					stats.damage * 0.86,
					'#c48cb8',
					6.5,
					pierce,
					false,
					cryo,
					'wpn_tesla_coil',
					'tesla_chain'
				);
			}
			break;
		}
	}

	ev.shotShip = legacySpec.id;
}

export function fireAuxiliaryWeapons(
	player: PlayerState,
	stats: ComputedPlayerStats,
	hasEnemies: boolean,
	dt: number,
	pools: NebulaPools,
	ev: NebulaFrameEvents,
	permanentDrones = 0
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
					6,
					0,
					true,
					0,
					'wpn_homing_missile'
				);
			}
		}
	}

	const droneCount = Math.min(4, player.modules.drone + permanentDrones);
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
					4,
					0,
					false,
					0,
					'wpn_vulcan_bolt'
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
				4.5,
				0,
				false,
				0,
				'wpn_twin_plasma'
			);
			spawnBullet(
				pools,
				player.x + 58,
				player.y + 4,
				0,
				-760,
				stats.damage * 0.65,
				'#5fb4ad',
				4.5,
				0,
				false,
				0,
				'wpn_twin_plasma'
			);
		}
	}
}
