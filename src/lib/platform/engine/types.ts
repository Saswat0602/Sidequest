import type { Component } from 'svelte';
import type { RuntimeFailureHandler } from '#lib/platform/engine/runtime-recovery.js';
import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import type { StorageLike } from '#lib/platform/storage/json-storage.js';

export interface GameRenderMetrics {
	readonly drawCalls: number;
	readonly geometries: number;
	readonly textures: number;
}

export interface GameControlBinding {
	readonly keys: readonly string[];
	readonly action: string;
}

export interface GameShellControlsBridge {
	readonly canPause?: () => boolean;
	readonly isPaused?: () => boolean;
	readonly canRestart?: () => boolean;
	readonly isMuted?: () => boolean;
	readonly handlesOwnShortcuts?: {
		readonly pause?: boolean;
		readonly restart?: boolean;
		readonly mute?: boolean;
	};
	readonly onPauseToggle?: () => void;
	readonly onRestart?: () => void;
	readonly onMuteToggle?: () => void;
}

export interface GameShellContext {
	readonly signal?: AbortSignal;
	readonly owner: string | null;
	readonly registerMetricsProvider?: (provider: () => GameRenderMetrics | null) => void;
	readonly registerShellBridge?: (bridge: GameShellControlsBridge) => () => void;
	readonly notifyStateChange?: () => void;
	readonly reportFailure?: RuntimeFailureHandler;
}

/**
 * Standard imperative client lifecycle contract for canvas/WASM games mounted inside GameShell.
 */
export interface PlayableGame {
	readonly slug: string;
	init(
		container: HTMLElement,
		ctx: GameShellContext,
		onProgress?: (pct: number) => void
	): Promise<void>;
	start(): void;
	pause(): void;
	resume(): void;
	restart(): void;
	resize(width: number, height: number): void;
	destroy(): void;
}

export interface ClientGuestSyncOptions {
	readonly isCurrent: () => boolean;
	readonly storage?: StorageLike | null;
}

export type ClientGameRuntimeEntry =
	| {
			readonly slug: string;
			readonly kind: 'svelte';
			readonly loadComponent: () => Promise<{ default: Component<{ owner: string | null }> }>;
			readonly loadMetrics?: (
				ownerId: string | null,
				storage?: StorageLike | null
			) => Promise<UnifiedGameMetrics>;
			readonly syncGuestState?: (
				userId: string,
				options: ClientGuestSyncOptions
			) => Promise<boolean>;
	  }
	| {
			readonly slug: string;
			readonly kind: 'imperative';
			readonly createGame: () => Promise<PlayableGame>;
			readonly loadMetrics?: (
				ownerId: string | null,
				storage?: StorageLike | null
			) => Promise<UnifiedGameMetrics>;
			readonly syncGuestState?: (
				userId: string,
				options: ClientGuestSyncOptions
			) => Promise<boolean>;
	  };
