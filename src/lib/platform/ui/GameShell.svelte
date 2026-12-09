<script lang="ts">
	import { onDestroy, onMount, setContext } from 'svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type {
		ClientGameRuntimeEntry,
		GameRenderMetrics,
		PlayableGame
	} from '#lib/platform/engine/types.js';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
	import GameAccessGate from '#lib/platform/ui/GameAccessGate.svelte';
	import PerfMonitor from '#lib/platform/ui/PerfMonitor.svelte';

	interface Props {
		game: GameManifest;
		runtime?: ClientGameRuntimeEntry | null;
	}

	let { game, runtime = getClientGameRuntime(game.slug) }: Props = $props();

	let metricsProvider = $state<(() => GameRenderMetrics | null) | undefined>(undefined);
	let containerEl = $state<HTMLElement | null>(null);
	let imperativeInstance: PlayableGame | null = null;
	let loadError = $state<string | null>(null);
	let showPerf = $state(false);

	onMount(() => {
		showPerf = new URLSearchParams(window.location.search).get('perf') === '1';
		void platformAudio.preloadForGame(game.slug);
		const handleUnlock = (): void => {
			platformAudio.unlock();
		};
		window.addEventListener('pointerdown', handleUnlock, { passive: true });
		window.addEventListener('keydown', handleUnlock, { passive: true });
		return () => {
			window.removeEventListener('pointerdown', handleUnlock);
			window.removeEventListener('keydown', handleUnlock);
		};
	});

	function registerMetricsProvider(provider: () => GameRenderMetrics | null): void {
		metricsProvider = provider;
	}

	setContext('sidequest:registerMetrics', registerMetricsProvider);

	function cleanupImperative(): void {
		if (imperativeInstance) {
			imperativeInstance.destroy();
			imperativeInstance = null;
		}
	}

	$effect(() => {
		const host = containerEl;
		const entry = runtime;
		const owner = authState.user?.id ?? null;
		if (!host || !entry || entry.kind !== 'imperative') return;

		let cancelled = false;
		let observer: ResizeObserver | null = null;
		loadError = null;

		void entry
			.createGame()
			.then(async (instance) => {
				if (cancelled) {
					instance.destroy();
					return;
				}
				imperativeInstance = instance;
				await instance.init(host, { owner, registerMetricsProvider });
				if (cancelled) {
					cleanupImperative();
					return;
				}
				if (typeof ResizeObserver !== 'undefined') {
					observer = new ResizeObserver((entries) => {
						const rect = entries[0]?.contentRect;
						if (rect) instance.resize(rect.width, rect.height);
					});
					observer.observe(host);
				}
				instance.start();
			})
			.catch((err: unknown) => {
				if (!cancelled) {
					loadError = err instanceof Error ? err.message : 'Unable to launch game.';
				}
			});

		return () => {
			cancelled = true;
			observer?.disconnect();
			observer = null;
			cleanupImperative();
			metricsProvider = undefined;
		};
	});

	onDestroy(() => {
		cleanupImperative();
		platformAudio.releaseGame(game.slug);
	});
</script>

<GameAccessGate {game}>
	{#key authState.user?.id}
		{#if runtime?.kind === 'svelte'}
			{#await runtime.loadComponent()}
				<div
					class="flex min-h-dvh w-full items-center justify-center bg-[var(--ka-canvas)] text-xs font-semibold tracking-wider text-[var(--ka-ink-secondary)] uppercase"
				>
					Loading {game.title}...
				</div>
			{:then loaded}
				{@const GameComponent = loaded.default}
				<GameComponent owner={authState.user?.id ?? null} />
			{:catch err}
				<div
					role="alert"
					class="flex min-h-dvh w-full items-center justify-center bg-[var(--ka-canvas)] p-6 text-center text-sm text-[var(--ka-ink)]"
				>
					{err instanceof Error ? err.message : 'Unable to load game module.'}
				</div>
			{/await}
		{:else if runtime?.kind === 'imperative'}
			<div class="relative h-dvh w-dvw overflow-hidden">
				<div bind:this={containerEl} class="h-full w-full"></div>
				{#if loadError}
					<div
						role="alert"
						class="absolute inset-0 flex items-center justify-center bg-[var(--ka-canvas)]/90 p-6 text-sm text-[var(--ka-ink)]"
					>
						{loadError}
					</div>
				{/if}
			</div>
		{:else}
			<div
				class="flex min-h-dvh w-full items-center justify-center bg-[var(--ka-canvas)] p-6 text-sm text-[var(--ka-ink-secondary)]"
			>
				Game runtime "{game.slug}" is not registered yet.
			</div>
		{/if}
		<PerfMonitor enabled={showPerf} getMetrics={metricsProvider} />
	{/key}
</GameAccessGate>
