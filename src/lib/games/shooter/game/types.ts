export type ShooterArenaId = 'warehouse' | 'foundry' | 'reactor' | 'courtyard';

export type ShooterMedal = 'none' | 'bronze' | 'silver' | 'gold';

export type ShooterRank = 'none' | 'C' | 'B' | 'A' | 'S';

export type ShooterPhase = 'menu' | 'playing' | 'paused' | 'wave-clear' | 'gameover';

export type ShooterFireMode = 'auto' | 'manual';

export type WeaponId =
	'pistol' | 'smg' | 'shotgun' | 'railgun' | 'rifle' | 'flamer' | 'minigun' | 'plasma';

export type ShooterUpgradeId = 'hull' | 'damage' | 'reload' | 'mobility' | 'grenade' | 'scavenger';

export interface ShooterUpgradeSpec {
	readonly id: ShooterUpgradeId;
	readonly name: string;
	readonly desc: string;
	readonly maxRank: number;
	readonly baseCost: number;
	readonly costStep: number;
}

export interface ShooterRunEconomyConfig {
	readonly operatorLevel: number;
	readonly upgrades: Readonly<Record<ShooterUpgradeId, number>>;
	readonly loadout: readonly WeaponId[];
}

export type EnemyKind =
	'rusher' | 'trooper' | 'bruiser' | 'shielder' | 'bomber' | 'sniper' | 'juggernaut';

export type PickupKind = 'ammo' | 'medkit';

export type BarrelKind = 'fuel' | 'cryo' | 'shock';

export interface WeaponSpec {
	readonly id: WeaponId;
	readonly slot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
	readonly label: string;
	readonly shortLabel: string;
	readonly audioCue: 'gun_pistol' | 'gun_smg' | 'gun_shotgun' | 'gun_railgun';
	readonly pitchRate?: number;
	readonly roleTag: string;
	readonly magSize: number;
	readonly startingReserve: number;
	readonly maxReserve: number;
	readonly infiniteReserve: boolean;
	readonly fireCooldownSec: number;
	readonly reloadDurationSec: number;
	readonly pellets: number;
	readonly spreadRad: number;
	readonly damage: number;
	readonly critMultiplier: number;
	readonly projectileSpeed: number;
	readonly range: number;
	readonly hitscan: boolean;
	readonly piercing: boolean;
	readonly knockback: number;
	readonly screenShake: number;
}

export interface EnemySpec {
	readonly kind: EnemyKind;
	readonly label: string;
	readonly radius: number;
	readonly maxHp: number;
	readonly speed: number;
	readonly touchDamage: number;
	readonly scoreValue: number;
	readonly shootCooldownSec: number;
	readonly projectileSpeed: number;
	readonly projectileDamage: number;
	readonly preferredRange: number;
	readonly colorHex: number;
}

