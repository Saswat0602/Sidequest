import { describe, expect, it } from 'vitest';
import {
	getRigAnchor,
	resolveRigKey,
	RIG_ANCHORS,
	RIG_KEY_ORDER
} from '#lib/games/torque-trials/game/rig-anchors.js';

describe('Torque Trials 12-rig anchor table', () => {
	it('defines valid finite mount anchors for all 12 standardized chassis', () => {
		expect(RIG_KEY_ORDER.length).toBe(12);
		for (const key of RIG_KEY_ORDER) {
			const a = RIG_ANCHORS[key];
			expect(a.frontX).toBeGreaterThan(a.rearX);
			expect(a.wScaleR).toBeGreaterThan(0);
			expect(a.wScaleF).toBeGreaterThan(0);
			expect(Number.isFinite(a.springY)).toBe(true);
			expect(Number.isFinite(a.headY)).toBe(true);
		}
		expect(RIG_ANCHORS.tractor.wScaleR).toBeGreaterThan(RIG_ANCHORS.tractor.wScaleF);
		expect(RIG_ANCHORS.moonlander.thrustRot).toBe(-90);
		expect(RIG_ANCHORS.hovercraft.hideWheels).toBe(true);
		expect(RIG_ANCHORS.snowmobile.hideWheels).toBe(true);
	});

	it('maps all 4 legacy vehicle IDs cleanly without breaking old saves', () => {
		expect(resolveRigKey('buggy_mk1')).toBe('dunebuggy');
		expect(resolveRigKey('crawler_titan')).toBe('diesel');
		expect(resolveRigKey('apex_rally')).toBe('rally');
		expect(resolveRigKey('monster_rig')).toBe('monster');
		expect(getRigAnchor('unknown_id').rig).toBe('dunebuggy');
	});
});
