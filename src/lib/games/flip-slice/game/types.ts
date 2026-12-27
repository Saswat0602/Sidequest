export type BladeId =
	| 'tactical_tanto'
	| 'twin_sai_kunai'
	| 'cyber_katana'
	| 'crimson_cleaver'
	| 'plasma_scimitar'
	| 'solar_greatsword';

export type FlipSlicePhase =
	'menu' | 'playing' | 'paused' | 'finish_slowmo' | 'stage_clear' | 'shattered';

export type FlipSliceMode = 'campaign' | 'endless';

export type FlipSliceRank = 'S' | 'A' | 'B' | 'C';

export type FlipSliceMedal = 'none' | 'bronze' | 'silver' | 'gold';

export type FlipSliceBiomeId = 'steel' | 'foundry' | 'dojo';

export type TargetKind =
	| 'neon_cube'
	| 'alloy_cylinder'
	| 'crystal_prism'
	| 'combo_orb'
	| 'armored_core'
	| 'coin_stack';

export type SurfaceKind =
	'landing_pad' | 'bounce_pad' | 'spike_beam' | 'steel_anvil' | 'laser_barrier';

export interface BladeProfile {
	readonly id: BladeId;
	readonly name: string;
	readonly costCoins: number;
	readonly sprite: string;
	readonly bladeLength: number;
	readonly launchVx: number;
	readonly launchVy: number;
	readonly flipTorqueRadPerSec: number;
	readonly gravityScale: number;
	readonly canCleaveArmorAnySpeed: boolean;
	readonly sliceHitboxBonusPx: number;
	readonly feverDurationBonusSec: number;
	readonly accent: string;
	readonly passiveLabel: string;
}

export interface TargetMotionDef {
	readonly axis: 'x' | 'y';
	readonly amplitude: number;
	readonly speedHz: number;
	readonly phase: number;
}

export interface TargetEntityDef {
	readonly kind: TargetKind;
	readonly x: number;
	readonly y: number;
	readonly baseScore: number;
	readonly coinValue: number;
	readonly requiresArmorPierce?: boolean;
	readonly motion?: TargetMotionDef;
}

export interface HazardOrPlatformDef {
	readonly kind: SurfaceKind;
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
	readonly angleDeg?: number;
	readonly bounceImpulseY?: number;
}

export interface MultiplierGateDef {
	readonly x: number;
	readonly y: number;
	readonly height: number;
	readonly multiplier: 2 | 5 | 10;
	readonly sprite: string;
}

export interface FinishTowerSegment {
	readonly label: string;
	readonly mult: number;
	readonly yMin: number;
	readonly yMax: number;
}

export interface FlipSliceStageDef {
	readonly stageId: string;
	readonly index: number;
	readonly title: string;
	readonly biome: FlipSliceBiomeId;
	readonly lengthPx: number;
	readonly spawn: readonly [number, number];
	readonly targets: readonly TargetEntityDef[];
	readonly platformsAndHazards: readonly HazardOrPlatformDef[];
	readonly gates: readonly MultiplierGateDef[];
	readonly finishTowerX: number;
	readonly finishTowerSegments: readonly FinishTowerSegment[];
}

export interface RuntimeTarget {
	readonly kind: TargetKind;
	readonly originX: number;
	readonly originY: number;
	x: number;
	y: number;
	readonly radius: number;
	readonly baseScore: number;
	readonly coinValue: number;
	readonly requiresArmorPierce: boolean;
	readonly motion: TargetMotionDef | null;
	sliced: boolean;
	clangCooldown: number;
}

export interface RuntimeGate {
	readonly x: number;
	readonly y: number;
	readonly height: number;
	readonly multiplier: 2 | 5 | 10;
	readonly sprite: string;
	triggered: boolean;
}

export interface BladeState {
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	angle: number;
	prevAngle: number;
	angularVel: number;
	stuck: boolean;
	stuckToTower: boolean;
	stuckSurfaceY: number;
	tapCooldown: number;
	tapBufferTimer: number;
	flipAlt: boolean;
}

export interface SplitHalfSlot {
	active: boolean;
	x: number;
	y: number;
	vx: number;
	vy: number;
	rot: number;
	rotVel: number;
	alpha: number;
	size: number;
	kind: TargetKind;
	side: 'left' | 'right';
}

export interface ParticleSlot {
	active: boolean;
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	color: string;
	life: number;
	maxLife: number;
	kind: 'spark' | 'flash' | 'coin';
	angle: number;
}

export interface PopupSlot {
	active: boolean;
	x: number;
	y: number;
	vy: number;
	text: string;
	color: string;
	life: number;
	maxLife: number;
}

export interface TrailPoint {
	active: boolean;
	tipX: number;
	tipY: number;
	baseX: number;
	baseY: number;
	age: number;
	fever: boolean;
}

export interface FlipSliceFrameEvents {
	flipped: boolean;
	flipAlt: boolean;
	slicedClean: boolean;
	sliceComboStep: number;
	slicedCrystal: boolean;
	slicedArmor: boolean;
	coinCollected: boolean;
	armorClang: boolean;
	anvilClang: boolean;
	padStick: boolean;
	handleBounce: boolean;
	bouncePad: boolean;
	gateLow: boolean;
	gateHigh: boolean;
	feverStarted: boolean;
	finishStick: boolean;
	shattered: boolean;
	shakeMag: number;
	shakeDuration: number;
}

export interface FlipSliceHudSnapshot {
	readonly phase: FlipSlicePhase;
	readonly mode: FlipSliceMode;
	readonly stageIndex: number;
	readonly stageTitle: string;
	readonly biome: FlipSliceBiomeId;
	readonly score: number;
	readonly rawBankScore: number;
	readonly gateMultiplier: number;
	readonly finishMultiplier: number;
	readonly combo: number;
	readonly maxCombo: number;
	readonly slicesCount: number;
	readonly totalTargets: number;
	readonly coinsRun: number;
	readonly feverCharge: number;
	readonly feverActive: boolean;
	readonly feverRemaining: number;
	readonly progressPct: number;
	readonly rank: FlipSliceRank;
	readonly armorHintVisible: boolean;
	readonly equippedBlade: BladeId;
	readonly durationMs: number;
	readonly failReason: 'hazard' | 'pit' | null;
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
