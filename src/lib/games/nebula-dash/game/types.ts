export const NEBULA_WORLD_W = 760;
export const NEBULA_WORLD_H = 920;

export const NEBULA_PLAYER_MIN_X = 32;
export const NEBULA_PLAYER_MAX_X = NEBULA_WORLD_W - 32;
export const NEBULA_PLAYER_MIN_Y = 76;
export const NEBULA_PLAYER_MAX_Y = NEBULA_WORLD_H - 36;

export type NebulaPhase =
	'menu' | 'playing' | 'warping' | 'paused' | 'hangar' | 'gameover' | 'victory';

export type ShipClassId = 'valkyrie' | 'titan' | 'spectre';
export type DifficultyId = 'veteran' | 'ace' | 'nightmare';
export type PowerupId = 'overdrive' | 'beam' | 'shield' | 'wingmen' | 'chrono' | 'repair';
export type ActivePowerupId = Exclude<PowerupId, 'repair'>;
export type ModuleId =
	| 'multishot'
	| 'homing'
	| 'drone'
	| 'chain'
	| 'pierce'
	| 'dashnova'
	| 'cryo'
	| 'magnet'
	| 'overclock';
export type ShopUpgradeId =
	'repair' | 'damage' | 'firerate' | 'maxhull' | 'shield' | 'speed' | 'magnet';
export type EnemyKind =
	| 'scout'
	| 'dart'
	| 'interceptor'
	| 'swarmer'
	| 'gunship'
	| 'sniper'
	| 'sentinel'
	| 'minelayer'
	| 'carrier';
export type BossKind = 'vanguard' | 'citadel' | 'leviathan' | 'omega';
export type FormationKind = 'line' | 'chevron' | 'pincer' | 'stagger';
export type NebulaMedal = 'none' | 'bronze' | 'silver' | 'gold';

export type SpriteKey =
	| 'player_valkyrie'
	| 'player_titan'
	| 'player_spectre'
	| 'player_mk1_viper'
	| 'player_mk2_falcon'
	| 'player_mk3_striker'
	| 'player_mk4_phantom'
	| 'player_mk5_aegis'
	| 'player_mk6_seraphim'
	| 'player_mk7_chronos'
	| 'player_mk8_valkyrie'
	| 'ally_wingman'
	| 'enemy_scout'
	| 'enemy_dart'
	| 'enemy_interceptor'
	| 'enemy_swarmer'
	| 'enemy_gunship'
	| 'enemy_sniper'
	| 'enemy_sentinel'
	| 'enemy_minelayer'
	| 'enemy_carrier'
	| 'boss_vanguard'
	| 'boss_citadel'
	| 'boss_leviathan'
	| 'boss_omega'
	| 'pu_overdrive'
	| 'pu_beam'
	| 'pu_shield'
	| 'pu_wingmen'
	| 'pu_chrono'
	| 'pu_repair'
	| 'pu_star_crystal'
	| 'pu_weapon_power'
	| 'pu_mega_nuke'
	| 'pu_magnet'
	| 'pu_spread_shot'
	| 'pu_missile_pod'
	| 'wpn_vulcan_bolt'
	| 'wpn_twin_plasma'
	| 'wpn_spread_shard'
	| 'wpn_homing_missile'
	| 'wpn_railgun_beam'
	| 'wpn_sonic_wave'
	| 'wpn_nova_orb'
	| 'wpn_nuke_torpedo'
	| 'wpn_cryo_shard'
	| 'wpn_gravity_well'
	| 'wpn_tesla_coil'
	| 'wpn_hyper_beam'
	| 'wpn_enemy_orb'
	| 'wpn_enemy_needle'
	| 'wpn_enemy_chakram'
	| 'wpn_boss_laser'
	| 'vfx_emp_ring'
	| 'vfx_exp_01'
	| 'vfx_exp_02'
	| 'vfx_exp_03'
	| 'vfx_muzzle_flash'
	| 'vfx_shield_dome'
	| 'vfx_thruster_jet'
	| 'env_boss_turret'
	| 'env_boss_warning'
	| 'env_dash_afterimage'
	| 'env_laser_telegraph'
	| 'env_lock_reticle'
	| 'env_nebula_rift'
	| 'env_orbital_station'
	| 'env_planet_ringed'
	| 'env_warp_gate'
	| 'haz_asteroid'
	| 'haz_space_mine'
	| 'haz_warp_portal';

