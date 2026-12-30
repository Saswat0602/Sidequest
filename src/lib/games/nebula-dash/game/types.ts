import type { SpriteKey } from '#lib/games/nebula-dash/game/sprite-keys.js';

export type { SpriteKey } from '#lib/games/nebula-dash/game/sprite-keys.js';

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
export type BossFsmState = 'ENTERING' | 'ACTIVE' | 'PHASE_TRANSITION' | 'DEFEATING' | 'DEFEATED';
export type FormationKind = 'line' | 'chevron' | 'pincer' | 'stagger' | 'ring';
export type NebulaMedal = 'none' | 'bronze' | 'silver' | 'gold';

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
	readonly swapBayIndex?: number | null;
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
	deathAoeRatio?: number;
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
	hitboxScale?: number;
	critChance?: number;
	phaseDodge?: number;
	executeBonus?: number;
	deathAoeRatio?: number;
	bonusDrones?: number;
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
	spriteKey?: SpriteKey;
	specialTag?:
		| 'none'
		| 'armor_melt'
		| 'burn_dot'
		| 'sonic_eraser'
		| 'gravity_well'
		| 'tesla_chain'
		| 'hyper_beam';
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
	recoilTimer?: number;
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
	popupCooldown?: number;
	pathKind?: 'default' | 'v_wedge' | 'sine_ribbon' | 'pincer_flank' | 'kamikaze_dive';
	pathOriginX?: number;
	pathAge?: number;
	bossState?: BossFsmState;
	phaseTransitionTimer?: number;
	defeatTimer?: number;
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
	kind: 'scrap' | 'powerup' | 'crystal' | 'weapon' | 'nuke' | 'magnet' | 'spread' | 'missile';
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
