import {
	TORQUE_DEFAULT_GRAVITY,
	TORQUE_PIXELS_PER_METER
} from '#lib/games/torque-trials/game/constants.js';
import type {
	CollapsingBridgeDef,
	SeesawDef,
	StagePropDef,
	SurfaceType,
	TerrainPoint,
	TorqueBiomeId
} from '#lib/games/torque-trials/game/types.js';

export const TERRAIN_SAMPLE_STEP_PX = 40;
export const ENDLESS_CHUNK_METERS = 50;
export const ENDLESS_CHUNK_PX = ENDLESS_CHUNK_METERS * TORQUE_PIXELS_PER_METER;
export const ENDLESS_BIOME_CYCLE_METERS = 250;

export const ENDLESS_BIOME_ORDER: readonly TorqueBiomeId[] = [
	'countryside',
	'desert_dunes',
	'timber_gorge',
	'forest',
	'mudflat_ridge',
	'canyon',
	'arctic_ice',
	'highway',
	'cave_low_ceiling',
	'moon_low_g',
	'mars',
	'quarry_volcano'
];

export interface BiomePhysicsPreset {
	readonly id: TorqueBiomeId;
	readonly label: string;
	readonly gravity: number;
	readonly fuelDrainFactor: number;
	readonly hillAmplitude: number;
	readonly hillFrequency: number;
	readonly steepnessGain: number;
	readonly defaultSurface: SurfaceType;
	readonly bridgeChance: number;
	readonly seesawChance: number;
	readonly hazardChance: number;
}

export const BIOME_PRESETS: Readonly<Record<TorqueBiomeId, BiomePhysicsPreset>> = {
	countryside: {
		id: 'countryside',
		label: 'Countryside',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.0,
		hillAmplitude: 56,
		hillFrequency: 0.0046,
		steepnessGain: 0.72,
		defaultSurface: 'road',
		bridgeChance: 0.08,
		seesawChance: 0.14,
		hazardChance: 0.12
	},
	timber_gorge: {
		id: 'timber_gorge',
		label: 'Timber Gorge',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.05,
		hillAmplitude: 68,
		hillFrequency: 0.0052,
		steepnessGain: 0.85,
		defaultSurface: 'road',
		bridgeChance: 0.34,
		seesawChance: 0.24,
		hazardChance: 0.22
	},
	arctic_ice: {
		id: 'arctic_ice',
		label: 'Arctic Ice',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.04,
		hillAmplitude: 60,
		hillFrequency: 0.0049,
		steepnessGain: 0.82,
		defaultSurface: 'ice',
		bridgeChance: 0.12,
		seesawChance: 0.32,
		hazardChance: 0.24
	},
	desert_dunes: {
		id: 'desert_dunes',
		label: 'Desert Dunes',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.08,
		hillAmplitude: 86,
		hillFrequency: 0.0042,
		steepnessGain: 0.9,
		defaultSurface: 'road',
		bridgeChance: 0.06,
		seesawChance: 0.12,
		hazardChance: 0.18
	},
	mudflat_ridge: {
		id: 'mudflat_ridge',
		label: 'Mudflat Ridge',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.14,
		hillAmplitude: 64,
		hillFrequency: 0.0054,
		steepnessGain: 0.88,
		defaultSurface: 'road',
		bridgeChance: 0.22,
		seesawChance: 0.22,
		hazardChance: 0.28
	},
	moon_low_g: {
		id: 'moon_low_g',
		label: 'Moon Low-G',
		gravity: 300,
		fuelDrainFactor: 0.9,
		hillAmplitude: 96,
		hillFrequency: 0.0038,
		steepnessGain: 0.95,
		defaultSurface: 'road',
		bridgeChance: 0.08,
		seesawChance: 0.18,
		hazardChance: 0.16
	},
	quarry_volcano: {
		id: 'quarry_volcano',
		label: 'Volcano Quarry',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.12,
		hillAmplitude: 82,
		hillFrequency: 0.0056,
		steepnessGain: 1.0,
		defaultSurface: 'steel',
		bridgeChance: 0.26,
		seesawChance: 0.28,
		hazardChance: 0.34
	},
	highway: {
		id: 'highway',
		label: 'Mountain Highway',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.02,
		hillAmplitude: 50,
		hillFrequency: 0.0041,
		steepnessGain: 0.68,
		defaultSurface: 'road',
		bridgeChance: 0.14,
		seesawChance: 0.08,
		hazardChance: 0.14
	},
	forest: {
		id: 'forest',
		label: 'Mossy Forest',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.06,
		hillAmplitude: 66,
		hillFrequency: 0.0051,
		steepnessGain: 0.84,
		defaultSurface: 'road',
		bridgeChance: 0.28,
		seesawChance: 0.22,
		hazardChance: 0.2
	},
	canyon: {
		id: 'canyon',
		label: 'Red Canyon',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.1,
		hillAmplitude: 88,
		hillFrequency: 0.005,
		steepnessGain: 0.94,
		defaultSurface: 'road',
		bridgeChance: 0.2,
		seesawChance: 0.18,
		hazardChance: 0.3
	},
	cave_low_ceiling: {
		id: 'cave_low_ceiling',
		label: 'Limestone Cave',
		gravity: TORQUE_DEFAULT_GRAVITY,
		fuelDrainFactor: 1.1,
		hillAmplitude: 58,
		hillFrequency: 0.0048,
		steepnessGain: 0.86,
		defaultSurface: 'road',
		bridgeChance: 0.1,
		seesawChance: 0.14,
		hazardChance: 0.28
	},
	mars: {
		id: 'mars',
		label: 'Mars Oxide',
		gravity: 372,
		fuelDrainFactor: 0.95,
		hillAmplitude: 92,
		hillFrequency: 0.004,
		steepnessGain: 0.96,
		defaultSurface: 'road',
		bridgeChance: 0.08,
		seesawChance: 0.16,
		hazardChance: 0.2
	}
};