export interface ShipClassSpec {
	readonly id: ShipClassId;
	readonly key: '1' | '2' | '3';
	readonly sprite: SpriteKey;
	readonly name: string;
	readonly shortName: string;
	readonly role: string;
	readonly accent: string;
	readonly desc: string;
	readonly hullBase: number;
	readonly shieldBase: number;
	readonly speedMult: number;
	readonly fireRateMult: number;
	readonly damageMult: number;
	readonly dashMult: number;
	readonly pattern: 'twin' | 'triple' | 'rail';
	readonly innatePierce: number;
	readonly innateEmpMult: number;
}

export interface DifficultySpec {
	readonly id: DifficultyId;
	readonly index: number;
	readonly label: string;
	readonly hpMult: number;
	readonly bulletSpeedMult: number;
	readonly fireRateMult: number;
	readonly spawnMult: number;
	readonly eliteChance: number;
	readonly rewardMult: number;
	readonly desc: string;
}

export interface PowerupSpec {
	readonly id: PowerupId;
	readonly name: string;
	readonly sprite: SpriteKey;
	readonly color: string;
	readonly duration: number;
}

export interface ModuleSpec {
	readonly id: ModuleId;
	readonly name: string;
	readonly maxRank: number;
	readonly describe: (rank: number) => string;
}

export interface ShopUpgradeSpec {
	readonly id: ShopUpgradeId;
	readonly name: string;
	readonly desc: string;
	readonly baseCost: number;
	readonly costStep: number;
	readonly maxLevel: number;
	readonly repeatable: boolean;
}

export interface EnemyArchetypeSpec {
	readonly kind: EnemyKind;
	readonly sprite: SpriteKey;
	readonly size: number;
	readonly radius: number;
	readonly hp: number;
	readonly speed: number;
	readonly score: number;
	readonly scrap: number;
	readonly color: string;
	readonly fireRate: number;
}

export interface BossSpec {
	readonly id: BossKind;
	readonly sprite: SpriteKey;
	readonly name: string;
	readonly hp: number;
	readonly color: string;
	readonly width: number;
	readonly height: number;
	readonly scrapReward: number;
	readonly phases: 2 | 3;
	readonly hasTurrets: boolean;
}

export interface WaveDefinition {
	readonly formation: FormationKind;
	readonly counts: Readonly<Partial<Record<EnemyKind, number>>>;
	readonly interval: number;
}

export interface SectorSpec {
	readonly num: number;
	readonly backdropTier?: number;
	readonly name: string;
	readonly accent: string;
	readonly waves: readonly WaveDefinition[];
	readonly boss: BossSpec | null;
}

export interface NebulaInputFrame {
	moveX: number;
	moveY: number;
	pointerActive: boolean;
	pointerTargetX: number;
	pointerTargetY: number;
	firing: boolean;
	autoFireTogglePressed: boolean;
	dashPressed: boolean;
	empPressed: boolean;
	bombPressed?: boolean;
	ultimatePressed?: boolean;
	swapShip: ShipClassId | null;
	cycleShipDelta: number;
}

export interface ComputedPlayerStats {
	damage: number;
	fireInterval: number;
	bulletSpeed: number;
	pierce: number;
	moveSpeed: number;
	dashCooldownMax: number;
	magnetRadius: number;
	scrapMultiplier: number;
	shieldRegenRate: number;
	empChargeMultiplier: number;
}

