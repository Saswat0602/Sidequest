export type SurfaceType = 'road' | 'wood' | 'steel' | 'mud' | 'ice' | 'boost';

export type TorqueBiomeId =
	| 'countryside'
	| 'timber_gorge'
	| 'arctic_ice'
	| 'desert_dunes'
	| 'mudflat_ridge'
	| 'moon_low_g'
	| 'quarry_volcano'
	| 'highway'
	| 'forest'
	| 'canyon'
	| 'cave_low_ceiling'
	| 'mars';

export type VehicleId =
	| 'buggy_mk1'
	| 'crawler_titan'
	| 'apex_rally'
	| 'monster_rig'
	| 'jeep_classic'
	| 'moto_dirt'
	| 'formula_open'
	| 'moonlander'
	| 'tractor_farm'
	| 'snowmobile_arctic'
	| 'tank_armored'
	| 'hovercraft';

export type TorqueUpgradeKey = 'engine' | 'suspension' | 'tyres' | 'fuel';

export type TorqueVehicleUpgrades = Readonly<Record<TorqueUpgradeKey, number>>;

export type TorquePowerupKind = 'turbo' | 'magnet' | 'shield' | 'eco_fuel';

export type TorqueCoinKind = 'coin_5' | 'coin_25' | 'coin_100' | 'coin_500';

export type TorquePickupKind =
	| TorqueCoinKind
	| 'fuel_can'
	| 'battery'
	| 'gem'
	| 'chest_wood'
	| 'chest_gold'
	| TorquePowerupKind;

export type TorquePhase =
	'menu' | 'playing' | 'paused' | 'game_over_transition' | 'crashed' | 'out_of_fuel' | 'finished';

export type TorqueMode = 'campaign' | 'endless';

export type TorqueTouchMode = 'auto' | 'always' | 'off';

export type FourthPillarKind = 'fuel' | '4wd' | 'downforce';

export interface VehicleProfile {
	readonly id: VehicleId;
	readonly name: string;
	readonly unlockStars: number;
	readonly unlockCoins: number;
	readonly chassisSprite: string;
	readonly wheelSprite: string;
	readonly fourthPillar?: FourthPillarKind;
	readonly mass: number;
	readonly momentOfInertia: number;
	readonly wheelRadius: number;
	readonly rearWheelRadius?: number;
	readonly frontWheelRadius?: number;
	readonly wheelBaseHalf: number;
	readonly wheelMountY: number;
	readonly helmetOffset: readonly [number, number];
	readonly suspensionRestLength: number;
	readonly suspensionMaxTravel: number;
	readonly springStiffness: number;
	readonly springDamping: number;
	readonly engineTorque: number;
	readonly maxForwardSpeed: number;
	readonly maxWheelAngularSpeed: number;
	readonly brakeTorque: number;
	readonly gripMultiplier: number;
	readonly fuelCapacity: number;
	readonly fuelDrainPerSec: number;
	readonly driveType: 'RWD' | 'AWD';
	readonly driveSplitFront?: number;
	readonly aeroDragCoeff?: number;
	readonly downforceCoeff?: number;
	readonly airPitchBackTorque: number;
	readonly airPitchForwardTorque: number;
	readonly angularDamping: number;
	readonly desc: string;
}

export interface TerrainPoint {
	readonly x: number;
	readonly y: number;
	readonly surface?: SurfaceType;
}

export interface CollapsingBridgeDef {
	readonly id: string;
	readonly startX: number;
	readonly endX: number;
	readonly y: number;
	readonly plankCount: number;
	readonly breakDelaySec: number;
}

export interface SeesawDef {
	readonly id: string;
	readonly pivotX: number;
	readonly pivotY: number;
	readonly halfLength: number;
	readonly maxAngleDeg: number;
	readonly returnStiffness: number;
}

export interface StagePropDef {
	readonly type:
		'ramp' | 'boost_pad' | 'barrel' | 'crate' | 'checkpoint' | 'mud' | 'ice' | 'oil' | 'lava';
	readonly x: number;
	readonly y: number;
	readonly angleDeg?: number;
	readonly scale?: number;
}

export interface TorquePickupDef {
	readonly kind: TorquePickupKind;
	readonly x: number;
	readonly y: number;
}

export interface RuntimePickup {
	readonly kind: TorquePickupKind;
	x: number;
	y: number;
	readonly baseX: number;
	readonly baseY: number;
	collected: boolean;
	magnetized: boolean;
}

export interface TorqueStageDef {
	readonly stageId: string;
	readonly index: number;
	readonly title: string;
	readonly biome?: TorqueBiomeId;
	readonly difficulty: 'normal' | 'hard' | 'expert';
	readonly bgmKey: 'bgm_gameplay_drive' | 'bgm_gameplay_stunt_rush';
	readonly gravity: number;
	readonly fuelDrainFactor?: number;
	readonly parTimeSec: number;
	readonly goldTimeSec: number;
	readonly spawn: readonly [number, number];
	readonly finishX: number;
	readonly terrain: readonly TerrainPoint[];
	readonly ceiling?: readonly TerrainPoint[];
	readonly bridges: readonly CollapsingBridgeDef[];
	readonly seesaws: readonly SeesawDef[];
	readonly props: readonly StagePropDef[];
	readonly pickups?: readonly TorquePickupDef[];
}

