export type CarClass = 'C' | 'B' | 'A' | 'S' | 'S+' | 'F1';
export type LegacyCarClass = CarClass | 'X';
export type SpoilerType = 'none' | 'ducktail' | 'gt' | 'f1';
export type EngineProfile = 'v6' | 'v12' | 'ev';
export type LiveryId = 'default' | 'tokyo' | 'bloodmoon' | 'acid' | 'gold' | 'stealth';
export type RankGrade = 'S' | 'A' | 'B' | 'C';
export type GameRunMode = 'campaign' | 'endless';
export type CameraMode = 0 | 1 | 2;
export type ScreenMode = 'showroom' | 'racing' | 'paused' | 'perk-draft' | 'gameover' | 'victory';
export type WeatherKind = 'clear' | 'rain' | 'embers' | 'haze' | 'dusk' | 'stars';
export type TrafficKind = 'coupe' | 'suv' | 'hauler';
export type CopKind = 'cruiser' | 'swat' | 'blackops';
export type PickupKind = 'nitro' | 'repair' | 'cash' | 'emp' | 'shield' | 'frenzy';
export type HazardKind = 'boost_pad' | 'spike_strip' | 'emp_mine' | 'lane_closure';

export interface CarMesh3DSpec {
	readonly bodyHex: number;
	readonly accentHex: number;
	readonly trimHex: number;
	readonly width: number;
	readonly length: number;
	readonly spoiler: SpoilerType;
}

export interface ModelAssetRef {
	readonly id: string;
	readonly file: string;
	readonly targetLengthM: number;
	readonly flipY180?: boolean;
	readonly thumb?: string;
}

export interface CarModelRef extends ModelAssetRef {
	readonly fileSizeKB: number;
	readonly isF1: boolean;
}

export interface PoliceModelRef extends ModelAssetRef {
	readonly name?: string;
	readonly fileSizeKB?: number;
	readonly isF1?: boolean;
}

export interface AvailableCarsManifest {
	readonly schemaVersion: 1;
	readonly readyCount: number;
	readonly missingCount: number;
	readonly cars: readonly CarModelRef[];
	readonly police: readonly PoliceModelRef[];
}

export interface CarPowerTraits {
	readonly launchAccelMult?: number;
	readonly nitroDrainMult?: number;
	readonly nitroTopSpeedBonus?: number;
	readonly nearMissNitroGain?: number;
	readonly passiveNitroRegenPerSec?: number;
	readonly driftNitroFillMult?: number;
	readonly driftSpeedLossMult?: number;
	readonly ramPowerMult?: number;
	readonly damageMult?: number;
	readonly wallScrapeDamageMult?: number;
	readonly heatRateMult?: number;
	readonly comboWindowSec?: number;
	readonly maxCombo?: number;
	readonly curveImmunity?: boolean;
	readonly hullRegenRatioPerSec?: number;
	readonly hitboxScale?: number;
	readonly plowSuvSafe?: boolean;
	readonly phaseCloakOnBoost?: boolean;
	readonly nitroIgnitionEmp?: boolean;
	readonly chopperMineJammer?: boolean;
	readonly drsAero?: boolean;
	readonly bountyMult?: number;
	readonly empCooldownMult?: number;
	readonly lateralGripMult?: number;
	readonly crashMass?: number;
}

export interface CarDefinition {
	readonly id: string;
	readonly brand: string;
	readonly name: string;
	readonly shortName: string;
	readonly carClass: CarClass;
	readonly rank: number;
	readonly unlockCost: number;
	readonly unlockStage: number;
	readonly bossUnlockOnly: boolean;
	readonly unlockReq: string;
	readonly topSpeed: number;
	readonly boostSpeed: number;
	readonly accel: number;
	readonly handling: number;
	readonly driftGrip: number;
	readonly hull: number;
	readonly ramPower: number;
	readonly engineProfile: EngineProfile;
	readonly powerName: string;
	readonly perk: string;
	readonly gadget: string;
	readonly modelFile: string;
	readonly targetLengthM: number;
	readonly isF1: boolean;
	readonly flipY180?: boolean;
	readonly powerTraits: CarPowerTraits;
	readonly mesh3D: CarMesh3DSpec;
}

export interface LiveryDefinition {
	readonly id: LiveryId;
	readonly label: string;
	readonly cost: number;
	readonly bodyOverride: number | null;
	readonly accentOverride: number | null;
	readonly trimOverride: number | null;
}

export type UpgradeCategory =
	'Engine' | 'Nitrous' | 'Chassis' | 'Handling' | 'Combat' | 'Gadget' | 'Utility' | 'Mythic';

