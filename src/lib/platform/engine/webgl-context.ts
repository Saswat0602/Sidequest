import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import {
	guardGameCallback,
	type RuntimeFailureHandler
} from '#lib/platform/engine/runtime-recovery.js';

export interface WebGLContextCallbacks {
	readonly onContextLost?: () => void;
	readonly onContextRestored?: () => void;
	readonly onRuntimeError?: RuntimeFailureHandler;
}

export function observeWebGLContext(canvas: HTMLCanvasElement, callbacks: WebGLContextCallbacks) {
	let releaseAudio: (() => void) | null = null;
	const onLost = guardGameCallback((event: Event): void => {
		event.preventDefault();
		if (releaseAudio) return;
		releaseAudio = platformAudio.suspendOutput();
		callbacks.onContextLost?.();
	}, callbacks.onRuntimeError);
	const onRestored = guardGameCallback((): void => {
		const release = releaseAudio;
		if (!release) return;
		releaseAudio = null;
		try {
			callbacks.onContextRestored?.();
		} finally {
			release();
		}
	}, callbacks.onRuntimeError);
	canvas.addEventListener('webglcontextlost', onLost);
	canvas.addEventListener('webglcontextrestored', onRestored);
	return {
		isLost: () => releaseAudio !== null,
		dispose(): void {
			canvas.removeEventListener('webglcontextlost', onLost);
			canvas.removeEventListener('webglcontextrestored', onRestored);
			releaseAudio?.();
			releaseAudio = null;
		}
	};
}
