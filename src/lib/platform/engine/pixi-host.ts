import { trackContext, changeResource } from '#lib/platform/engine/runtime-resources.js';
import 'pixi.js/unsafe-eval';
import { Application, GlobalResourceRegistry, Ticker, type ApplicationOptions } from 'pixi.js';

let mountedApps = 0;
let playingApps = 0;

/** Owns one Pixi app while its renderer initializes and through the scene's teardown. */
export class PixiHost {
	readonly app = new Application();
	private readonly cancellation = new AbortController();
	readonly signal = this.cancellation.signal;
	private initializing = false;
	private ownsLease = false;
	private playing = false;
	private initialized = false;

	constructor(private readonly disposeSceneResources?: () => void) {}

	async init(options: Partial<ApplicationOptions>): Promise<boolean> {
		if (this.signal.aborted) return false;
		if (this.ownsLease) throw new Error('The Pixi host is already initialized.');
		this.initializing = true;
		this.ownsLease = true;
		mountedApps += 1;
		if (mountedApps === 1) {
			Ticker.system.autoStart = false;
			Ticker.shared.autoStart = false;
			Ticker.system.stop();
			Ticker.shared.stop();
		}

		try {
			await this.app.init({
				...options,
				autoStart: false,
				sharedTicker: false,
				eventMode: 'none',
				eventFeatures: { move: false, globalMove: false, click: false, wheel: false }
			});
			this.initialized = true;
			changeResource('renderers', 1);
			if ('gl' in this.app.renderer) trackContext(this.app.renderer.gl);
			if (!this.signal.aborted) {
				// Pixi accepts null to remove DOM event bindings. Its v8 declaration omits null.
				const events = this.app.renderer.events as
					{ setTargetElement(element: HTMLElement | null): void } | undefined;
				events?.setTargetElement(null);
			}
		} catch (error: unknown) {
			if (!this.signal.aborted) {
				this.dispose();
				throw error;
			}
		} finally {
			this.initializing = false;
			if (this.signal.aborted) this.destroyApp();
		}
		return !this.signal.aborted;
	}

	setTickerActive(active: boolean): void {
		if (active === this.playing) return;
		if (active && (this.signal.aborted || !this.ownsLease || this.initializing)) return;
		this.playing = active;
		playingApps += active ? 1 : -1;
		if (active && playingApps === 1) Ticker.system.start();
		if (!active && playingApps === 0) Ticker.system.stop();
	}

	dispose(): void {
		if (this.signal.aborted) return;
		this.cancellation.abort();
		this.setTickerActive(false);
		if (!this.initializing) this.destroyApp();
	}

	private destroyApp(): void {
		const destroyChildren = { children: true, context: true };
		const owned = this.ownsLease;
		this.ownsLease = false;
		try {
			if (this.app.renderer) {
				this.app.destroy({ removeView: true }, destroyChildren);
				if (this.initialized) changeResource('renderers', -1);
			} else this.app.stage.destroy(destroyChildren);
		} finally {
			try {
				this.disposeSceneResources?.();
			} finally {
				if (owned) {
					mountedApps -= 1;
					if (mountedApps === 0) GlobalResourceRegistry.release();
				}
			}
		}
	}
}
