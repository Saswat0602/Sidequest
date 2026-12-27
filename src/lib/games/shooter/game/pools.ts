import { RunPerks } from './perks.js';
import type {
	BarrelSnapshot,
	BeamTraceSnapshot,
	ExplosionRingSnapshot,
	PickupSnapshot,
	PlayerSnapshot,
	ProjectileSnapshot,
	EnemySnapshot,
	ShooterArenaDef,
	ShooterStepEvents,
	WeaponId,
	WeaponInventoryState
} from '#lib/games/shooter/game/types.js';
import {
	BARREL_BLAST_RADIUS,
	BARREL_HP,
	MAX_BARRELS,
	MAX_BEAMS,
	MAX_ENEMIES,
	MAX_EXPLOSIONS,
	MAX_PICKUPS,
	MAX_PROJECTILES,
	PLAYER_MAX_HP,
	WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';

export interface InternalEnemy extends EnemySnapshot {
	hp: number;
	maxHp: number;
	knockVx: number;
	knockVy: number;
	shootTimer: number;
	windup: number;
	charge: number;
	spawnTimer: number;
	chillTimer: number;
	strafeSign: number;
	strafeTimer: number;
	staggerTimer: number;
	bossSummoned: boolean;
}

export interface InternalProjectile extends ProjectileSnapshot {
	damage: number;
	critMultiplier: number;
	knockback: number;
	distanceRemaining: number;
	shotSeq: number;
	heavy: boolean;
	bouncesLeft: number;
}

export interface InternalBarrel extends BarrelSnapshot {
	hp: number;
	chainTimer: number;
	detonating: boolean;
}

export interface InternalPickup extends PickupSnapshot {
	ttl: number;
}

export interface InternalBeam extends BeamTraceSnapshot {
	ttl: number;
	maxTtl: number;
}

export interface InternalExplosion extends ExplosionRingSnapshot {
	ttl: number;
	maxTtl: number;
}

export interface ShooterPools {
	readonly enemies: InternalEnemy[];
	readonly projectiles: InternalProjectile[];
	readonly barrels: InternalBarrel[];
	readonly pickups: InternalPickup[];
	readonly beams: InternalBeam[];
	readonly explosions: InternalExplosion[];
	readonly perks: RunPerks;
	readonly weaponMags: Record<WeaponId, WeaponInventoryState>;
	readonly events: ShooterStepEvents;
}

export function createShooterPools(): ShooterPools {
	const enemies: InternalEnemy[] = [];
	for (let i = 0; i < MAX_ENEMIES; i++) {
		enemies.push({
			active: false,
			kind: 'rusher',
			prevX: 0,
			prevY: 0,
			x: 0,
			y: 0,
			radius: 15,
			aimAngle: 0,
			hpRatio: 1,
			hitFlash: 0,
			telegraphRatio: 0,
			spawnRatio: 0,
			chillRatio: 0,
			bossPhase: 0,
			hp: 0,
			maxHp: 46,
			knockVx: 0,
			knockVy: 0,
			shootTimer: 0,
			windup: 0,
			charge: 0,
			spawnTimer: 0,
			chillTimer: 0,
			strafeSign: 1,
			strafeTimer: 1.5,
			staggerTimer: 0,
			bossSummoned: false
		});
	}

	const projectiles: InternalProjectile[] = [];
	for (let i = 0; i < MAX_PROJECTILES; i++) {
		projectiles.push({
			active: false,
			fromPlayer: true,
			prevX: 0,
			prevY: 0,
			x: 0,
			y: 0,
			vx: 0,
			vy: 0,
			radius: 4,
			colorHex: 0xffffff,
			damage: 0,
			critMultiplier: 1,
			knockback: 0,
			distanceRemaining: 0,
			shotSeq: 0,
			heavy: false,
			bouncesLeft: 0
		});
	}

	const barrels: InternalBarrel[] = [];
	for (let i = 0; i < MAX_BARRELS; i++) {
		barrels.push({
			active: false,
			kind: 'fuel',
			x: 0,
			y: 0,
			hpRatio: 1,
			fuseFlash: 0,
			hp: BARREL_HP,
			chainTimer: 0,
			detonating: false
		});
	}

	const pickups: InternalPickup[] = [];
	for (let i = 0; i < MAX_PICKUPS; i++) {
		pickups.push({ active: false, kind: 'ammo', x: 0, y: 0, pulsePhase: 0, ttl: 0 });
	}

	const beams: InternalBeam[] = [];
	for (let i = 0; i < MAX_BEAMS; i++) {
		beams.push({
			active: false,
			x1: 0,
			y1: 0,
			x2: 0,
			y2: 0,
			lifeRatio: 0,
			colorHex: 0xdb8c5a,
			ttl: 0,
			maxTtl: 0.22
		});
	}

	const explosions: InternalExplosion[] = [];
	for (let i = 0; i < MAX_EXPLOSIONS; i++) {
		explosions.push({
			active: false,
			x: 0,
			y: 0,
			maxRadius: BARREL_BLAST_RADIUS,
			lifeRatio: 0,
			ttl: 0,
			maxTtl: 0.34
		});
	}

	return {
		enemies,
		projectiles,
		barrels,
		pickups,
		beams,
		explosions,
		perks: new RunPerks(),
		weaponMags: {
			pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: 0 },
			smg: { mag: WEAPON_SPECS.smg.magSize, reserve: WEAPON_SPECS.smg.startingReserve },
			shotgun: { mag: WEAPON_SPECS.shotgun.magSize, reserve: WEAPON_SPECS.shotgun.startingReserve },
			railgun: { mag: WEAPON_SPECS.railgun.magSize, reserve: WEAPON_SPECS.railgun.startingReserve },
			rifle: { mag: WEAPON_SPECS.rifle.magSize, reserve: WEAPON_SPECS.rifle.startingReserve },
			flamer: { mag: WEAPON_SPECS.flamer.magSize, reserve: WEAPON_SPECS.flamer.startingReserve },
			minigun: { mag: WEAPON_SPECS.minigun.magSize, reserve: WEAPON_SPECS.minigun.startingReserve },
			plasma: { mag: WEAPON_SPECS.plasma.magSize, reserve: WEAPON_SPECS.plasma.startingReserve }
		},
		events: {
			firedWeapon: null,
			firedX: 600,
			dryClicked: false,
			reloaded: false,
			activeReloadSuccess: false,
			activeReloadFailed: false,
			hitEnemy: false,
			heavyKill: false,
			hits: Array.from({ length: MAX_ENEMIES }, () => ({ damage: 0, critical: false, x: 0, y: 0 })),
			killBursts: Array.from({ length: 12 }, () => ({
				x: 0,
				y: 0,
				dirX: 1,
				dirY: 0,
				kind: 'rusher' as const,
				colorHex: 0xd94440
			})),
			killBurstCount: 0,
			hitX: 600,
			critKill: false,
			critKillX: 600,
			barrelExploded: false,
			barrelKind: 'fuel',
			barrelX: 0,
			barrelY: 0,
			grenadeThrown: false,
			grenadeExploded: false,
			grenadeX: 0,
			grenadeY: 0,
			pickedUp: null,
			dodged: false,
			playerHurt: false,
			sniperLocked: false,
			bossEnraged: false,
			bossDefeated: false,
			bossX: 0,
			bossY: 0,
			waveCleared: false,
			gameOver: false
		}
	};
}

