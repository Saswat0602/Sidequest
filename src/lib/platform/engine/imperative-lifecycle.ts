import { changeResource } from '#lib/platform/engine/runtime-resources.js';
import type { PlayableGame } from './types.js';
import { mountPublications, type ShellPublications } from './mount-publications.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';

export interface ImperativeMountOptions extends ShellPublications {
	readonly host: HTMLElement;
	readonly owner: string | null;
	readonly createGame: () => Promise<PlayableGame>;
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
	const publications = mountPublications(options);
	const { signal } = publications;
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
		if (signal.aborted) return;
		publications.dispose();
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
			if (signal.aborted) {
				instance.destroy();
				return;
			}
			ownedInstance = instance;

			await instance.init(
				options.host,
				{
					owner: options.owner,
					signal,
					registerMetricsProvider: publications.registerMetricsProvider,
					registerShellBridge: publications.registerShellBridge,
					notifyStateChange: publications.notifyStateChange,
					reportFailure: fail
				},
				(pct) => {
					if (!signal.aborted && Number.isFinite(pct)) {
						options.onProgress?.(Math.max(0, Math.min(100, Math.round(pct))));
					}
				}
			);

			if (signal.aborted) {
				disposeOwned();
				return;
			}

			if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
				const onDisplayChange = guardGameCallback(() => {
					if (signal.aborted) return;
					watchResolution();
					instance.resize(options.host.clientWidth, options.host.clientHeight);
				}, fail);
				function watchResolution() {
					window
						.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
						.addEventListener('change', onDisplayChange, { once: true, signal });
				}
				watchResolution();
			}

			if (typeof ResizeObserver !== 'undefined') {
				observer = new ResizeObserver(
					guardGameCallback((entries: ResizeObserverEntry[]) => {
						const rect = entries[0]?.contentRect;
						if (rect && !signal.aborted && ownedInstance === instance) {
							instance.resize(rect.width, rect.height);
						}
					}, fail)
				);
				changeResource('observers', 1);
				observer.observe(options.host);
			}

			instance.start();
			if (!signal.aborted) options.onReady?.();
		} catch (err: unknown) {
			fail(err);
		}
	})();

	return () => {
		publications.dispose();
		disposeOwned();
	};
}
