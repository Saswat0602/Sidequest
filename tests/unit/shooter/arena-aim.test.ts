import { expect, it } from 'vitest';
import { mapArenaAim } from '#lib/games/shooter/renderer/arena-aim.js';

it('inverts the displayed camera including zoom, shake, CSS scaling and offsets', () => {
	const out = { x: 0, y: 0 };
	const screen = { width: 960, height: 540 };
	for (const shake of [-5, 0, 7]) {
		const stage = { position: { x: -120 + shake, y: -60 - shake }, scale: { x: 1.5, y: 1.5 } };
		mapArenaAim(
			24 + (300 + stage.position.x) / 2,
			40 + (150 + stage.position.y) / 3,
			{ width: 480, height: 180, left: 24, top: 40 },
			screen,
			stage,
			out
		);
		expect(out.x).toBeCloseTo(200);
		expect(out.y).toBeCloseTo(100);
	}
});
