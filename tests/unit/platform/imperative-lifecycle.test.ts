import { describe, expect, it, vi } from 'vitest';
import { mountImperativeGame } from '#lib/platform/engine/imperative-lifecycle.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import type {
	GameShellContext,
	GameShellControlsBridge,
	PlayableGame
} from '#lib/platform/engine/types.js';
import { FIXED_DT, FixedStepAccumulator } from '#lib/platform/loop.js';

function createDeferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function createFakeGame(
	slug: string,
	initBehavior?: (onProgress?: (pct: number) => void) => Promise<void>
) {
	const counts = { init: 0, start: 0, destroy: 0, resize: 0 };
	const game: PlayableGame = {
		slug,
		async init(_container, _ctx, onProgress) {
			counts.init += 1;
			if (initBehavior) {
				await initBehavior(onProgress);
			}
		},
		start() {
			counts.start += 1;
		},
		pause() {},
		resume() {},
		restart() {},
		resize() {
			counts.resize += 1;
		},
		destroy() {
			counts.destroy += 1;
		}
	};
	return { game, counts };
}

describe('mountImperativeGame per-mount cancellation & disposal', () => {
	it('blocks every late publication and cleanup from A while B controls the shell', async () => {
		const delayed = createDeferred<void>();
		const old = createFakeGame('A');
		const next = createFakeGame('B');
		const restart = vi.fn();
		const notifyStateChange = vi.fn();
		const onProgress = vi.fn();
		const onError = vi.fn();
		const onReady = vi.fn();
		const release = vi.fn();
		const registerMetricsProvider = vi.fn(() => release);
		const registerShellBridge = vi
			.fn<(bridge: GameShellControlsBridge) => () => void>()
			.mockReturnValue(release);
		const options = {
			host: {} as HTMLElement,
			owner: null,
			notifyStateChange,
			onProgress,
			onError,
			onReady,
			registerMetricsProvider,
			registerShellBridge
		};
		let oldContext: GameShellContext | undefined;
		old.game.init = async (_, ctx, progress) => {
			oldContext = ctx;
			const unregister = ctx.registerShellBridge?.({});
			ctx.registerMetricsProvider?.(() => null);
			await delayed.promise;
			ctx.registerMetricsProvider?.(() => null);
			ctx.registerShellBridge?.({})?.();
			ctx.notifyStateChange?.();
			ctx.reportFailure?.(new Error('late'));
			progress?.(97);
			unregister?.();
		};
		next.game.init = (_, ctx) => {
			ctx.registerShellBridge?.({ onRestart: restart });
			ctx.registerMetricsProvider?.(() => null);
			ctx.notifyStateChange?.();
			return Promise.resolve();
		};
		const disposeA = mountImperativeGame({
			...options,
			createGame: () => Promise.resolve(old.game)
		});
		await Promise.resolve();
		disposeA();
		expect(oldContext?.signal?.aborted).toBe(true);
		const disposeB = mountImperativeGame({
			...options,
			createGame: () => Promise.resolve(next.game)
		});
		await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
		delayed.resolve();
		await delayed.promise;
		await Promise.resolve();
		expect(registerMetricsProvider).toHaveBeenCalledTimes(2);
		expect(registerShellBridge).toHaveBeenCalledTimes(2);
		expect(release).toHaveBeenCalledTimes(2);
		expect(notifyStateChange).toHaveBeenCalledOnce();
		expect(onProgress).not.toHaveBeenCalled();
		expect(onError).not.toHaveBeenCalled();
		expect(old.counts.start).toBe(0);
		registerShellBridge.mock.calls[1][0].onRestart?.();
		expect(restart).toHaveBeenCalledOnce();
		disposeB();
		expect(release).toHaveBeenCalledTimes(4);
	});
	it('destroys stale A without touching replacement B when createGame resolves out of order', async () => {
		const deferredCreateA = createDeferred<PlayableGame>();
		const fakeA = createFakeGame('game-a');
		const fakeB = createFakeGame('game-b');
		const fakeHost = {} as HTMLElement;
		const readyB = vi.fn();

		const cleanupA = mountImperativeGame({
			host: fakeHost,
			owner: 'guest',
			createGame: () => deferredCreateA.promise
		});

		// Cancel A before createGame resolves, then mount B
		cleanupA();
		const cleanupB = mountImperativeGame({
			host: fakeHost,
			owner: 'user-b',
			createGame: () => Promise.resolve(fakeB.game),
			onReady: readyB
		});

		await vi.waitFor(() => expect(readyB).toHaveBeenCalledOnce());

		// Late resolution of A destroys A cleanly without disturbing B
		deferredCreateA.resolve(fakeA.game);
		await Promise.resolve();
		await Promise.resolve();

		expect(fakeA.counts).toEqual({ init: 0, start: 0, destroy: 1, resize: 0 });
		expect(fakeB.counts).toEqual({ init: 1, start: 1, destroy: 0, resize: 0 });

		cleanupB();
		expect(fakeB.counts.destroy).toBe(1);
	});

	it('destroys stale A cleanly without affecting B when slow init resolves out of order', async () => {
		const deferredInitA = createDeferred<void>();
		const fakeA = createFakeGame('game-a', () => deferredInitA.promise);
		const fakeB = createFakeGame('game-b');
		const fakeHost = {} as HTMLElement;
		const readyB = vi.fn();
		const progressA = vi.fn();

		const cleanupA = mountImperativeGame({
			host: fakeHost,
			owner: null,
			createGame: () => Promise.resolve(fakeA.game),
			onProgress: progressA
		});

		await vi.waitFor(() => expect(fakeA.counts.init).toBe(1));

		// Unmount A while its init() is still awaiting async assets, then mount B
		cleanupA();
		const cleanupB = mountImperativeGame({
			host: fakeHost,
			owner: 'user-b',
			createGame: () => Promise.resolve(fakeB.game),
			onReady: readyB
		});

		await vi.waitFor(() => expect(readyB).toHaveBeenCalledOnce());

		// A finishes initializing after B is already live — must NOT destroy B
		deferredInitA.resolve();
		await Promise.resolve();
		await Promise.resolve();

		expect(fakeA.counts).toEqual({ init: 1, start: 0, destroy: 1, resize: 0 });
		expect(fakeB.counts).toEqual({ init: 1, start: 1, destroy: 0, resize: 0 });
		expect(progressA).not.toHaveBeenCalled();

		cleanupB();
		expect(fakeB.counts.destroy).toBe(1);
	});

	it('disposes partial resources and reports error when init rejects', async () => {
		const fake = createFakeGame('broken-game', (onProgress) => {
			onProgress?.(42.6);
			return Promise.reject(new Error('Asset decode failed'));
		});
		const onProgress = vi.fn();
		const onError = vi.fn();
		const fakeHost = {} as HTMLElement;

		const cleanup = mountImperativeGame({
			host: fakeHost,
			owner: null,
			createGame: () => Promise.resolve(fake.game),
			onProgress,
			onError
		});

		await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
		expect(onProgress).toHaveBeenCalledWith(43);
		expect(fake.counts.destroy).toBe(1);
		expect(fake.counts.start).toBe(0);
		expect((onError.mock.calls[0]?.[0] as Error).message).toBe('Asset decode failed');

		cleanup();
		expect(fake.counts.destroy).toBe(1);
	});

	it('reports a fixed-step callback failure once and disposes the running mount', async () => {
		const fake = createFakeGame('running-game');
		const onReady = vi.fn();
		const onError = vi.fn();
		const loop = new FixedStepAccumulator();
		let runFrame: FrameRequestCallback | undefined;
		const failure = new Error('Injected simulation failure');
		vi.spyOn(fake.game, 'init').mockImplementation((_host, context) => {
			runFrame = guardGameCallback(() => {
				loop.advance(FIXED_DT, () => {
					throw failure;
				});
			}, context.reportFailure);
			return Promise.resolve();
		});
		const cleanup = mountImperativeGame({
			host: {} as HTMLElement,
			owner: null,
			createGame: () => Promise.resolve(fake.game),
			onReady,
			onError
		});
		await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
		runFrame?.(0);
		runFrame?.(1);
		expect(onError).toHaveBeenCalledExactlyOnceWith(failure);
		expect(fake.counts.destroy).toBe(1);
		cleanup();
		expect(fake.counts.destroy).toBe(1);
	});
});
