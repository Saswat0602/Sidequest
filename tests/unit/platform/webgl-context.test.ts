import { afterEach, expect, it, vi } from 'vitest';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { observeWebGLContext } from '#lib/platform/engine/webgl-context.js';

afterEach(() => vi.restoreAllMocks());

it('suspends WebGL once, restores once, and releases a later loss on disposal', () => {
	const canvas = new EventTarget() as HTMLCanvasElement;
	const releaseAudio = vi.fn();
	const suspendAudio = vi.spyOn(platformAudio, 'suspendOutput').mockReturnValue(releaseAudio);
	const onContextLost = vi.fn();
	const onContextRestored = vi.fn();
	const context = observeWebGLContext(canvas, { onContextLost, onContextRestored });
	const lose = () => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
	const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'));

	expect(lose()).toBe(false);
	expect(lose()).toBe(false);
	expect(context.isLost()).toBe(true);
	expect(suspendAudio).toHaveBeenCalledOnce();
	expect(onContextLost).toHaveBeenCalledOnce();
	restore();
	restore();
	expect(context.isLost()).toBe(false);
	expect(onContextRestored).toHaveBeenCalledOnce();
	expect(releaseAudio).toHaveBeenCalledOnce();

	lose();
	context.dispose();
	context.dispose();
	restore();
	expect(lose()).toBe(true);
	expect(releaseAudio).toHaveBeenCalledTimes(2);
	expect(onContextRestored).toHaveBeenCalledOnce();
});

it('releases output and reports a failed restoration to runtime recovery', () => {
	const canvas = new EventTarget() as HTMLCanvasElement;
	const failure = new Error('Injected restore paint failure');
	const releaseAudio = vi.fn();
	vi.spyOn(platformAudio, 'suspendOutput').mockReturnValue(releaseAudio);
	const onRuntimeError = vi.fn();
	const context = observeWebGLContext(canvas, {
		onContextRestored: () => {
			throw failure;
		},
		onRuntimeError
	});
	canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
	canvas.dispatchEvent(new Event('webglcontextrestored'));
	expect(onRuntimeError).toHaveBeenCalledExactlyOnceWith(failure);
	expect(releaseAudio).toHaveBeenCalledOnce();
	context.dispose();
});
