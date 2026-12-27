import { describe, expect, it } from 'vitest';
import { BREACH_ROW, CHAMBER_WIDTH, LAUNCH_Y } from '#lib/games/ricochet-breaker/game/constants.js';
import { RicochetSimulation } from '#lib/games/ricochet-breaker/game/simulation.js';

describe('RicochetSimulation', () => {
	it('launches volley, completes turn via recall, and descends rows cleanly', () => {
		const sim = new RicochetSimulation(() => 0.42);
		sim.reset('aiming');
		expect(sim.turn).toBe(1);
		expect(sim.launchVolley(CHAMBER_WIDTH * 0.5, LAUNCH_Y - 120)).toBe(true);
		expect(sim.phase).toBe('firing');

		for (let i = 0; i < 20; i += 1) sim.step(1 / 60);
		sim.recallBalls();
		expect(sim.phase).toBe('recalling');

		for (let i = 0; i < 120; i += 1) {
			sim.step(1 / 60);
			if (sim.phase === 'aiming') break;
		}
		expect(sim.phase).toBe('aiming');
		expect(sim.turn).toBe(2);
	});

	it('triggers bomb 3x3 damage, all-clear bonus, and game over on row breach', () => {
		const sim = new RicochetSimulation(() => 0.5);
		sim.reset('aiming');
		// Clear board except one bomb + one neighbor brick, then test breach
		for (const b of sim.bricks) b.active = false;
		sim.bricks[0].active = true;
		sim.bricks[0].col = 3;
		sim.bricks[0].row = 2;
		sim.bricks[0].hp = 1;
		sim.bricks[0].kind = 'bomb';

		sim.bricks[1].active = true;
		sim.bricks[1].col = 4;
		sim.bricks[1].row = 2;
		sim.bricks[1].hp = 1;
		sim.bricks[1].kind = 'normal';

		// Directly fire straight up at col 3
		sim.launchX = 3.5 * 60;
		sim.launchVolley(sim.launchX, LAUNCH_Y - 150);
		let bombSeen = false;
		let allClearSeen = false;
		for (let i = 0; i < 360; i += 1) {
			const ev = sim.step(1 / 60);
			if (ev.bombTriggered) bombSeen = true;
			if (ev.allClear) allClearSeen = true;
			if (sim.phase === 'aiming') break;
		}
		expect(bombSeen).toBe(true);
		expect(allClearSeen).toBe(true);

		// Force breach -> game over
		sim.bricks[2].active = true;
		sim.bricks[2].row = BREACH_ROW - 1;
		sim.launchVolley(sim.launchX, LAUNCH_Y - 150);
		sim.recallBalls();
		for (let i = 0; i < 120; i += 1) {
			sim.step(1 / 60);
			if (sim.phase === 'game_over') break;
		}
		expect(sim.phase).toBe('game_over');
	});
});