export interface RuntimePlank {
	readonly x1: number;
	readonly x2: number;
	readonly baseY: number;
	y: number;
	vy: number;
	rot: number;
	rotVel: number;
	loadTimer: number;
	readonly breakDelaySec: number;
	creaked: boolean;
	broken: boolean;
}

export interface RuntimeSeesaw {
	readonly id: string;
	readonly pivotX: number;
	readonly pivotY: number;
	readonly halfLength: number;
	readonly maxAngleRad: number;
	readonly returnStiffness: number;
	angle: number;
	angVel: number;
	hitStopCooldown: number;
}

export interface RuntimeProp {
	readonly type: StagePropDef['type'];
	readonly x: number;
	readonly y: number;
	readonly angleRad: number;
	readonly scale: number;
	active: boolean;
	triggered: boolean;
}

export interface WheelRuntime {
	compression: number;
	worldX: number;
	worldY: number;
	prevWorldX: number;
	prevWorldY: number;
	rot: number;
	prevRot: number;
	grounded: boolean;
	surface: SurfaceType;
	slipping: boolean;
}

export interface ChassisState {
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	angle: number;
	prevAngle: number;
	angVel: number;
	wheelSpeed: number;
	rear: WheelRuntime;
	front: WheelRuntime;
	airtime: number;
	airAngleAccum: number;
	pendingFlips: number;
	upsideDownTimer: number;
	boostTimer: number;
}

export interface TorqueStuntBreakdown {
	readonly pickupCoins: number;
	readonly airCoins: number;
	readonly flipCoins: number;
	readonly wheelieCoins: number;
	readonly milestoneCoins: number;
	readonly stageBonusCoins: number;
	readonly totalCoins: number;
	readonly gems?: number;
}

export interface TorqueParticleSlot {
	active: boolean;
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	life: number;
	maxLife: number;
	kind: 'dust' | 'spark' | 'flame' | 'ring' | 'mud' | 'snow';
}

export interface TorquePopupSlot {
	active: boolean;
	x: number;
	y: number;
	vy: number;
	text: string;
	color: string;
	life: number;
	maxLife: number;
}

export interface TorqueInputState {
	gas: boolean;
	brake: boolean;
}

export interface TorqueActivePowerups {
	readonly turbo: number;
	readonly magnet: number;
	readonly shield: number;
	readonly eco_fuel: number;
}

export interface TorqueFrameEvents {
	bottomOut: boolean;
	compress: boolean;
	scrape: boolean;
	bridgeCreak: boolean;
	bridgeSnap: boolean;
	seesawClank: boolean;
	crateSmash: boolean;
	barrelExplode: boolean;
	boostPad: boolean;
	checkpoint: boolean;
	flipComplete: boolean;
	airtimeWhoosh: boolean;
	coinCollected: boolean;
	coinValue: number;
	gemsGained?: number;
	chestOpened?: 'wood' | 'gold' | null;
	fuelRefilled: boolean;
	lowFuel: boolean;
	powerupCollected: TorquePowerupKind | null;
	shieldSaved: boolean;
	rollcageShattered?: boolean;
	milestone: boolean;
	bestDistanceCrossed: boolean;
	outOfFuel: boolean;
	crashed: boolean;
	finished: boolean;
	shakeMag: number;
	shakeDuration: number;
}

export interface TorqueHudSnapshot {
	readonly phase: TorquePhase;
	readonly mode: TorqueMode;
	readonly stageIndex: number;
	readonly stageTitle: string;
	readonly biome: TorqueBiomeId;
	readonly difficulty: TorqueStageDef['difficulty'];
	readonly bgmKey: TorqueStageDef['bgmKey'];
	readonly progressPct: number;
	readonly meters: number;
	readonly finishMeters: number;
	readonly bestDistanceTarget: number;
	readonly nextFuelDistMeters: number | null;
	readonly elapsedSec: number;
	readonly parTimeSec: number;
	readonly goldTimeSec: number;
	readonly speedKmh: number;
	readonly rpmRatio: number;
	readonly skidding: boolean;
	readonly fuelPct: number;
	readonly lowFuel: boolean;
	readonly outOfFuelCountdownSec: number | null;
	readonly rollcageActive: boolean;
	readonly wingsDeployed: boolean;
	readonly coins: number;
	readonly gems: number;
	readonly coinBreakdown: TorqueStuntBreakdown;
	readonly activePowerups: TorqueActivePowerups;
	readonly flipsLanded: number;
	readonly airtimeBestSec: number;
	readonly starsEarned: number;
	readonly usedCheckpoint: boolean;
	readonly neckDanger: boolean;
	readonly selectedVehicleId: VehicleId;
}

export interface TerrainHit {
	hit: boolean;
	y: number;
	nx: number;
	ny: number;
	surface: SurfaceType;
	bridgePlankIdx: number;
	seesawIdx: number;
	seesawArm: number;
}