export interface PlayerState {
	shipId: ShipClassId;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	tilt: number;
	prevTilt: number;
	radius: number;
	hull: number;
	maxHull: number;
	shield: number;
	maxShield: number;
	shieldRegenDelay: number;
	shieldWasFull: boolean;
	shieldRecharging: boolean;
	fireCooldown: number;
	missileCooldown: number;
	droneAngle: number;
	prevDroneAngle: number;
	droneFireCooldown: number;
	wingmanFireCooldown: number;
	dashCooldown: number;
	dashActiveTimer: number;
	dashDirX: number;
	dashDirY: number;
	invulnTimer: number;
	swapCooldown: number;
	empCharge: number;
	empWasReady: boolean;
	lowHullAlarmTimer: number;
	scrapHealCounter: number;
	grazeFlashTimer: number;
	modules: Record<ModuleId, number>;
	shopLevels: Record<ShopUpgradeId, number>;
	powerups: Record<ActivePowerupId, number>;
}

export interface BulletSlot {
	active: boolean;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	damage: number;
	radius: number;
	color: string;
	pierce: number;
	homing: boolean;
	cryo: number;
	life: number;
	isMine: boolean;
	grazed: boolean;
	lastHitA: number;
	lastHitB: number;
	lastHitC: number;
	lastHitD: number;
}

export interface TurretState {
	id: 0 | 1;
	ox: number;
	oy: number;
	hp: number;
	maxHp: number;
	radius: number;
	fireTimer: number;
	flashTimer: number;
}

export interface EnemySlot {
	active: boolean;
	uid: number;
	kind: EnemyKind | 'boss';
	bossId: BossKind | null;
	sprite: SpriteKey;
	name: string;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	targetY: number;
	size: number;
	drawW: number;
	drawH: number;
	radius: number;
	hp: number;
	maxHp: number;
	speed: number;
	score: number;
	scrap: number;
	color: string;
	fireTimer: number;
	fireRate: number;
	beamCooldown: number;
	patternIndex: number;
	phaseNum: number;
	maxPhases: number;
	phase: number;
	prevAngle: number;
	angle: number;
	flashTimer: number;
	chillTimer: number;
	chillFactor: number;
	stunTimer: number;
	telegraphTimer: number;
	aimAngle: number;
	isElite: boolean;
	isBoss: boolean;
	pendingKill: boolean;
	turretCount: number;
	turret0: TurretState;
	turret1: TurretState;
	armorMeltStacks?: number;
	armorMeltTimer?: number;
	burnTimer?: number;
	burnDps?: number;
}

export interface PickupSlot {
	active: boolean;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	value: number;
	kind: 'scrap' | 'powerup' | 'crystal';
	powerupId: PowerupId;
	life: number;
}

export interface ParticleSlot {
	active: boolean;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	size: number;
	color: string;
	life: number;
	maxLife: number;
	dragRate: number;
}

export interface ShockwaveSlot {
	active: boolean;
	x: number;
	y: number;
	radius: number;
	prevRadius: number;
	maxRadius: number;
	color: string;
	life: number;
	maxLife: number;
	lineWidth: number;
}

export interface BeamSlot {
	active: boolean;
	ox: number;
	oy: number;
	angle: number;
	prevAngle: number;
	sweepSpeed: number;
	telegraph: number;
	activeRemaining: number;
	width: number;
	color: string;
}

export interface ArcSlot {
	active: boolean;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	life: number;
	maxLife: number;
}

export interface AfterimageSlot {
	active: boolean;
	x: number;
	y: number;
	sprite: SpriteKey;
	alpha: number;
	tilt: number;
}

export interface FloatingTextSlot {
	active: boolean;
	x: number;
	y: number;
	prevY: number;
	vy: number;
	text: string;
	color: string;
	life: number;
	maxLife: number;
	scale: number;
}

export interface BannerState {
	kicker: string;
	title: string;
	danger: boolean;
	remaining: number;
}

export function createMulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
