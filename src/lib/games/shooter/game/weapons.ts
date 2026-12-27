import type { EnemyKind, EnemySpec, WeaponId, WeaponSpec } from '#lib/games/shooter/game/types.js';

export const PLAYER_RADIUS = 16;
export const PLAYER_SPEED = 278;
export const PLAYER_MAX_HP = 100;
export const DODGE_DURATION_SEC = 0.24;
export const DODGE_IFRAMES_SEC = 0.22;
export const DODGE_COOLDOWN_SEC = 1.05;
export const DODGE_SPEED_MULTIPLIER = 2.4;

export const BARREL_RADIUS = 16;
export const BARREL_HP = 25;
export const BARREL_BLAST_RADIUS = 152;
export const BARREL_BLAST_DAMAGE = 170;
export const BARREL_CHAIN_DELAY_SEC = 0.08;
export const CRYO_BLAST_RADIUS = 175;
export const CRYO_BLAST_DAMAGE = 65;
export const CRYO_CHILL_SEC = 3.5;
export const CRYO_SLOW_MULT = 0.65;
export const SHOCK_ARC_RADIUS = 220;
export const SHOCK_ARC_DAMAGE = 110;
export const SHOCK_MAX_TARGETS = 4;

export const GRENADE_COOLDOWN_SEC = 8;
export const GRENADE_FUSE_SEC = 1.05;
export const GRENADE_BLAST_RADIUS = 148;
export const GRENADE_BLAST_DAMAGE = 210;
export const GRENADE_MAX_DIST = 420;
export const GRENADE_RADIUS = 7;

export const PICKUP_RADIUS = 19;
export const PICKUP_LIFETIME_SEC = 14;
export const PICKUP_MEDKIT_HEAL = 28;

export const COMBO_WINDOW_SEC = 3.2;

export const MAX_ENEMIES = 36;
export const MAX_PROJECTILES = 96;
export const MAX_BARRELS = 16;
export const MAX_PICKUPS = 16;
export const MAX_BEAMS = 8;
export const MAX_EXPLOSIONS = 12;

export const WEAPON_ORDER: readonly WeaponId[] = ['pistol', 'smg', 'shotgun', 'railgun'];

export const WEAPON_SPECS: Readonly<Record<WeaponId, WeaponSpec>> = {
	pistol: {
		id: 'pistol',
		slot: 1,
		label: 'Service Pistol',
		shortLabel: 'Pistol',
		audioCue: 'gun_pistol',
		magSize: 12,
		startingReserve: 0,
		maxReserve: 0,
		infiniteReserve: true,
		fireCooldownSec: 0.22,
		reloadDurationSec: 0.9,
		pellets: 1,
		spreadRad: 0.025,
		damage: 32,
		critMultiplier: 1.75,
		projectileSpeed: 940,
		range: 920,
		hitscan: false,
		piercing: false,
		knockback: 115,
		screenShake: 2.0
	},
	smg: {
		id: 'smg',
		slot: 2,
		label: 'Tactical SMG',
		shortLabel: 'SMG',
		audioCue: 'gun_smg',
		magSize: 30,
		startingReserve: 90,
		maxReserve: 180,
		infiniteReserve: false,
		fireCooldownSec: 0.085,
		reloadDurationSec: 1.15,
		pellets: 1,
		spreadRad: 0.085,
		damage: 17,
		critMultiplier: 1.4,
		projectileSpeed: 890,
		range: 740,
		hitscan: false,
		piercing: false,
		knockback: 46,
		screenShake: 1.3
	},
	shotgun: {
		id: 'shotgun',
		slot: 3,
		label: 'Breach Shotgun',
		shortLabel: 'Shotgun',
		audioCue: 'gun_shotgun',
		magSize: 6,
		startingReserve: 18,
		maxReserve: 36,
		infiniteReserve: false,
		fireCooldownSec: 0.56,
		reloadDurationSec: 1.32,
		pellets: 6,
		spreadRad: 0.28,
		damage: 22,
		critMultiplier: 1.5,
		projectileSpeed: 840,
		range: 430,
		hitscan: false,
		piercing: false,
		knockback: 220,
		screenShake: 5.5
	},
	railgun: {
		id: 'railgun',
		slot: 4,
		label: 'Arc Railgun',
		shortLabel: 'Railgun',
		audioCue: 'gun_railgun',
		magSize: 4,
		startingReserve: 8,
		maxReserve: 16,
		infiniteReserve: false,
		fireCooldownSec: 0.76,
		reloadDurationSec: 1.5,
		pellets: 1,
		spreadRad: 0,
		damage: 125,
		critMultiplier: 1.85,
		projectileSpeed: 2400,
		range: 1420,
		hitscan: true,
		piercing: true,
		knockback: 310,
		screenShake: 7.5
	}
};

