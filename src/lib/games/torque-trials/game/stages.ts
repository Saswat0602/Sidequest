import type {
	CollapsingBridgeDef,
	SeesawDef,
	StagePropDef,
	TerrainPoint,
	TorqueStageDef
} from '#lib/games/torque-trials/game/types.js';

export const TORQUE_CAMPAIGN_STAGE_COUNT = 12;

function pts(raw: readonly (readonly [number, number])[]): TerrainPoint[] {
	return raw.map(([x, y]) => ({ x, y }));
}

function makeEndlessSeed(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const KIT_STAGE_1: TorqueStageDef = {
	stageId: 'tt_01_proving_grounds',
	index: 0,
	title: '01 · Proving Grounds',
	difficulty: 'normal',
	bgmKey: 'bgm_gameplay_drive',
	gravity: 980,
	parTimeSec: 18,
	goldTimeSec: 12.5,
	spawn: [140, 355],
	finishX: 2900,
	terrain: pts([
		[0, 420],
		[500, 420],
		[780, 360],
		[1020, 410],
		[1350, 410],
		[1700, 320],
		[1950, 320],
		[2300, 400],
		[3100, 400]
	]),
	bridges: [],
	seesaws: [],
	props: [
		{ type: 'crate', x: 1150, y: 386 },
		{ type: 'ramp', x: 1820, y: 320 }
	]
};

const KIT_STAGE_2: TorqueStageDef = {
	stageId: 'tt_02_timber_gorge',
	index: 1,
	title: '02 · Collapsing Timber Gorge',
	difficulty: 'normal',
	bgmKey: 'bgm_gameplay_drive',
	gravity: 980,
	parTimeSec: 22,
	goldTimeSec: 15.0,
	spawn: [140, 335],
	finishX: 3400,
	terrain: pts([
		[0, 400],
		[680, 400],
		[680, 760],
		[1240, 760],
		[1240, 400],
		[1820, 340],
		[2150, 420],
		[2600, 420],
		[3600, 420]
	]),
	bridges: [{ id: 'br_1', startX: 680, endX: 1240, y: 400, plankCount: 7, breakDelaySec: 0.68 }],
	seesaws: [
		{
			id: 'ss_1',
			pivotX: 2360,
			pivotY: 404,
			halfLength: 140,
			maxAngleDeg: 24,
			returnStiffness: 18
		}
	],
	props: [
		{ type: 'boost_pad', x: 520, y: 398 },
		{ type: 'checkpoint', x: 1420, y: 400 }
	]
};

const KIT_STAGE_3: TorqueStageDef = {
	stageId: 'tt_03_cryo_reactor',
	index: 2,
	title: '03 · Cryo Seesaw Run',
	difficulty: 'hard',
	bgmKey: 'bgm_gameplay_stunt_rush',
	gravity: 980,
	parTimeSec: 26,
	goldTimeSec: 17.5,
	spawn: [140, 315],
	finishX: 4100,
	terrain: pts([
		[0, 380],
		[720, 380],
		[1280, 380],
		[1500, 310],
		[1500, 780],
		[2180, 780],
		[2180, 360],
		[2900, 360],
		[3300, 290],
		[4300, 360]
	]),
	bridges: [{ id: 'br_2', startX: 1500, endX: 2180, y: 342, plankCount: 8, breakDelaySec: 0.56 }],
	seesaws: [
		{
			id: 'ss_2',
			pivotX: 2680,
			pivotY: 344,
			halfLength: 150,
			maxAngleDeg: 28,
			returnStiffness: 12
		}
	],
	props: [
		{ type: 'ice', x: 860, y: 378 },
		{ type: 'boost_pad', x: 1340, y: 345 },
		{ type: 'barrel', x: 3080, y: 330 },
		{ type: 'checkpoint', x: 2320, y: 360 }
	]
};

function buildGeneratedStage(
	index: number,
	title: string,
	difficulty: TorqueStageDef['difficulty'],
	lengthBlocks: number,
	seed: number
): TorqueStageDef {
	const rng = makeEndlessSeed(seed);
	const terrain: TerrainPoint[] = [
		{ x: 0, y: 400 },
		{ x: 520, y: 400 }
	];
	const bridges: CollapsingBridgeDef[] = [];
	const seesaws: SeesawDef[] = [];
	const props: StagePropDef[] = [];

	let cx = 520;
	let cy = 400;
	for (let b = 0; b < lengthBlocks; b += 1) {
		const feature =
			b === 1 || (difficulty !== 'normal' && b % 3 === 2)
				? 'bridge'
				: b % 3 === 0
					? 'hills'
					: 'seesaw';
		if (feature === 'bridge') {
			const span = 480 + Math.round(rng() * 160);
			const endY = Math.max(290, Math.min(440, cy + Math.round((rng() - 0.5) * 40)));
			props.push({ type: 'boost_pad', x: cx - 120, y: cy - 2 });
			terrain.push({ x: cx, y: 780 }, { x: cx + span, y: 780 }, { x: cx + span, y: endY });
			bridges.push({
				id: `br_${index}_${b}`,
				startX: cx,
				endX: cx + span,
				y: Math.round((cy + endY) * 0.5),
				plankCount: Math.max(6, Math.round(span / 80)),
				breakDelaySec: difficulty === 'expert' ? 0.48 : difficulty === 'hard' ? 0.58 : 0.72
			});
			cx += span;
			cy = endY;
			terrain.push({ x: cx + 260, y: cy });
			props.push({ type: 'checkpoint', x: cx + 140, y: cy });
			cx += 260;
		} else if (feature === 'seesaw') {
			const flatSpan = 620;
			terrain.push({ x: cx + flatSpan, y: cy });
			seesaws.push({
				id: `ss_${index}_${b}`,
				pivotX: cx + 310,
				pivotY: cy - 16,
				halfLength: 145,
				maxAngleDeg: difficulty === 'expert' ? 28 : 24,
				returnStiffness: difficulty === 'expert' ? 11 : 16
			});
			if (rng() < 0.65) props.push({ type: 'crate', x: cx + 520, y: cy - 24 });
			cx += flatSpan;
		} else {
			const steps = 3;
			for (let s = 0; s < steps; s += 1) {
				const seg = 230 + Math.round(rng() * 70);
				cy = Math.max(270, Math.min(440, cy + Math.round((rng() - 0.5) * 90)));
				cx += seg;
				terrain.push({ x: cx, y: cy });
				if (s === 0 && rng() < 0.5)
					props.push({ type: difficulty === 'expert' ? 'ice' : 'mud', x: cx - 100, y: cy });
				if (s === 1) props.push({ type: 'ramp', x: cx - 70, y: cy });
				if (s === 2 && rng() < 0.55) props.push({ type: 'barrel', x: cx - 60, y: cy - 26 });
			}
		}
	}

	const finishX = cx + 260;
	terrain.push({ x: finishX + 360, y: cy });
	const par = Math.round(finishX / 155);
	return {
		stageId: `tt_${String(index + 1).padStart(2, '0')}`,
		index,
		title,
		difficulty,
		bgmKey: index >= 7 ? 'bgm_gameplay_stunt_rush' : 'bgm_gameplay_drive',
		gravity: 980,
		parTimeSec: par,
		goldTimeSec: Math.round(par * 0.68 * 10) / 10,
		spawn: [140, 335],
		finishX,
		terrain,
		bridges,
		seesaws,
		props
	};
}

export const TORQUE_CAMPAIGN_STAGES: readonly TorqueStageDef[] = [
	KIT_STAGE_1,
	KIT_STAGE_2,
	KIT_STAGE_3,
	buildGeneratedStage(3, '04 · Mudflat Ridge', 'normal', 5, 1004),
	buildGeneratedStage(4, '05 · Red Canyon Steps', 'normal', 5, 1005),
	buildGeneratedStage(5, '06 · Twin Timber Spans', 'normal', 6, 1006),
	buildGeneratedStage(6, '07 · Quarry Switchback', 'hard', 6, 1007),
	buildGeneratedStage(7, '08 · Stunt Rush Viaduct', 'hard', 7, 1008),
	buildGeneratedStage(8, '09 · Glacial Overpass', 'hard', 7, 1009),
	buildGeneratedStage(9, '10 · Barrel Gauntlet', 'expert', 7, 1010),
	buildGeneratedStage(10, '11 · High-Travel Drop', 'expert', 8, 1011),
	buildGeneratedStage(11, '12 · Apex Trials Finale', 'expert', 9, 1012)
];

export function getTorqueStage(index: number): TorqueStageDef {
	const safe = Math.max(0, Math.min(TORQUE_CAMPAIGN_STAGES.length - 1, Math.floor(index)));
	return TORQUE_CAMPAIGN_STAGES[safe];
}

export function buildEndlessTorqueStage(seed: number): TorqueStageDef {
	const st = buildGeneratedStage(0, 'Endless Canyon', 'hard', 18, seed);
	return { ...st, stageId: 'tt_endless', title: 'Endless Canyon' };
}
