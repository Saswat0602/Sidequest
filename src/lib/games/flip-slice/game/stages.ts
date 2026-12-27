import { TARGET_SCORING } from '#lib/games/flip-slice/game/blades.js';
import {
	createMulberry32,
	type FinishTowerSegment,
	type FlipSliceBiomeId,
	type FlipSliceStageDef,
	type HazardOrPlatformDef,
	type MultiplierGateDef,
	type TargetEntityDef,
	type TargetKind,
	type TargetMotionDef
} from '#lib/games/flip-slice/game/types.js';

export const FLIP_SLICE_CAMPAIGN_STAGE_COUNT = 12;

export const STANDARD_TOWER_SEGMENTS: readonly FinishTowerSegment[] = [
	{ label: '×10', mult: 10, yMin: 0, yMax: 135 },
	{ label: '×5', mult: 5, yMin: 135, yMax: 270 },
	{ label: '×3', mult: 3, yMin: 270, yMax: 410 },
	{ label: '×2', mult: 2, yMin: 410, yMax: 600 }
];

type ChunkKind =
	'target_stairs' | 'anvil_canopy' | 'bounce_shaft' | 'risky_gate_split' | 'fever_gauntlet';

interface StageRecipe {
	readonly title: string;
	readonly biome: FlipSliceBiomeId;
	readonly chunks: readonly ChunkKind[];
}

const STAGE_RECIPES: readonly StageRecipe[] = [
	{ title: '01 · Forged Ignition', biome: 'steel', chunks: ['target_stairs', 'bounce_shaft'] },
	{
		title: '02 · Alloy Stairway',
		biome: 'steel',
		chunks: ['target_stairs', 'risky_gate_split', 'target_stairs']
	},
	{
		title: '03 · Anvil Canopy',
		biome: 'steel',
		chunks: ['target_stairs', 'anvil_canopy', 'bounce_shaft']
	},
	{
		title: '04 · Steel Citadel Gate',
		biome: 'steel',
		chunks: ['bounce_shaft', 'risky_gate_split', 'fever_gauntlet']
	},
	{
		title: '05 · Foundry Warmup',
		biome: 'foundry',
		chunks: ['target_stairs', 'anvil_canopy', 'risky_gate_split']
	},
	{
		title: '06 · Furnace Bounce',
		biome: 'foundry',
		chunks: ['bounce_shaft', 'fever_gauntlet', 'anvil_canopy']
	},
	{
		title: '07 · Molten Split',
		biome: 'foundry',
		chunks: ['risky_gate_split', 'bounce_shaft', 'fever_gauntlet']
	},
	{
		title: '08 · Armor Crucible',
		biome: 'foundry',
		chunks: ['anvil_canopy', 'fever_gauntlet', 'risky_gate_split', 'bounce_shaft']
	},
	{
		title: '09 · Dojo Dawn',
		biome: 'dojo',
		chunks: ['target_stairs', 'fever_gauntlet', 'anvil_canopy', 'risky_gate_split']
	},
	{
		title: '10 · Twin Laser Ridge',
		biome: 'dojo',
		chunks: ['risky_gate_split', 'anvil_canopy', 'bounce_shaft', 'fever_gauntlet']
	},
	{
		title: '11 · Skyward Pillars',
		biome: 'dojo',
		chunks: ['bounce_shaft', 'fever_gauntlet', 'risky_gate_split', 'anvil_canopy']
	},
	{
		title: '12 · Apex Master Trial',
		biome: 'dojo',
		chunks: ['fever_gauntlet', 'anvil_canopy', 'risky_gate_split', 'bounce_shaft', 'fever_gauntlet']
	}
];

function mkTarget(
	kind: TargetKind,
	x: number,
	y: number,
	motion?: TargetMotionDef
): TargetEntityDef {
	const spec = TARGET_SCORING[kind];
	return {
		kind,
		x,
		y,
		baseScore: spec.baseScore,
		coinValue: spec.coinValue,
		requiresArmorPierce: spec.requiresArmorPierce,
		motion
	};
}

