import { beforeEach, describe, expect, it, vi } from 'vitest';

const pixi = vi.hoisted(() => ({
	initialize: vi.fn<() => Promise<void>>(),
	clearPools: vi.fn(),
	detachEvents: vi.fn(),
	ticker: { autoStart: true, start: vi.fn(), stop: vi.fn() },
	shared: { autoStart: true, stop: vi.fn() }
}));

vi.mock('pixi.js/unsafe-eval', () => ({}));
vi.mock('pixi.js', () => ({
	Application: class {
		readonly stage = { destroy: vi.fn() };
		renderer?: { events: { setTargetElement: typeof pixi.detachEvents } };
		readonly init = vi.fn(async () => {
			await pixi.initialize();
			this.renderer = { events: { setTargetElement: pixi.detachEvents } };
		});
		readonly destroy = vi.fn();
	},
	GlobalResourceRegistry: { release: pixi.clearPools },
	Ticker: { system: pixi.ticker, shared: pixi.shared }
}));

import { PixiHost } from '#lib/platform/engine/pixi-host.js';

beforeEach(() => {
	vi.clearAllMocks();
	pixi.initialize.mockReset().mockResolvedValue(undefined);
});

describe('shared Pixi host', () => {
	it('keeps the replacement scheduler running when a cancelled initialization settles late', async () => {
		const pending = Promise.withResolvers<void>();
		pixi.initialize.mockReturnValueOnce(pending.promise);
		const abandoned = new PixiHost();
		const replacement = new PixiHost();
		const destroyAbandoned = vi.spyOn(abandoned.app, 'destroy');
		const finished = abandoned.init({});
		try {
			abandoned.dispose();
			expect(abandoned.signal.aborted).toBe(true);
			expect(destroyAbandoned).not.toHaveBeenCalled();
			await expect(replacement.init({})).resolves.toBe(true);
			replacement.setTickerActive(true);
			const stops = pixi.ticker.stop.mock.calls.length;
			pending.resolve();

			await expect(finished).resolves.toBe(false);
			expect(destroyAbandoned).toHaveBeenCalledOnce();
			expect(pixi.ticker.start).toHaveBeenCalledOnce();
			expect(pixi.ticker.stop).toHaveBeenCalledTimes(stops);
			expect(pixi.clearPools).not.toHaveBeenCalled();
		} finally {
			pending.resolve();
			await finished;
			abandoned.dispose();
			replacement.dispose();
		}
		expect(pixi.clearPools).toHaveBeenCalledOnce();
	});

	it('keeps global resources available to an initializing mount and stops the idle ticker', async () => {
		const resources = vi.fn();
		const old = new PixiHost(resources);
		const next = new PixiHost();
		const pending = Promise.withResolvers<void>();
		try {
			await old.init({});
			expect(pixi.ticker.autoStart).toBe(false);
			expect(pixi.shared.autoStart).toBe(false);
			expect(pixi.ticker.start).not.toHaveBeenCalled();
			old.setTickerActive(true);
			pixi.initialize.mockReturnValueOnce(pending.promise);
			const finished = next.init({});
			old.dispose();
			expect(resources).toHaveBeenCalledOnce();
			expect(pixi.clearPools).not.toHaveBeenCalled();
			expect(pixi.ticker.stop).toHaveBeenCalledTimes(2);
			pending.resolve();
			await expect(finished).resolves.toBe(true);
		} finally {
			pending.resolve();
			old.dispose();
			next.dispose();
		}
		expect(pixi.clearPools).toHaveBeenCalledOnce();
	});

	it('keeps the shared scheduler active until the last playing mount pauses', async () => {
		const first = new PixiHost();
		const second = new PixiHost();
		try {
			await Promise.all([first.init({}), second.init({})]);
			first.setTickerActive(true);
			second.setTickerActive(true);
			expect(pixi.ticker.start).toHaveBeenCalledOnce();
			const stops = pixi.ticker.stop.mock.calls.length;
			first.dispose();
			expect(pixi.ticker.stop).toHaveBeenCalledTimes(stops);
			second.setTickerActive(false);
			expect(pixi.ticker.stop).toHaveBeenCalledTimes(stops + 1);
			expect(pixi.clearPools).not.toHaveBeenCalled();
		} finally {
			first.dispose();
			second.dispose();
		}
		expect(pixi.clearPools).toHaveBeenCalledOnce();
	});

	it('disables Pixi input and releases the final lease when initialization fails', async () => {
		const failure = new Error('Injected Pixi initialization failure');
		const first = new PixiHost();
		const init = vi.spyOn(first.app, 'init');
		try {
			await first.init({});
			expect(init).toHaveBeenCalledWith({
				autoStart: false,
				sharedTicker: false,
				eventMode: 'none',
				eventFeatures: { move: false, globalMove: false, click: false, wheel: false }
			});
			expect(pixi.detachEvents).toHaveBeenCalledExactlyOnceWith(null);
		} finally {
			first.dispose();
		}
		pixi.clearPools.mockClear();
		pixi.initialize.mockRejectedValueOnce(failure);
		const failing = new PixiHost();
		const destroyStage = vi.spyOn(failing.app.stage, 'destroy');
		const destroyApp = vi.spyOn(failing.app, 'destroy');
		await expect(failing.init({})).rejects.toThrow(failure);
		failing.dispose();
		expect(destroyStage).toHaveBeenCalledOnce();
		expect(destroyApp).not.toHaveBeenCalled();
		expect(pixi.clearPools).toHaveBeenCalledOnce();
	});
});