export const ENEMY_SPECS: Readonly<Record<EnemyKind, EnemySpec>> = {
	rusher: {
		kind: 'rusher',
		label: 'Flanker',
		radius: 15,
		maxHp: 46,
		speed: 196,
		touchDamage: 16,
		scoreValue: 100,
		shootCooldownSec: 0,
		projectileSpeed: 0,
		projectileDamage: 0,
		preferredRange: 0,
		colorHex: 0xd94440
	},
	trooper: {
		kind: 'trooper',
		label: 'Trooper',
		radius: 16,
		maxHp: 74,
		speed: 136,
		touchDamage: 12,
		scoreValue: 160,
		shootCooldownSec: 1.65,
		projectileSpeed: 420,
		projectileDamage: 13,
		preferredRange: 270,
		colorHex: 0xc97335
	},
	bruiser: {
		kind: 'bruiser',
		label: 'Bruiser',
		radius: 22,
		maxHp: 190,
		speed: 88,
		touchDamage: 24,
		scoreValue: 290,
		shootCooldownSec: 2.15,
		projectileSpeed: 345,
		projectileDamage: 19,
		preferredRange: 215,
		colorHex: 0x8f2421
	},
	shielder: {
		kind: 'shielder',
		label: 'Shielder',
		radius: 18,
		maxHp: 92,
		speed: 112,
		touchDamage: 17,
		scoreValue: 220,
		shootCooldownSec: 0,
		projectileSpeed: 0,
		projectileDamage: 0,
		preferredRange: 0,
		colorHex: 0x53768b
	},
	bomber: {
		kind: 'bomber',
		label: 'Bomber',
		radius: 15,
		maxHp: 54,
		speed: 212,
		touchDamage: 28,
		scoreValue: 150,
		shootCooldownSec: 0,
		projectileSpeed: 0,
		projectileDamage: 0,
		preferredRange: 0,
		colorHex: 0xc7642e
	},
	sniper: {
		kind: 'sniper',
		label: 'Sniper',
		radius: 15,
		maxHp: 68,
		speed: 112,
		touchDamage: 12,
		scoreValue: 230,
		shootCooldownSec: 3.1,
		projectileSpeed: 980,
		projectileDamage: 24,
		preferredRange: 440,
		colorHex: 0x7a4f96
	},
	juggernaut: {
		kind: 'juggernaut',
		label: 'Juggernaut',
		radius: 26,
		maxHp: 580,
		speed: 90,
		touchDamage: 32,
		scoreValue: 750,
		shootCooldownSec: 3,
		projectileSpeed: 280,
		projectileDamage: 14,
		preferredRange: 0,
		colorHex: 0x943947
	}
};

export function isWeaponId(value: unknown): value is WeaponId {
	return value === 'pistol' || value === 'smg' || value === 'shotgun' || value === 'railgun';
}

export const BOMBER_RADIUS = 106;
export const CHARGE_DISTANCE = 340;
export const ENEMY_SPAWN_DELAY_SEC = 0.9;
export const SNIPER_LOCK_SEC = 0.8;
export const BOSS_ENRAGED_STAGGER_SEC = 0.55;
