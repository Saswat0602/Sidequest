import type { GameRenderMetrics, GameShellControlsBridge } from './types.js';

type Release = () => void;
export interface ShellPublications {
	readonly registerMetricsProvider?: (provider: () => GameRenderMetrics | null) => Release | void;
	readonly registerShellBridge?: (bridge: GameShellControlsBridge) => Release;
	readonly notifyStateChange?: () => void;
}

function scopedRegistration<T>(signal: AbortSignal, publish?: (value: T) => Release | void) {
	let current: Release | undefined;
	signal.addEventListener('abort', () => current?.(), { once: true });
	return (value: T): Release => {
		if (signal.aborted || !publish) return () => {};
		current?.();
		const unregister = publish(value);
		const release = () => {
			if (current !== release) return;
			current = undefined;
			unregister?.();
		};
		current = release;
		if (signal.aborted) release();
		return release;
	};
}

export function mountPublications(shell: ShellPublications) {
	const controller = new AbortController();
	const { signal } = controller;
	return {
		signal,
		dispose: () => controller.abort(),
		registerMetricsProvider: scopedRegistration(signal, shell.registerMetricsProvider),
		registerShellBridge: scopedRegistration(signal, shell.registerShellBridge),
		notifyStateChange: () => {
			if (!signal.aborted) shell.notifyStateChange?.();
		}
	};
}