export interface CoverRect {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

export interface Point2D {
	readonly x: number;
	readonly y: number;
}

export interface BarrelDef {
	readonly id: string;
	readonly x: number;
	readonly y: number;
}

export interface ShooterMedalThresholds {
	readonly bronze: number;
	readonly silver: number;
	readonly gold: number;
}

export interface ShooterArenaDef {
	readonly id: ShooterArenaId;
	readonly name: string;
	readonly tagline: string;
	readonly width: number;
	readonly height: number;
	readonly playerSpawn: Point2D;
	readonly covers: readonly CoverRect[];
	readonly barrels: readonly BarrelDef[];
	readonly enemySpawns: readonly Point2D[];
	readonly parMedals: ShooterMedalThresholds;
}

export interface ShooterInputFrame {
	moveX: number;
	moveY: number;
	aimX: number;
	aimY: number;
	firing: boolean;
	firePressed: boolean;
	reloadPressed: boolean;
	dodgePressed: boolean;
	grenadePressed: boolean;
	switchWeapon: WeaponId | null;
	cycleWeaponDelta: -1 | 0 | 1;
}

export interface WeaponInventoryState {
	mag: number;
	reserve: number;
}

export interface PlayerSnapshot {
	prevX: number;
	prevY: number;
	x: number;
	y: number;
	aimAngle: number;
	aimX: number;
	aimY: number;
	hp: number;
	maxHp: number;
	activeWeapon: WeaponId;
	reloading: boolean;
	reloadProgress: number;
	activeReloadLocked: boolean;
	empoweredMag: boolean;
	rolling: boolean;
	rollCooldownRatio: number;
	grenadeCooldownRatio: number;
	invulnerable: boolean;
	hurtFlash: number;
	droneActive: boolean;
	droneX: number;
	droneY: number;
	droneAngle: number;
}

export interface EnemySnapshot {
	active: boolean;
	kind: EnemyKind;
	prevX: number;
	prevY: number;
	x: number;
	y: number;
	radius: number;
	aimAngle: number;
	hpRatio: number;
	hitFlash: number;
	telegraphRatio: number;
	spawnRatio: number;
	chillRatio: number;
	bossPhase: 0 | 1 | 2;
}

export interface ProjectileSnapshot {
	active: boolean;
	fromPlayer: boolean;
	prevX: number;
	prevY: number;
	x: number;
	y: number;
	vx: number;
	vy: number;
	radius: number;
	colorHex: number;
}

export interface BarrelSnapshot {
	active: boolean;
	kind: BarrelKind;
	x: number;
	y: number;
	hpRatio: number;
	fuseFlash: number;
}

export interface GrenadeSnapshot {
	active: boolean;
	x: number;
	y: number;
	z: number;
	fuseRatio: number;
	blastRadius: number;
}

export interface PickupSnapshot {
	active: boolean;
	kind: PickupKind;
	x: number;
	y: number;
	pulsePhase: number;
}

export interface BeamTraceSnapshot {
	active: boolean;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	lifeRatio: number;
	colorHex: number;
}

export interface ExplosionRingSnapshot {
	active: boolean;
	x: number;
	y: number;
	maxRadius: number;
	lifeRatio: number;
}

export interface KillBurstEvent {
	x: number;
	y: number;
	dirX: number;
	dirY: number;
	kind: EnemyKind;
	colorHex: number;
}

export interface ShooterStepEvents {
	firedWeapon: WeaponId | null;
	firedX: number;
	dryClicked: boolean;
	reloaded: boolean;
	activeReloadSuccess: boolean;
	activeReloadFailed: boolean;
	hitEnemy: boolean;
	heavyKill: boolean;
	hits: { damage: number; critical: boolean; x: number; y: number }[];
	killBursts: KillBurstEvent[];
	killBurstCount: number;
	hitX: number;
	critKill: boolean;
	critKillX: number;
	barrelExploded: boolean;
	barrelKind: BarrelKind;
	barrelX: number;
	barrelY: number;
	grenadeThrown: boolean;
	grenadeExploded: boolean;
	grenadeX: number;
	grenadeY: number;
	pickedUp: PickupKind | null;
	dodged: boolean;
	playerHurt: boolean;
	sniperLocked: boolean;
	bossEnraged: boolean;
	bossDefeated: boolean;
	bossX: number;
	bossY: number;
	waveCleared: boolean;
	gameOver: boolean;
}

export interface ShooterHudSummary {
	phase: ShooterPhase;
	fireMode: ShooterFireMode;
	arenaId: ShooterArenaId;
	score: number;
	wave: number;
	wavesCleared: number;
	remainingEnemies: number;
	kills: number;
	critKills: number;
	barrelKills: number;
	shotsFired: number;
	shotsHit: number;
	elapsedMs: number;
	hp: number;
	maxHp: number;
	activeWeapon: WeaponId;
	mag: number;
	magSize: number;
	reserve: number;
	infiniteReserve: boolean;
	reloading: boolean;
	reloadProgress: number;
	activeReloadLocked: boolean;
	empoweredMag: boolean;
	cooldown: number;
	rollReadyRatio: number;
	grenadeReadyRatio: number;
	perks: import('./perks.js').RunPerks;
	comboCount: number;
	peakCombo: number;
	streakLabel: string;
	streakId: number;
	bossActive: boolean;
	bossHpRatio: number;
	bossEnraged: boolean;
	loadout: readonly WeaponId[];
	weaponMags: Readonly<Record<WeaponId, WeaponInventoryState>>;
}

export interface ShooterSnapshot {
	readonly arena: ShooterArenaDef;
	readonly player: PlayerSnapshot;
	readonly enemies: readonly EnemySnapshot[];
	readonly projectiles: readonly ProjectileSnapshot[];
	readonly barrels: readonly BarrelSnapshot[];
	readonly pickups: readonly PickupSnapshot[];
	readonly beams: readonly BeamTraceSnapshot[];
	readonly explosions: readonly ExplosionRingSnapshot[];
	readonly grenade: GrenadeSnapshot;
	readonly summary: ShooterHudSummary;
}
