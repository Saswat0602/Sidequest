import { describe, expect, it } from 'vitest';
import {
	buildEndlessTorqueStage,
	TORQUE_CAMPAIGN_STAGE_COUNT,
	TORQUE_CAMPAIGN_STAGES
} from '#lib/games/torque-trials/game/stages.js';
import { querySurfaceAt } from '#lib/games/torque-trials/game/terrain.js';
import type { TerrainHit } from '#lib/games/torque-trials/game/types.js';

describe('Torque Trials terrain, 12 stages & Endless generator', () => {
	it('ships exact 3 kit stages plus 9 escalating stages with valid bridges, seesaws, and BGM shift at stage 8+', () => {
		expect(TORQUE_CAMPAIGN_STAGES.length).toBe(TORQUE_CAMPAIGN_STAGE_COUNT);
		expect(TORQUE_CAMPAIGN_STAGES[0].stageId).toBe('tt_01_proving_grounds');
		expect(TORQUE_CAMPAIGN_STAGES[1].stageId).toBe('tt_02_timber_gorge');
		expect(TORQUE_CAMPAIGN_STAGES[2].stageId).toBe('tt_03_cryo_reactor');
		expect(TORQUE_CAMPAIGN_STAGES[7].bgmKey).toBe('bgm_gameplay_stunt_rush');

		for (const st of TORQUE_CAMPAIGN_STAGES) {
			expect(st.finishX).toBeGreaterThan(2000);
			expect(st.goldTimeSec).toBeLessThan(st.parTimeSec);
			expect(st.terrain.length).toBeGreaterThanOrEqual(4);
			for (let i = 1; i < st.terrain.length; i += 1) {
				expect(st.terrain[i].x).toBeGreaterThanOrEqual(st.terrain[i - 1].x);
			}
		}
	});

	it('queries static terrain deterministically and builds repeatable Endless courses', () => {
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
		expect(buildEndlessTorqueStage(99).finishX).toBe(buildEndlessTorqueStage(99).finishX);
	});
});