function appendChunk(
	kind: ChunkKind,
	startX: number,
	intensity: number,
	targets: TargetEntityDef[],
	plats: HazardOrPlatformDef[],
	gates: MultiplierGateDef[]
): number {
	const moveAmp = intensity >= 1 ? Math.min(58, 22 + intensity * 12) : 0;
	if (kind === 'target_stairs') {
		for (let i = 0; i < 4; i += 1) {
			const tx = startX + 75 + i * 105;
			const ty = 370 - i * 48;
			const tk: TargetKind = i === 3 ? 'crystal_prism' : i === 2 ? 'alloy_cylinder' : 'neon_cube';
			targets.push(mkTarget(tk, tx, ty));
		}
		targets.push(mkTarget('coin_stack', startX + 495, 215));
		plats.push({ kind: 'landing_pad', x: startX + 540, y: 465, width: 160, height: 28 });
		return startX + 620;
	}

	if (kind === 'anvil_canopy') {
		plats.push({ kind: 'steel_anvil', x: startX + 185, y: 155, width: 92, height: 50 });
		plats.push({ kind: 'spike_beam', x: startX + 355, y: 505, width: 130, height: 26 });
		targets.push(mkTarget('neon_cube', startX + 100, 340));
		targets.push(mkTarget('armored_core', startX + 265, 315));
		targets.push(mkTarget('combo_orb', startX + 425, 275));
		plats.push({ kind: 'landing_pad', x: startX + 545, y: 455, width: 150, height: 28 });
		return startX + 640;
	}

	if (kind === 'bounce_shaft') {
		plats.push({
			kind: 'bounce_pad',
			x: startX + 135,
			y: 495,
			width: 112,
			height: 24,
			bounceImpulseY: 850
		});
		targets.push(mkTarget('neon_cube', startX + 185, 320));
		targets.push(mkTarget('crystal_prism', startX + 280, 170));
		targets.push(
			mkTarget(
				'alloy_cylinder',
				startX + 400,
				250,
				moveAmp > 0 ? { axis: 'y', amplitude: moveAmp, speedHz: 0.65, phase: 0.8 } : undefined
			)
		);
		plats.push({ kind: 'landing_pad', x: startX + 515, y: 460, width: 155, height: 28 });
		return startX + 610;
	}

	if (kind === 'risky_gate_split') {
		// Upper high-risk ×5/×10 lane vs safe lower ×2 lane (generous vertical clearance)
		const highMult: 5 | 10 = intensity >= 2 ? 10 : 5;
		plats.push({ kind: 'laser_barrier', x: startX + 225, y: 270, width: 22, height: 92 });
		gates.push({
			x: startX + 335,
			y: 135,
			height: 155,
			multiplier: highMult,
			sprite: highMult === 10 ? 'gate_multiplier_x10' : 'gate_multiplier_x5'
		});
		gates.push({
			x: startX + 335,
			y: 410,
			height: 165,
			multiplier: 2,
			sprite: 'gate_multiplier_x2'
		});
		targets.push(mkTarget('coin_stack', startX + 455, 165));
		targets.push(mkTarget('neon_cube', startX + 455, 395));
		plats.push({ kind: 'landing_pad', x: startX + 560, y: 470, width: 165, height: 28 });
		return startX + 660;
	}

	// fever_gauntlet
	const seq: readonly TargetKind[] = [
		'combo_orb',
		'neon_cube',
		'alloy_cylinder',
		'armored_core',
		'crystal_prism'
	];
	for (let i = 0; i < seq.length; i += 1) {
		const ty = 260 + Math.sin(i * 1.15) * 90;
		targets.push(
			mkTarget(
				seq[i],
				startX + 75 + i * 95,
				ty,
				moveAmp > 0 && i % 2 === 1
					? { axis: 'y', amplitude: moveAmp * 0.85, speedHz: 0.72, phase: i }
					: undefined
			)
		);
	}
	plats.push({ kind: 'spike_beam', x: startX + 265, y: 510, width: 118, height: 26 });
	plats.push({ kind: 'landing_pad', x: startX + 590, y: 465, width: 150, height: 28 });
	return startX + 680;
}

function buildStageFromRecipe(
	stageId: string,
	index: number,
	title: string,
	biome: FlipSliceBiomeId,
	chunks: readonly ChunkKind[],
	intensity: number
): FlipSliceStageDef {
	const spawnY = 408;
	const targets: TargetEntityDef[] = [];
	const plats: HazardOrPlatformDef[] = [
		{ kind: 'landing_pad', x: 120, y: 465, width: 190, height: 28 }
	];
	const gates: MultiplierGateDef[] = [];
	let cursorX = 240;
	for (let i = 0; i < chunks.length; i += 1) {
		cursorX = appendChunk(chunks[i], cursorX, intensity, targets, plats, gates);
	}
	const finishTowerX = cursorX + 180;
	return {
		stageId,
		index,
		title,
		biome,
		lengthPx: finishTowerX + 220,
		spawn: [120, spawnY],
		targets,
		platformsAndHazards: plats,
		gates,
		finishTowerX,
		finishTowerSegments: STANDARD_TOWER_SEGMENTS
	};
}

export const FLIP_SLICE_CAMPAIGN_STAGES: readonly FlipSliceStageDef[] = STAGE_RECIPES.map(
	(recipe, index) =>
		buildStageFromRecipe(
			`fs_${String(index + 1).padStart(2, '0')}`,
			index,
			recipe.title,
			recipe.biome,
			recipe.chunks,
			index / 4
		)
);

export function getCampaignStage(index: number): FlipSliceStageDef {
	const safe = Math.max(0, Math.min(FLIP_SLICE_CAMPAIGN_STAGES.length - 1, Math.floor(index)));
	return FLIP_SLICE_CAMPAIGN_STAGES[safe];
}

const ENDLESS_CHUNKS: readonly ChunkKind[] = [
	'target_stairs',
	'anvil_canopy',
	'bounce_shaft',
	'risky_gate_split',
	'fever_gauntlet'
];

export function buildEndlessStage(seed: number, stageRunIndex = 0): FlipSliceStageDef {
	const rng = createMulberry32(seed + stageRunIndex * 997);
	const count = Math.min(8, 4 + Math.floor(stageRunIndex / 2));
	const chunks: ChunkKind[] = [];
	for (let i = 0; i < count; i += 1) {
		chunks.push(ENDLESS_CHUNKS[Math.floor(rng() * ENDLESS_CHUNKS.length)]);
	}
	const biomes: readonly FlipSliceBiomeId[] = ['steel', 'foundry', 'dojo'];
	return buildStageFromRecipe(
		`fs_endless_${stageRunIndex + 1}`,
		stageRunIndex,
		`Endless Run ${stageRunIndex + 1}`,
		biomes[stageRunIndex % biomes.length],
		chunks,
		1.2 + stageRunIndex * 0.45
	);
}
