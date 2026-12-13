import type {
	GameRenderMetrics,
	GameShellControlsBridge,
	PlayableGame
} from '#lib/platform/engine/types.js';

export interface ImperativeMountOptions {
	readonly host: HTMLElement;
	readonly owner: string | null;
	readonly createGame: () => Promise<PlayableGame>;
	readonly registerMetricsProvider?: (provider: () => GameRenderMetrics | null) => void;
	readonly registerShellBridge?: (bridge: GameShellControlsBridge) => () => void;
	readonly notifyStateChange?: () => void;
	readonly onProgress?: (pct: number) => void;
	readonly onReady?: () => void;
	readonly onError?: (err: unknown) => void;
}

/**
 * Mounts an imperative PlayableGame with strict per-mount ownership so cancelled
 * or out-of-order resolves/rejections dispose only their own instance and never
 * interfere with replacement mounts.
 */
export function mountImperativeGame(options: ImperativeMountOptions): () => void {
	let cancelled = false;
	let ownedInstance: PlayableGame | null = null;
	let observer: ResizeObserver | null = null;

	const disposeOwned = (): void => {
		observer?.disconnect();
		observer = null;
		if (ownedInstance) {
			const target = ownedInstance;
			ownedInstance = null;
			target.destroy();
		}
	};

	void (async () => {
		try {
			const instance = await options.createGame();
			if (cancelled) {
				instance.destroy();
				return;
			}
			ownedInstance = instance;

			await instance.init(
				options.host,
				{
					owner: options.owner,
					registerMetricsProvider: options.registerMetricsProvider,
					registerShellBridge: options.registerShellBridge,
					notifyStateChange: options.notifyStateChange
				},
				(pct) => {
					if (!cancelled && Number.isFinite(pct)) {
						options.onProgress?.(Math.max(0, Math.min(100, Math.round(pct))));
					}
				}
			);

			if (cancelled) {
				disposeOwned();
				return;
			}

			if (typeof ResizeObserver !== 'undefined') {
				observer = new ResizeObserver((entries) => {
					const rect = entries[0]?.contentRect;
					if (rect && !cancelled && ownedInstance === instance) {
						instance.resize(rect.width, rect.height);
					}
				});
				observer.observe(options.host);
			}

			instance.start();
			options.onReady?.();
		} catch (err: unknown) {
			disposeOwned();
			if (!cancelled) {
				options.onError?.(err);
			}
		}
	})();

	return () => {
		cancelled = true;
		disposeOwned();
	};
}