export function createInitialPlayerSnapshot(arena: ShooterArenaDef): PlayerSnapshot {
	return {
		prevX: arena.playerSpawn.x,
		prevY: arena.playerSpawn.y,
		x: arena.playerSpawn.x,
		y: arena.playerSpawn.y,
		aimAngle: 0,
		aimX: arena.playerSpawn.x + 120,
		aimY: arena.playerSpawn.y,
		hp: PLAYER_MAX_HP,
		maxHp: PLAYER_MAX_HP,
		activeWeapon: 'pistol',
		reloading: false,
		reloadProgress: 0,
		activeReloadLocked: false,
		empoweredMag: false,
		rolling: false,
		rollCooldownRatio: 1,
		grenadeCooldownRatio: 1,
		invulnerable: false,
		hurtFlash: 0,
		droneActive: false,
		droneX: arena.playerSpawn.x + 36,
		droneY: arena.playerSpawn.y,
		droneAngle: 0
	};
}

export function resetPoolsForArena(pools: ShooterPools, arena: ShooterArenaDef): void {
	pools.perks.reset();
	for (const id of WEAPON_ORDER) {
		pools.weaponMags[id].mag = WEAPON_SPECS[id].magSize;
		pools.weaponMags[id].reserve = WEAPON_SPECS[id].startingReserve;
	}
	for (let i = 0; i < MAX_ENEMIES; i++) pools.enemies[i].active = false;
	for (let i = 0; i < MAX_PROJECTILES; i++) pools.projectiles[i].active = false;
	for (let i = 0; i < MAX_PICKUPS; i++) pools.pickups[i].active = false;
	for (let i = 0; i < MAX_BEAMS; i++) pools.beams[i].active = false;
	for (let i = 0; i < MAX_EXPLOSIONS; i++) pools.explosions[i].active = false;
	resetBarrelsInPool(pools.barrels, arena);
}

export function resetBarrelsInPool(barrels: InternalBarrel[], arena: ShooterArenaDef): void {
	for (let i = 0; i < MAX_BARRELS; i++) {
		if (i < arena.barrels.length) {
			const def = arena.barrels[i];
			const b = barrels[i];
			b.active = true;
			b.kind = i === 1 ? 'cryo' : i === 3 ? 'shock' : 'fuel';
			b.x = def.x;
			b.y = def.y;
			b.hp = BARREL_HP;
			b.hpRatio = 1;
			b.fuseFlash = 0;
			b.chainTimer = 0;
			b.detonating = false;
		} else {
			barrels[i].active = false;
		}
	}
}

export function clearEventsInPlace(events: ShooterStepEvents): void {
	events.firedWeapon = null;
	events.dryClicked = false;
	events.reloaded = false;
	events.activeReloadSuccess = false;
	events.activeReloadFailed = false;
	if (events.hitEnemy) {
		for (let i = 0; i < events.hits.length; i++) {
			events.hits[i].damage = 0;
			events.hits[i].critical = false;
		}
	}
	events.heavyKill = false;
	events.hitEnemy = false;
	events.killBurstCount = 0;
	events.critKill = false;
	events.barrelExploded = false;
	events.barrelKind = 'fuel';
	events.grenadeThrown = false;
	events.grenadeExploded = false;
	events.pickedUp = null;
	events.dodged = false;
	events.playerHurt = false;
	events.sniperLocked = false;
	events.bossEnraged = false;
	events.bossDefeated = false;
	events.waveCleared = false;
	events.gameOver = false;
}
