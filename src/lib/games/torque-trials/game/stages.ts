import { TORQUE_PIXELS_PER_METER } from '#lib/games/torque-trials/game/constants.js';
import { generatePickupsForRange } from '#lib/games/torque-trials/game/pickups.js';
import {
	BIOME_PRESETS,
	generateCaveCeiling,
	generateCourseGeometry,
	generateEndlessChunk
} from '#lib/games/torque-trials/game/terrain-gen.js';
import type {
	TerrainPoint,
	TorqueBiomeId,
	TorqueStageDef
} from '#lib/games/torque-trials/game/types.js';

export const TORQUE_CAMPAIGN_STAGE_COUNT = 14;

interface StageBlueprint {
	readonly stageId: string;
	readonly index: number;
	readonly title: string;
	readonly biome: TorqueBiomeId;
	readonly difficulty: TorqueStageDef['difficulty'];
	readonly lengthMeters: number;
	readonly seed: number;
	readonly fuelIntervalMeters: number;
	readonly hasCaveCeiling?: boolean;
}

const CAMPAIGN_BLUEPRINTS: readonly StageBlueprint[] = [
	{
		stageId: 'tt_01_proving_grounds',
		index: 0,
		title: '01 · Proving Grounds',
		biome: 'countryside',
		difficulty: 'normal',
		lengthMeters: 650,
		seed: 1001,
		fuelIntervalMeters: 105
	},
	{
		stageId: 'tt_02_timber_gorge',
		index: 1,
		title: '02 · Collapsing Timber Gorge',
		biome: 'timber_gorge',
		difficulty: 'normal',
		lengthMeters: 720,
		seed: 1002,
		fuelIntervalMeters: 112
	},
	{
		stageId: 'tt_03_cryo_reactor',
		index: 2,
		title: '03 · Cryo Seesaw Run',
		biome: 'arctic_ice',
		difficulty: 'hard',
		lengthMeters: 780,
		seed: 1003,
		fuelIntervalMeters: 115
	},
	{
		stageId: 'tt_04',
		index: 3,
		title: '04 · Mudflat Ridge',
		biome: 'mudflat_ridge',
		difficulty: 'normal',
		lengthMeters: 840,
		seed: 1004,
		fuelIntervalMeters: 116
	},
	{
		stageId: 'tt_05',
		index: 4,
		title: '05 · Red Dune Canyon',
		biome: 'desert_dunes',
		difficulty: 'normal',
		lengthMeters: 900,
		seed: 1005,
		fuelIntervalMeters: 118
	},
	{
		stageId: 'tt_06',
		index: 5,
		title: '06 · Twin Timber Spans',
		biome: 'timber_gorge',
		difficulty: 'normal',
		lengthMeters: 960,
		seed: 1006,
		fuelIntervalMeters: 120
	},
	{
		stageId: 'tt_07',
		index: 6,
		title: '07 · Lunar Crater Ridge',
		biome: 'moon_low_g',
		difficulty: 'hard',
		lengthMeters: 1_020,
		seed: 1007,
		fuelIntervalMeters: 126
	},
	{
		stageId: 'tt_08',
		index: 7,
		title: '08 · Stunt Rush Dunes',
		biome: 'desert_dunes',
		difficulty: 'hard',
		lengthMeters: 1_080,
		seed: 1008,
		fuelIntervalMeters: 126
	},
	{
		stageId: 'tt_09',
		index: 8,
		title: '09 · Glacial Overpass',
		biome: 'arctic_ice',
		difficulty: 'hard',
		lengthMeters: 1_160,
		seed: 1009,
		fuelIntervalMeters: 128
	},
	{
		stageId: 'tt_10',
		index: 9,
		title: '10 · Mud Gauntlet',
		biome: 'mudflat_ridge',
		difficulty: 'expert',
		lengthMeters: 1_240,
		seed: 1010,
		fuelIntervalMeters: 128
	},
	{
		stageId: 'tt_11',
		index: 10,
		title: '11 · Volcano Quarry',
		biome: 'quarry_volcano',
		difficulty: 'expert',
		lengthMeters: 1_320,
		seed: 1011,
		fuelIntervalMeters: 132
	},
	{
		stageId: 'tt_12',
		index: 11,
		title: '12 · Sea of Tranquility',
		biome: 'moon_low_g',
		difficulty: 'expert',
		lengthMeters: 1_400,
		seed: 1012,
		fuelIntervalMeters: 138
	},
	{
		stageId: 'tt_13_cave',
		index: 12,
		title: '13 · Stalactite Cavern',
		biome: 'cave_low_ceiling',
		difficulty: 'expert',
		lengthMeters: 1_480,
		seed: 1013,
		fuelIntervalMeters: 134,
		hasCaveCeiling: true
	},
	{
		stageId: 'tt_14_volcano_cave',
		index: 13,
		title: '14 · Magma Core Tunnel',
		biome: 'quarry_volcano',
		difficulty: 'expert',
		lengthMeters: 1_560,
		seed: 1014,
		fuelIntervalMeters: 136,
		hasCaveCeiling: true
	}
];