export interface UpgradeDefinition {
	readonly id: string;
	readonly name: string;
	readonly category: UpgradeCategory;
	readonly rarity: 'Rare' | 'Epic' | 'Legendary' | 'Mythic';
	readonly maxTier: number;
	readonly costs: readonly number[];
	readonly statTag: string;
	readonly description: string;
	readonly accentHex: string;
}

export interface RunPerkDefinition {
	readonly id: string;
	readonly name: string;
	readonly tag: string;
	readonly statTag: string;
	readonly description: string;
	readonly accentHex: string;
}

export interface BossRivalSpec {
	readonly id: string;
	readonly name: string;
	readonly maxHp: number;
	readonly speedKmh: number;
	readonly bountyCash: number;
	readonly twoPhase: boolean;
	readonly bodyHex: number;
	readonly accentHex: number;
	readonly spoiler: SpoilerType;
	readonly unitCount: number;
}

export type DistrictBgmCue =
	| 'bgm_city_01_neon_harbor'
	| 'bgm_city_02_shinjuku_rain'
	| 'bgm_city_03_iron_foundry'
	| 'bgm_city_04_cyber_metro'
	| 'bgm_city_05_solar_autobahn'
	| 'bgm_city_06_orbital_citadel';

export interface DistrictLevelDef {
	readonly id: string;
	readonly stage: number;
	readonly name: string;
	readonly shortName: string;
	readonly targetKm: number;
	readonly weatherLabel: string;
	readonly weather: WeatherKind;
	readonly maxCurve: number;
	readonly roadRoughness: number;
	readonly skyHex: number;
	readonly fogHex: number;
	readonly fogDensity: number;
	readonly neonAHex: number;
	readonly neonBHex: number;
	readonly roadHex: number;
	readonly buildingHex: number;
	readonly rewardCash: number;
	readonly hazardsSummary: string;
	readonly bgmCue: DistrictBgmCue;
	readonly boss: BossRivalSpec | null;
}

export interface HeatTierConfig {
	readonly stars: 1 | 2 | 3 | 4 | 5;
	readonly scoreMult: number;
	readonly maxCops: number;
	readonly roadblocks: boolean;
	readonly spikes: boolean;
	readonly chopper: boolean;
	readonly copSpeedBonus: number;
	readonly spawnIntervalSec: number;
	readonly unitLabel: string;
}

export interface PlayerInput {
	steerLeft: boolean;
	steerRight: boolean;
	brake: boolean;
	nitro: boolean;
	gadget: boolean;
}

export interface TrafficEntity {
	active: boolean;
	wrecked: boolean;
	nearMissed: boolean;
	whooshed: boolean;
	kind: TrafficKind;
	lane: number;
	targetLane: number;
	laneChangeTimer: number;
	laneSignalDir: number;
	roadX: number;
	z: number;
	speedKmh: number;
	width: number;
	len: number;
	colorIndex: number;
	vx: number;
	vy: number;
	vz: number;
	rx: number;
	ry: number;
	y: number;
}

export interface CopEntity {
	active: boolean;
	wrecked: boolean;
	kind: CopKind;
	roadX: number;
	z: number;
	hp: number;
	maxHp: number;
	ramCd: number;
	stunTimer: number;
	spikeDropTimer: number;
	vx: number;
	vy: number;
	vz: number;
	ry: number;
	rz: number;
	y: number;
}

export interface RoadblockEntity {
	active: boolean;
	z: number;
	gapLane: number;
	warned: boolean;
	disabled: boolean;
	hit: boolean;
}

export interface PickupEntity {
	active: boolean;
	kind: PickupKind;
	roadX: number;
	z: number;
	spinPhase: number;
}

export interface HazardEntity {
	active: boolean;
	kind: HazardKind;
	lane: number;
	roadX: number;
	z: number;
	fuseTimer: number;
	triggered: boolean;
}

export interface SparkEvent {
	x: number;
	y: number;
	z: number;
	count: number;
	colorHex: number;
}

export interface BossRuntimeState {
	active: boolean;
	entered: boolean;
	defeated: boolean;
	phase: 1 | 2;
	phaseTransitionTimer: number;
	hp: number;
	maxHp: number;
	roadX: number;
	targetX: number;
	z: number;
	swayTimer: number;
	empCooldown: number;
	ramCd: number;
	name: string;
	bodyHex: number;
	accentHex: number;
	spoiler: SpoilerType;
}

export interface ChopperState {
	active: boolean;
	roadX: number;
	z: number;
	dropTimer: number;
	spotlightX: number;
}

export interface FrameCallout {
	readonly text: string;
	readonly tone: 'cyan' | 'amber' | 'crimson' | 'emerald' | 'gold';
}

