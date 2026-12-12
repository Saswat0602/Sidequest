import { describe, expect, it } from 'vitest';
import { createInputController } from '#lib/platform/input/controller.js';

function createFakeWindow() {
	const listeners = new Map<string, Set<(event: unknown) => void>>();
	const targetWindow = {
		navigator: { getGamepads: () => [] },
		addEventListener: (type: string, handler: (event: unknown) => void) => {
			let set = listeners.get(type);
			if (!set) {
				set = new Set();
				listeners.set(type, set);
			}
			set.add(handler);
		},
		removeEventListener: (type: string, handler: (event: unknown) => void) => {
			listeners.get(type)?.delete(handler);
		}
	} as unknown as Window;

	const emit = (type: string, event: unknown = {}) => {
		for (const handler of listeners.get(type) ?? []) {
			handler(event);
		}
	};

	return { targetWindow, emit };
}

describe('Platform InputController pause policy & blur hygiene', () => {
	it('binds KeyP to pausePressed without hijacking Escape, and clears held/queued edges on blur', () => {
		const { targetWindow, emit } = createFakeWindow();
		const controller = createInputController(targetWindow);

		emit('keydown', { code: 'Escape', repeat: false, target: null, preventDefault: () => {} });
		let frame = controller.poll(1 / 60);
		expect(frame.pausePressed).toBe(false);

		emit('keydown', { code: 'KeyP', repeat: false, target: null, preventDefault: () => {} });
		frame = controller.poll(1 / 60);
		expect(frame.pausePressed).toBe(true);

		// Queue held movement + edge triggers + touch override, then blur before poll()
		emit('keydown', { code: 'KeyW', repeat: false, target: null, preventDefault: () => {} });
		emit('keydown', { code: 'KeyR', repeat: false, target: null, preventDefault: () => {} });
		emit('keydown', { code: 'KeyC', repeat: false, target: null, preventDefault: () => {} });
		emit('keydown', { code: 'KeyM', repeat: false, target: null, preventDefault: () => {} });
		emit('keydown', { code: 'KeyP', repeat: false, target: null, preventDefault: () => {} });
		controller.setTouchOverride({ throttle: 1, brake: 0, steer: 0.5, handbrake: true });

		emit('blur');
		frame = controller.poll(1 / 60);
		expect(frame.throttle).toBe(0);
		expect(frame.steer).toBe(0);
		expect(frame.handbrake).toBe(false);
		expect(frame.resetPressed).toBe(false);
		expect(frame.pausePressed).toBe(false);
		expect(frame.cameraPressed).toBe(false);
		expect(frame.mutePressed).toBe(false);

		controller.dispose();
	});
});