function buildCampaignStage(bp: StageBlueprint): TorqueStageDef {
	const preset = BIOME_PRESETS[bp.biome];
	const diffRatio = bp.index / (TORQUE_CAMPAIGN_STAGE_COUNT - 1);
	const geom = generateCourseGeometry({
		seed: bp.seed,
		biome: bp.biome,
		lengthMeters: bp.lengthMeters,
		difficultyRatio: diffRatio,
		includeBridges: bp.index >= 1,
		includeSeesaws: true,
		includeCheckpoints: true
	});
	const { pickups } = generatePickupsForRange(
		bp.seed + 50_000,
		geom.terrain,
		140,
		geom.finishX,
		bp.fuelIntervalMeters
	);
	// Escalate both fuel drain and Gold/Par pace monotonically across Campaign Stages 1 -> 12
	const targetAvgMs = (bp.biome === 'moon_low_g' ? 19 : 21) + diffRatio * 11;
	const parTimeSec = Math.round(bp.lengthMeters / targetAvgMs);
	const fuelDrainFactor = Number((preset.fuelDrainFactor * (1 + diffRatio * 0.48)).toFixed(2));
	return {
		stageId: bp.stageId,
		index: bp.index,
		title: bp.title,
		biome: bp.biome,
		difficulty: bp.difficulty,
		bgmKey: bp.index >= 7 ? 'bgm_gameplay_stunt_rush' : 'bgm_gameplay_drive',
		gravity: preset.gravity,
		fuelDrainFactor,
		parTimeSec,
		goldTimeSec: Math.round(parTimeSec * (0.76 - diffRatio * 0.08) * 10) / 10,
		spawn: [140, 345],
		finishX: geom.finishX,
		terrain: geom.terrain,
		...(bp.hasCaveCeiling ? { ceiling: generateCaveCeiling(geom.terrain, bp.seed) } : {}),
		bridges: geom.bridges,
		seesaws: geom.seesaws,
		props: geom.props,
		pickups
	};
}

export const TORQUE_CAMPAIGN_STAGES: readonly TorqueStageDef[] =
	CAMPAIGN_BLUEPRINTS.map(buildCampaignStage);

export function getTorqueStage(index: number): TorqueStageDef {
	const safe = Math.max(0, Math.min(TORQUE_CAMPAIGN_STAGES.length - 1, Math.floor(index)));
	return TORQUE_CAMPAIGN_STAGES[safe];
}

/**
 * Builds the opening 4 chunks (200 m) of a deterministically seeded streaming Endless course.
 * `TorqueTrialsSimulation` appends chunks ahead and prunes old geometry behind the camera.
 */
export function buildEndlessTorqueStage(seed: number): TorqueStageDef {
	const safeSeed = seed >>> 0 || 20261228;
	const terrain: TerrainPoint[] = [{ x: 0, y: 420, surface: 'road' }];
	const bridges = [];
	const seesaws = [];
	const props = [];
	let endX = 0;
	let endY = 420;
	for (let c = 0; c < 4; c += 1) {
		const chunk = generateEndlessChunk(safeSeed, c, endX, endY);
		terrain.push(...chunk.terrain);
		bridges.push(...chunk.bridges);
		seesaws.push(...chunk.seesaws);
		props.push(...chunk.props);
		endX = chunk.endX;
		endY = chunk.endY;
	}
	const { pickups } = generatePickupsForRange(safeSeed + 70_000, terrain, 140, endX, 105);
	return {
		stageId: `tt_endless_${safeSeed}`,
		index: 0,
		title: 'Endless Adventure',
		biome: 'countryside',
		difficulty: 'hard',
		bgmKey: 'bgm_gameplay_drive',
		gravity: BIOME_PRESETS.countryside.gravity,
		fuelDrainFactor: BIOME_PRESETS.countryside.fuelDrainFactor,
		parTimeSec: 120,
		goldTimeSec: 90,
		spawn: [140, 345],
		finishX: 10_000 * TORQUE_PIXELS_PER_METER,
		terrain,
		bridges,
		seesaws,
		props,
		pickups
	};
}