export interface FrameEvents {
	nearMissStep: number;
	trafficWhoosh: 0 | 1 | 2;
	takedown: boolean;
	heavyCrash: boolean;
	scrape: boolean;
	spikeHit: boolean;
	empBlast: boolean;
	phaseCloak: boolean;
	nitroIgnite: boolean;
	nitroEmpty: boolean;
	gearShiftUp: boolean;
	gearShiftBackfire: boolean;
	heatUp: boolean;
	bossWarning: boolean;
	checkpoint: boolean;
	turboPad: boolean;
	pickupCash: boolean;
	pickupNitro: boolean;
	pickupRepair: boolean;
	pickupShield: boolean;
	pickupFrenzy: boolean;
	stageCleared: boolean;
	gameOver: boolean;
	calloutCount: number;
	sparkCount: number;
}

export interface MidnightApexStats {
	topSpeed: number;
	boostSpeed: number;
	handling: number;
	driftGrip: number;
	maxHull: number;
	maxNitro: number;
	nitroDrainPerSec: number;
	launchAccelMult: number;
	passiveNitroRegenPerSec: number;
	driftNitroFillMult: number;
	driftSpeedLossMult: number;
	ramPower: number;
	damageMult: number;
	wallScrapeDamageMult: number;
	heatRateMult: number;
	nearMissNitroGain: number;
	comboWindowSec: number;
	maxCombo: number;
	curveImmunity: boolean;
	hullRegenPerSec: number;
	magnetLanes: number;
	empCooldownSec: number;
	maxGear: 6 | 7;
	hitboxScale: number;
	plowSuvSafe: boolean;
	phaseCloakOnBoost: boolean;
	nitroIgnitionEmp: boolean;
	chopperMineJammer: boolean;
	drsAero: boolean;
	bountyMult: number;
	isF1: boolean;
	carHalfWidth: number;
	crashMass: number;
	lateralGripMult: number;
}

export interface MidnightApexSim {
	mode: GameRunMode;
	stageIndex: number;
	carId: string;
	stats: MidnightApexStats;
	screen: ScreenMode;
	elapsedSec: number;
	distanceKm: number;
	targetKm: number;
	nextCheckpointKm: number;
	roadX: number;
	vx: number;
	tilt: number;
	pitch: number;
	yawKick: number;
	wallScrapeCd: number;
	playerCrashCd: number;
	speedKmh: number;
	topSpeedKmh: number;
	gear: number;
	nitro: number;
	nitroActive: boolean;
	prevNitroActive: boolean;
	hull: number;
	maxHull: number;
	shieldCharges: number;
	invulnTimer: number;
	phaseCloakTimer: number;
	frenzyTimer: number;
	spikeWobbleTimer: number;
	empCooldown: number;
	empPulseVisual: number;
	curve: number;
	targetCurve: number;
	curveTimer: number;
	score: number;
	runCash: number;
	nearMissCount: number;
	hitsTaken: number;
	combo: number;
	maxComboReached: number;
	comboTimer: number;
	takedowns: number;
	heat: 1 | 2 | 3 | 4 | 5;
	heatProgress: number;
	shake: number;
	hitStop: number;
	sirenClock: number;
	spawnTrafficTimer: number;
	spawnCopTimer: number;
	spawnPickupTimer: number;
	spawnHazardTimer: number;
	spawnRoadblockTimer: number;
	unlockedBossCar: boolean;
	activePerkIds: string[];
	perkChoices: string[];
	lastRank: RankGrade;
	rankScoreBonus: number;
	traffic: TrafficEntity[];
	cops: CopEntity[];
	roadblocks: RoadblockEntity[];
	pickups: PickupEntity[];
	hazards: HazardEntity[];
	boss: BossRuntimeState;
	chopper: ChopperState;
	events: FrameEvents;
	callouts: FrameCallout[];
	sparks: SparkEvent[];
	rngState: number;
}

export interface MidnightApexSettings {
	readonly screenShake: boolean;
	readonly defaultCamera: CameraMode;
}

export interface MidnightApexSaveV2 {
	readonly schemaVersion: 2;
	readonly cash: number;
	readonly selectedCarId: string;
	readonly selectedLivery: LiveryId;
	readonly unlockedCarIds: readonly string[];
	readonly unlockedLiveries: readonly LiveryId[];
	readonly upgradeTiers: Readonly<Record<string, number>>;
	readonly highestStageCleared: number;
	readonly stageBestRanks: Readonly<Record<string, RankGrade>>;
	readonly campaignBestScore: number;
	readonly endlessBestScore: number;
	readonly endlessBestKm: number;
	readonly totalTakedowns: number;
	readonly settings: MidnightApexSettings;
}

/** Alias retained for existing imports while saves migrate seamlessly from v1 -> v2. */
export type MidnightApexSaveV1 = MidnightApexSaveV2;
