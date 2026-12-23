import { afterEach, expect, it, vi } from 'vitest';
import { CourtPointers } from '#lib/games/ping-pong/game/court-input.js';
import { NebulaInputController } from '#lib/games/nebula-dash/renderer/nebula-input.js';

afterEach(() => vi.unstubAllGlobals());

it('keeps the first finger on each paddle through unrelated moves and releases', () => {
	const pointers = new CourtPointers();
	expect(pointers.claim(0, 0)).toBe(true);
	expect(pointers.claim(2, 0)).toBe(false);
	expect(pointers.sideFor(2, true)).toBeUndefined();
	expect(pointers.release(2)).toBeUndefined();
	expect(pointers.claim(3, 1)).toBe(true);
	expect(pointers.sideFor(0)).toBe(0);
	expect(pointers.release(0)).toBe(0);
	expect(pointers.sideFor(3)).toBe(1);
	pointers.clear();
	expect(pointers.claim(4, 1)).toBe(true);
	expect(pointers.sideFor(2, true)).toBe(0);
});

it('keeps ship control with one finger until capture loss, cancellation or pause', () => {
	const surface = new EventTarget() as HTMLElement;
	vi.stubGlobal('window', surface);
	vi.stubGlobal('navigator', {});
	const input = new NebulaInputController({
		surface,
		isGameplayActive: () => true,
		screenToWorld: (x, y) => ({ x, y })
	});
	function send(type: string, pointerId: number, clientX = 10) {
		surface.dispatchEvent(
			Object.assign(new Event(type), {
				pointerId,
				clientX,
				clientY: 0,
				button: 0,
				pointerType: 'touch'
			})
		);
	}
	send('pointerdown', 1);
	send('pointerdown', 2, 20);
	send('pointermove', 2, 30);
	send('pointerup', 2);
	expect(input.pollFrame()).toMatchObject({ pointerActive: true, pointerTargetX: 10 });
	send('lostpointercapture', 1);
	expect(input.pollFrame().firing).toBe(false);
	send('pointerdown', 2);
	send('pointercancel', 2);
	expect(input.pollFrame().pointerActive).toBe(false);
	send('pointerdown', 3);
	input.resetPressedKeys();
	expect(input.pollFrame().pointerActive).toBe(false);
	input.destroy();
	send('pointerdown', 4);
	expect(input.pollFrame().pointerActive).toBe(false);
});
