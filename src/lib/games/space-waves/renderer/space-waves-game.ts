import type { PlayableGame } from '#lib/platform/engine/types.js';

export function createSpaceWavesGame(): PlayableGame {
	return {
		slug: 'space-waves',
		async init() {
			// Full PixiJS v8 runtime wired in Phase 2 (Tasks 6-8).
		},
		start() {},
		pause() {},
		resume() {},
		restart() {},
		resize() {},
		destroy() {}
	};
}
