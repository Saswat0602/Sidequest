import { describe, expect, it } from 'vitest';
import {
	resetStuntLandingResult,
	TorqueStuntTracker,
	type StuntLandingResult
} from '#lib/games/torque-trials/game/stunts.js';

function makeOut(): StuntLandingResult {
	return {
		coins: 0,
		label: null,
		color: '',
		isFlip: false,
		isNeckFlip: false,
		isPerfectLanding: false,
		isMilestone: false,
		isBestDistance: false
	};
}

describe('TorqueStuntTracker air time, wheelies, flip combos & milestones', () => {
	it('distinguishes backflip vs frontflip combos and awards air time coins', () => {
		const stunts = new TorqueStuntTracker();
		stunts.reset(0);
		const out = makeOut();

		stunts.evaluateLanding(1.1, 2, -13, true, out);
		expect(out.isFlip).toBe(true);
		expect(out.label).toContain('2× BACKFLIP');
		expect(out.coins).toBeGreaterThan(500);

		stunts.evaluateLanding(1.0, 1, 6.4, true, out);
		expect(out.label).toContain('FRONTFLIP');

		stunts.evaluateLanding(1.2, 0, 0, true, out);
		expect(out.isFlip).toBe(false);
		expect(out.label).toContain('AIR TIME');
		expect(stunts.getBreakdown().totalCoins).toBe(stunts.flipCoins + stunts.airCoins);
	});

	it('awards wheelie bonuses, milestones, and one-shot Best Distance crossing', () => {
		const stunts = new TorqueStuntTracker();
		stunts.reset(120);
		const out = makeOut();
		resetStuntLandingResult(out);

		for (let i = 0; i < 80; i += 1) {
			stunts.stepWheelie(true, false, -0.35, 220, 1 / 60, out);
		}
		stunts.stepWheelie(true, true, 0, 220, 1 / 60, out);
		expect(out.label).toContain('WHEELIE');
		expect(stunts.wheelieCoins).toBeGreaterThan(0);

		stunts.checkDistanceMilestones(105, out);
		expect(out.isMilestone).toBe(true);
		stunts.checkDistanceMilestones(130, out);
		expect(out.isBestDistance).toBe(true);
		stunts.checkDistanceMilestones(140, out);
		expect(out.isBestDistance).toBe(false);

		// Neck Flip awards only on safe recovery; Perfect Landing triggers on <= 14 deg
		stunts.markNeckCloseCall();
		stunts.evaluateLanding(0.9, 0, 0, true, out, 0.12);
		expect(out.isNeckFlip).toBe(true);
		expect(out.isPerfectLanding).toBe(true);
		expect(out.coins).toBe(500);

		stunts.markNeckCloseCall();
		stunts.evaluateLanding(0.9, 0, 0, false, out, 1.2);
		expect(out.isNeckFlip).toBe(false);
		expect(out.coins).toBe(0);
	});
});
