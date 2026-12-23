import { changeResource } from '#lib/platform/engine/runtime-resources.js';
import type {
	GameRenderMetrics,
	GameShellControlsBridge,
	PlayableGame
} from '#lib/platform/engine/types.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';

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
		if (observer) {
			observer.disconnect();
			changeResource('observers', -1);
		}
		observer = null;
		if (ownedInstance) {
			const target = ownedInstance;
			ownedInstance = null;
			target.destroy();
		}
	};

	const fail = (error: unknown): void => {
		if (cancelled) return;
		cancelled = true;
		try {
			disposeOwned();
		} catch {
			// Keep the original failure available if a partial runtime also throws during disposal.
		}
		options.onError?.(error);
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
					notifyStateChange: options.notifyStateChange,
					reportFailure: fail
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
				observer = new ResizeObserver(
					guardGameCallback((entries: ResizeObserverEntry[]) => {
						const rect = entries[0]?.contentRect;
						if (rect && !cancelled && ownedInstance === instance) {
							instance.resize(rect.width, rect.height);
						}
					}, fail)
				);
				changeResource('observers', 1);
				observer.observe(options.host);
			}

			instance.start();
			if (!cancelled) options.onReady?.();
		} catch (err: unknown) {
			fail(err);
		}
	})();

	return () => {
		cancelled = true;
		disposeOwned();
	};
}
