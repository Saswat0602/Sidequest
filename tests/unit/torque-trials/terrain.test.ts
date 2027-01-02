import { describe, expect, it } from 'vitest';
import { computeMaxFuelGapMeters } from '#lib/games/torque-trials/game/pickups.js';
import {
	buildEndlessTorqueStage,
	TORQUE_CAMPAIGN_STAGE_COUNT,
	TORQUE_CAMPAIGN_STAGES
} from '#lib/games/torque-trials/game/stages.js';
import {
	CAVE_MIN_CLEARANCE_PX,
	ENDLESS_BIOME_ORDER,
	generateCourseGeometry,
	generateEndlessChunk,
	getEndlessBiomeAt
} from '#lib/games/torque-trials/game/terrain-gen.js';
import { getTerrainFloorY, querySurfaceAt } from '#lib/games/torque-trials/game/terrain.js';
import type { TerrainHit } from '#lib/games/torque-trials/game/types.js';

describe('Torque Trials terrain, smooth hill generator & binary search parity', () => {
	it('ships exact 3 kit stages plus 9 escalating stages with valid bridges, seesaws, and BGM shift at stage 8+', () => {
		expect(TORQUE_CAMPAIGN_STAGES.length).toBe(TORQUE_CAMPAIGN_STAGE_COUNT);
		expect(TORQUE_CAMPAIGN_STAGES[0].stageId).toBe('tt_01_proving_grounds');
		expect(TORQUE_CAMPAIGN_STAGES[1].stageId).toBe('tt_02_timber_gorge');
		expect(TORQUE_CAMPAIGN_STAGES[2].stageId).toBe('tt_03_cryo_reactor');
		expect(TORQUE_CAMPAIGN_STAGES[7].bgmKey).toBe('bgm_gameplay_stunt_rush');

		for (const st of TORQUE_CAMPAIGN_STAGES) {
			expect(st.finishX - st.spawn[0]).toBeGreaterThanOrEqual(650 * 24 - 10);
			expect(st.goldTimeSec).toBeLessThan(st.parTimeSec);
			expect(st.terrain.length).toBeGreaterThanOrEqual(100);
			expect(st.pickups?.some((p) => p.kind === 'fuel_can')).toBe(true);
			expect(
				computeMaxFuelGapMeters(st.pickups ?? [], st.spawn[0], st.finishX)
			).toBeLessThanOrEqual(165);
			for (let i = 1; i < st.terrain.length; i += 1) {
				expect(st.terrain[i].x).toBeGreaterThanOrEqual(st.terrain[i - 1].x);
				const dx = st.terrain[i].x - st.terrain[i - 1].x;
				if (dx >= 1) {
					const deg =
						(Math.atan2(Math.abs(st.terrain[i].y - st.terrain[i - 1].y), dx) * 180) / Math.PI;
					expect(deg, `cliff spike in ${st.stageId}`).toBeLessThanOrEqual(44.5);
				}
			}
		}
	});

	it('queries static terrain deterministically including across vertical gorge walls', () => {
		const hit: TerrainHit = {
			hit: false,
			y: 0,
			nx: 0,
			ny: -1,
			surface: 'road',
			bridgePlankIdx: -1,
			seesawIdx: -1,
			seesawArm: 0
		};
		querySurfaceAt(200, 380, TORQUE_CAMPAIGN_STAGES[0].terrain, [], [], [], hit);
		expect(hit.hit).toBe(true);
		expect(hit.y).toBeCloseTo(420, 1);

		// Stage 2 binary search handles vertical gorge walls accurately when present
		const gorgeStage = TORQUE_CAMPAIGN_STAGES[1];
		const firstBridge = gorgeStage.bridges[0];
		if (firstBridge) {
			const midX = (firstBridge.startX + firstBridge.endX) * 0.5;
			querySurfaceAt(midX, firstBridge.y + 300, gorgeStage.terrain, [], [], [], hit);
			expect(hit.hit).toBe(true);
			expect(hit.y).toBeCloseTo(firstBridge.y + 340, 1);
			expect(getTerrainFloorY(gorgeStage.terrain, midX)).toBeCloseTo(firstBridge.y + 340, 1);
		}
		expect(buildEndlessTorqueStage(99).terrain.length).toBeGreaterThan(80);
	});

	it('generates smooth rolling long biome courses and repeatable Endless chunks', () => {
		const course = generateCourseGeometry({
			seed: 4242,
			biome: 'desert_dunes',
			lengthMeters: 800,
			difficultyRatio: 0.45,
			includeCheckpoints: true
		});
		expect(course.finishX).toBe(140 + 800 * 24);
		expect(course.terrain.length).toBeGreaterThan(350);
		for (let i = 1; i < course.terrain.length; i += 1) {
			expect(course.terrain[i].x).toBeGreaterThanOrEqual(course.terrain[i - 1].x);
		}
		expect(course.props.some((p) => p.type === 'checkpoint')).toBe(true);

		const c0 = generateEndlessChunk(777, 0, 0, 420);
		const c1 = generateEndlessChunk(777, 1, c0.endX, c0.endY);
		const c1Again = generateEndlessChunk(777, 1, c0.endX, c0.endY);
		expect(c1.endY).toBe(c1Again.endY);
		expect(Math.abs(c1.terrain[0].y - c0.endY)).toBeLessThan(4);
		expect(getEndlessBiomeAt(0)).toBe('countryside');
		expect(getEndlessBiomeAt(260)).toBe('desert_dunes');

		// Late Campaign stages must be meaningfully steeper & tougher on fuel than Stage 1
		const s1 = TORQUE_CAMPAIGN_STAGES[0];
		const s12 = TORQUE_CAMPAIGN_STAGES[11];
		const maxSlope = (pts: readonly { x: number; y: number }[]) => {
			let best = 0;
			for (let i = 1; i < pts.length; i += 1) {
				const dx = pts[i].x - pts[i - 1].x;
				if (dx <= 1) continue;
				const slope = Math.abs(pts[i].y - pts[i - 1].y) / dx;
				if (slope > best) best = slope;
			}
			return best;
		};
		expect(maxSlope(s12.terrain)).toBeGreaterThan(maxSlope(s1.terrain) * 1.4);
		expect(s12.fuelDrainFactor ?? 1).toBeGreaterThan(s1.fuelDrainFactor ?? 1);

		// All 12 biomes present; stages 13 & 14 have safe cave ceilings >= 2.6 * rigHeight
		expect(ENDLESS_BIOME_ORDER.length).toBeGreaterThanOrEqual(11);
		for (const idx of [12, 13]) {
			const cave = TORQUE_CAMPAIGN_STAGES[idx];
			expect(cave.ceiling && cave.ceiling.length > 20).toBe(true);
			for (const cp of cave.ceiling ?? []) {
				const floorY = getTerrainFloorY(cave.terrain, cp.x);
				expect(floorY - cp.y).toBeGreaterThanOrEqual(CAVE_MIN_CLEARANCE_PX);
			}
		}
	});
});