export function createSeededRng(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function getEndlessBiomeAt(meters: number): TorqueBiomeId {
	const safeM = Math.max(0, meters);
	const idx = Math.floor(safeM / ENDLESS_BIOME_CYCLE_METERS) % ENDLESS_BIOME_ORDER.length;
	return ENDLESS_BIOME_ORDER[idx];
}

/** Minimum vertical clearance above terrain floor (2.6 × 92 px rig height). */
export const CAVE_MIN_CLEARANCE_PX = Math.ceil(2.6 * 92);

export function generateCaveCeiling(
	terrain: readonly TerrainPoint[],
	seed: number,
	startX = 480
): TerrainPoint[] {
	const rng = createSeededRng((seed ^ 0x5f3759df) >>> 0);
	const phase = rng() * Math.PI * 2;
	const ceiling: TerrainPoint[] = [];
	// First collect strictly monotonic x using the highest (smallest y) terrain vertex at each x
	const cols: TerrainPoint[] = [];
	for (let i = 0; i < terrain.length; i += 1) {
		const p = terrain[i];
		if (p.x < startX) continue;
		const prev = cols[cols.length - 1];
		if (prev && Math.abs(p.x - prev.x) < 1) {
			if (p.y < prev.y) cols[cols.length - 1] = { x: p.x, y: p.y };
		} else if (!prev || p.x > prev.x) {
			cols.push({ x: p.x, y: p.y });
		}
	}
	for (let i = 0; i < cols.length; i += 2) {
		const p = cols[i];
		let roofBaseY = p.y;
		if (i > 0 && cols[i - 1].y < roofBaseY) roofBaseY = cols[i - 1].y;
		if (i + 1 < cols.length && cols[i + 1].y < roofBaseY) roofBaseY = cols[i + 1].y;
		const wave = Math.sin(p.x * 0.0042 + phase) * 28 + Math.cos(p.x * 0.0091 + phase) * 18;
		const clearance = Math.max(CAVE_MIN_CLEARANCE_PX + 12, CAVE_MIN_CLEARANCE_PX + 54 + wave);
		ceiling.push({ x: p.x, y: roofBaseY - clearance });
	}
	return ceiling;
}

export interface GeneratedCourseGeometry {
	readonly terrain: TerrainPoint[];
	readonly bridges: CollapsingBridgeDef[];
	readonly seesaws: SeesawDef[];
	readonly props: StagePropDef[];
	readonly finishX: number;
}

export interface CourseGenOptions {
	readonly seed: number;
	readonly biome: TorqueBiomeId;
	readonly lengthMeters: number;
	readonly difficultyRatio: number; // 0..1
	readonly includeBridges?: boolean;
	readonly includeSeesaws?: boolean;
	readonly includeCheckpoints?: boolean;
}

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

/** Blueprint stretching fuel interval safety-clamped below single-tank reach. */
export function computeFuelIntervalMeters(distanceMeters: number, baseInterval = 104): number {
	return Math.min(142, baseInterval + Math.min(38, Math.max(0, distanceMeters) / 65));
}

function clampTerrainSlopes(terrain: TerrainPoint[], maxDeg: number): void {
	const maxSlope = Math.tan((maxDeg * Math.PI) / 180);
	for (let i = 1; i < terrain.length; i += 1) {
		const prev = terrain[i - 1];
		const cur = terrain[i];
		const dx = cur.x - prev.x;
		// Preserve exact vertical bridge gorge cutouts
		if (dx < 1) continue;
		const maxDy = dx * maxSlope;
		const dy = cur.y - prev.y;
		if (dy > maxDy) terrain[i] = { ...cur, y: prev.y + maxDy };
		else if (dy < -maxDy) terrain[i] = { ...cur, y: prev.y - maxDy };
	}
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
	const t2 = t * t;
	const t3 = t2 * t;
	return (
		0.5 *
		(2 * p1 +
			(-p0 + p2) * t +
			(2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
			(-p0 + 3 * p1 - 3 * p2 + p3) * t3)
	);
}

/** Smooth continuous rolling hill height relative to baseline y=420 with bounded exponential A(D). */
export function sampleHillHeight(
	x: number,
	seedPhase: number,
	preset: BiomePhysicsPreset,
	progress01: number,
	difficultyRatio: number
): number {
	const env = clamp((x - 160) / 460, 0, 1);
	const meters = Math.max(0, (x - 140) / TORQUE_PIXELS_PER_METER);
	const expGrowth = 1 - Math.exp(-0.0012 * meters);
	const diffCurve = Math.pow(clamp(difficultyRatio, 0, 1), 1.15);
	const ampScale = 0.78 + expGrowth * preset.steepnessGain * 1.12 + diffCurve * 0.8;
	const freqScale = 1.14 + diffCurve * 0.28 + progress01 * 0.14;
	const a1 = preset.hillAmplitude * ampScale;
	const a2 = a1 * (0.45 + diffCurve * 0.12);
	const a3 = a1 * 0.24;
	const f = preset.hillFrequency * freqScale;
	const w1 = Math.sin(x * f + seedPhase);
	const w2 = Math.sin(x * f * 2.05 + seedPhase * 1.7 + 1.1);
	const w3 = Math.cos(x * f * 0.56 + seedPhase * 0.6);
	const macro = Math.sin(x * 0.0014 + seedPhase * 0.35) * (48 + expGrowth * 78 + diffCurve * 56);
	return 420 - env * (w1 * a1 + w2 * a2 + w3 * a3 + macro);
}

/** C1-continuous Catmull-Rom sampled height over coarse 120px control knots. */
export function sampleSplineHillHeight(
	x: number,
	seedPhase: number,
	preset: BiomePhysicsPreset,
	progress01: number,
	difficultyRatio: number
): number {
	const knotSpacing = 120;
	const kIdx = Math.floor(x / knotSpacing);
	const t = (x - kIdx * knotSpacing) / knotSpacing;
	const p0 = sampleHillHeight(
		(kIdx - 1) * knotSpacing,
		seedPhase,
		preset,
		progress01,
		difficultyRatio
	);
	const p1 = sampleHillHeight(kIdx * knotSpacing, seedPhase, preset, progress01, difficultyRatio);
	const p2 = sampleHillHeight(
		(kIdx + 1) * knotSpacing,
		seedPhase,
		preset,
		progress01,
		difficultyRatio
	);
	const p3 = sampleHillHeight(
		(kIdx + 2) * knotSpacing,
		seedPhase,
		preset,
		progress01,
		difficultyRatio
	);
	return catmullRom1D(p0, p1, p2, p3, t);
}

function addBridgeGap(
	terrain: TerrainPoint[],
	bridges: CollapsingBridgeDef[],
	id: string,
	startX: number,
	spanPx: number,
	deckY: number,
	breakDelaySec: number
): number {
	const endX = startX + spanPx;
	terrain.push({ x: startX, y: deckY, surface: 'wood' });
	terrain.push({ x: startX, y: deckY + 340, surface: 'road' });
	terrain.push({ x: endX, y: deckY + 340, surface: 'road' });
	terrain.push({ x: endX, y: deckY, surface: 'road' });
	bridges.push({
		id,
		startX,
		endX,
		y: deckY,
		plankCount: Math.max(5, Math.round(spanPx / 76)),
		breakDelaySec
	});
	return endX;
}

export function generateCourseGeometry(opts: CourseGenOptions): GeneratedCourseGeometry {
	const rng = createSeededRng(opts.seed);
	const preset = BIOME_PRESETS[opts.biome];
	const finishX = 140 + Math.round(opts.lengthMeters * TORQUE_PIXELS_PER_METER);
	const totalEndX = finishX + 420;
	const seedPhase = rng() * Math.PI * 2;
	const terrain: TerrainPoint[] = [];
	const bridges: CollapsingBridgeDef[] = [];
	const seesaws: SeesawDef[] = [];
	const props: StagePropDef[] = [];

	const diff = clamp(opts.difficultyRatio, 0, 1);
	let x = 300;
	let nextFeatureX = 900;
	let nextCheckpointX = opts.includeCheckpoints
		? Math.max(5_200, Math.round(finishX * 0.34))
		: Infinity;
	let featureCount = 0;

	// Guaranteed flat launch apron
	terrain.push({ x: 0, y: 420, surface: preset.defaultSurface });
	terrain.push({ x: 260, y: 420, surface: preset.defaultSurface });

	while (x < totalEndX) {
		const progress01 = clamp(x / Math.max(1, finishX), 0, 1);
		const y = sampleSplineHillHeight(x, seedPhase, preset, progress01, diff);
		const surf: SurfaceType = preset.defaultSurface;
		terrain.push({ x, y, surface: surf });

		// Flatten cleanly around finish arch
		if (x > finishX - 240 && x < finishX + 240) {
			x += TERRAIN_SAMPLE_STEP_PX;
			continue;
		}

		// Place checkpoints evenly in long stages
		if (x >= nextCheckpointX && x < finishX - 2_400) {
			props.push({ type: 'checkpoint', x, y });
			nextCheckpointX += Math.max(5_600, Math.round(finishX * 0.33));
		}

		// Deterministic rolling features (bridges, seesaws, ramps, mud/ice patches, boost pads)
		if (x >= nextFeatureX && x < finishX - 700) {
			featureCount += 1;
			const roll = rng();
			const allowBridge = opts.includeBridges !== false && roll < preset.bridgeChance;
			const allowSeesaw =
				opts.includeSeesaws !== false &&
				!allowBridge &&
				roll < preset.bridgeChance + preset.seesawChance;

			const spacingScale = 1 - diff * 0.38;
			if (allowBridge) {
				const spanPx = 380 + Math.round(rng() * (180 + diff * 180));
				terrain.push({ x: x + 120, y, surface: 'road' });
				props.push({ type: 'boost_pad', x: x + 40, y: y - 2 });
				const endX = addBridgeGap(
					terrain,
					bridges,
					`br_${opts.seed}_${featureCount}`,
					x + 120,
					spanPx,
					y,
					Math.max(0.36, 0.72 - diff * 0.34)
				);
				terrain.push({ x: endX + 120, y, surface: preset.defaultSurface });
				x = endX + 160;
				nextFeatureX = x + (920 + rng() * 620) * spacingScale;
				continue;
			}

			if (allowSeesaw) {
				const halfLen = 128 + Math.round(rng() * 26);
				seesaws.push({
					id: `ss_${opts.seed}_${featureCount}`,
					pivotX: x + halfLen + 40,
					pivotY: y - 14,
					halfLength: halfLen,
					maxAngleDeg: 22 + Math.round(diff * 8),
					returnStiffness: Math.max(10, 18 - diff * 6)
				});
				nextFeatureX = x + halfLen * 2 + (740 + rng() * 480) * spacingScale;
			} else if (roll < 0.54) {
				props.push({ type: 'ramp', x, y, scale: 0.96 + rng() * (0.2 + diff * 0.25) });
				if (rng() < 0.45 + diff * 0.2) {
					props.push({
						type: 'boost_pad',
						x: x - 140,
						y: sampleHillHeight(x - 140, seedPhase, preset, progress01, diff) - 2
					});
				}
				nextFeatureX = x + (700 + rng() * 440) * spacingScale;
			} else if (roll < 0.75) {
				const surfacePatch: 'mud' | 'ice' =
					opts.biome === 'arctic_ice'
						? 'ice'
						: opts.biome === 'mudflat_ridge'
							? 'mud'
							: rng() < 0.55
								? 'mud'
								: 'ice';
				props.push({ type: surfacePatch, x, y: y + 2, scale: 1.05 + rng() * (0.45 + diff * 0.5) });
				nextFeatureX = x + (640 + rng() * 380) * spacingScale;
			} else if (
				roll < 0.84 &&
				(opts.biome === 'highway' ||
					opts.biome === 'cave_low_ceiling' ||
					opts.biome === 'quarry_volcano')
			) {
				const hazType: 'oil' | 'lava' = opts.biome === 'quarry_volcano' ? 'lava' : 'oil';
				props.push({ type: hazType, x, y: y + 2, scale: 1.0 });
				nextFeatureX = x + (660 + rng() * 380) * spacingScale;
			} else if (roll < 0.92) {
				props.push({ type: 'crate', x, y: y - 24 });
				if (rng() < preset.hazardChance + 0.18 + diff * 0.35) {
					props.push({
						type: 'barrel',
						x: x + 96,
						y: sampleHillHeight(x + 96, seedPhase, preset, progress01, diff) - 28
					});
					if (diff >= 0.65 && rng() < 0.55) {
						props.push({
							type: 'barrel',
							x: x + 178,
							y: sampleHillHeight(x + 178, seedPhase, preset, progress01, diff) - 28
						});
					}
				}
				nextFeatureX = x + (580 + rng() * 360) * spacingScale;
			} else {
				props.push({ type: 'boost_pad', x, y: y - 2 });
				nextFeatureX = x + (680 + rng() * 420) * spacingScale;
			}
		}

		x += TERRAIN_SAMPLE_STEP_PX;
	}

	// Eliminate unintended spline/bridge-exit cliff walls while preserving dramatic climbs
	const maxDeg = 28 + diff * 15;
	clampTerrainSlopes(terrain, maxDeg);

	// Re-sync prop & seesaw heights onto the slope-clamped terrain surface so zero props float
	for (let i = 0; i < props.length; i += 1) {
		const pr = props[i];
		const baseFloor = sampleFloorQuick(terrain, pr.x);
		if (pr.type === 'crate') props[i] = { ...pr, y: baseFloor - 24 };
		else if (pr.type === 'barrel') props[i] = { ...pr, y: baseFloor - 28 };
		else if (pr.type === 'boost_pad') props[i] = { ...pr, y: baseFloor - 2 };
		else if (pr.type === 'mud' || pr.type === 'ice' || pr.type === 'oil' || pr.type === 'lava') {
			props[i] = { ...pr, y: baseFloor + 2 };
		} else {
			props[i] = { ...pr, y: baseFloor };
		}
	}
	for (let i = 0; i < seesaws.length; i += 1) {
		const s = seesaws[i];
		seesaws[i] = { ...s, pivotY: sampleFloorQuick(terrain, s.pivotX) - 14 };
	}

	return { terrain, bridges, seesaws, props, finishX };
}

function sampleFloorQuick(terrain: readonly TerrainPoint[], x: number): number {
	for (let i = 1; i < terrain.length; i += 1) {
		const a = terrain[i - 1];
		const b = terrain[i];
		const dx = b.x - a.x;
		if (dx < 1) continue;
		if (x >= a.x && x <= b.x) return a.y + ((x - a.x) / dx) * (b.y - a.y);
	}
	return 420;
}

export interface EndlessChunkResult {
	readonly terrain: TerrainPoint[];
	readonly bridges: CollapsingBridgeDef[];
	readonly seesaws: SeesawDef[];
	readonly props: StagePropDef[];
	readonly endX: number;
	readonly endY: number;
	readonly biome: TorqueBiomeId;
}

/**
 * Generates one deterministic 50m (1,200 px) chunk for streaming Endless Adventure.
 * Seamlessly blends from `prevY` using a short cosine transition envelope.
 */
export function generateEndlessChunk(
	seed: number,
	chunkIndex: number,
	startX: number,
	prevY: number
): EndlessChunkResult {
	const metersStart = chunkIndex * ENDLESS_CHUNK_METERS;
	const biome = getEndlessBiomeAt(metersStart);
	const preset = BIOME_PRESETS[biome];
	const rng = createSeededRng((seed ^ Math.imul(chunkIndex + 1, 0x9e3779b1)) >>> 0);
	const seedPhase = ((seed & 0xffff) * 0.0017) % (Math.PI * 2);
	const diff = clamp(metersStart / 2_500, 0, 1);

	const terrain: TerrainPoint[] = [];
	const bridges: CollapsingBridgeDef[] = [];
	const seesaws: SeesawDef[] = [];
	const props: StagePropDef[] = [];
	const endX = startX + ENDLESS_CHUNK_PX;
	let x = startX + TERRAIN_SAMPLE_STEP_PX;
	let lastY = prevY;

	while (x <= endX) {
		const localT = clamp((x - startX) / 200, 0, 1);
		const targetY =
			chunkIndex === 0 && x < 260
				? 420
				: sampleSplineHillHeight(x, seedPhase, preset, diff, diff * 0.8);
		const blend = localT < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * localT) : 1;
		const y = prevY + (targetY - prevY) * blend;
		terrain.push({ x, y, surface: preset.defaultSurface });
		lastY = y;
		x += TERRAIN_SAMPLE_STEP_PX;
	}

	const maxDeg = 28 + diff * 15;
	clampTerrainSlopes(terrain, maxDeg);
	if (terrain.length > 0) lastY = terrain[terrain.length - 1].y;

	// Optional single mid-chunk feature (never on chunk 0 launch apron)
	if (chunkIndex >= 1) {
		const fx = startX + Math.round(ENDLESS_CHUNK_PX * (0.35 + rng() * 0.35));
		const fy = sampleHillHeight(fx, seedPhase, preset, diff, diff * 0.8);
		const r = rng();
		if (r < preset.seesawChance) {
			seesaws.push({
				id: `ess_${seed}_${chunkIndex}`,
				pivotX: fx,
				pivotY: fy - 14,
				halfLength: 132,
				maxAngleDeg: 24,
				returnStiffness: 18
			});
		} else if (r < 0.52) {
			props.push({ type: 'ramp', x: fx, y: fy, scale: 1.0 });
		} else if (r < 0.72) {
			props.push({ type: 'boost_pad', x: fx, y: fy - 2 });
		} else if (r < 0.88) {
			props.push({
				type: biome === 'arctic_ice' ? 'ice' : 'mud',
				x: fx,
				y: fy + 2,
				scale: 1.1
			});
		} else {
			props.push({ type: 'barrel', x: fx, y: fy - 28 });
		}
	}

	return { terrain, bridges, seesaws, props, endX, endY: lastY, biome };
}
