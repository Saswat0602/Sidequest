<script module lang="ts">
	let perfSessionEnabled = false;
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount, setContext } from 'svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { mountImperativeGame } from '#lib/platform/engine/imperative-lifecycle.js';
	import type {
		ClientGameRuntimeEntry,
		GameRenderMetrics,
		GameShellControlsBridge
	} from '#lib/platform/engine/types.js';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import { observeTouchPointerPresence } from '#lib/platform/input/touch-presence.svelte.js';
	import { getSafeErrorType } from '#lib/platform/observability/error-sanitizer.js';
	import { platformPrefs, toggleScreenShake } from '#lib/platform/preferences.svelte.js';
	import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
	import { reportGameTelemetry } from '#lib/platform/telemetry/game-telemetry.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import GameAccessGate from '#lib/platform/ui/GameAccessGate.svelte';
	import GameCrashFallback from '#lib/platform/ui/GameCrashFallback.svelte';
	import GameShellHeader from '#lib/platform/ui/GameShellHeader.svelte';
	import PerfMonitor from '#lib/platform/ui/PerfMonitor.svelte';

	interface Props {
		game: GameManifest;
		runtime?: ClientGameRuntimeEntry | null;
	}

	let { game, runtime = null }: Props = $props();

	let shellRootEl = $state<HTMLElement | null>(null);
	let metricsProvider = $state<(() => GameRenderMetrics | null) | undefined>(undefined);
	let shellBridge = $state<GameShellControlsBridge | null>(null);
	let bridgeVersion = $state(0);
	let containerEl = $state<HTMLElement | null>(null);
	let loadError = $state<string | null>(null);
	let imperativeLoading = $state(false);
	let imperativeProgressPct = $state<number | null>(null);
	let reloadNonce = $state(0);
	let showPerf = $state(false);
	let showControls = $state(false);
	let isFullscreen = $state(false);
	let audioMutedFallback = $state(platformAudio.muted);
	let mountStartedAtMs = 0;
	let loadLatencyReported = false;

	const activeRuntime = $derived(runtime ?? getClientGameRuntime(game.slug));

	function reportLoadLatencyOnce(slug: string): void {
		if (loadLatencyReported || mountStartedAtMs <= 0) return;
		loadLatencyReported = true;
		reportGameTelemetry({
			gameSlug: slug,
			event: 'game_load_ms',
			durationMs: performance.now() - mountStartedAtMs
		});
	}

	const canPause = $derived.by(() => {
		void bridgeVersion;
		return shellBridge?.canPause?.() ?? false;
	});
	const isPaused = $derived.by(() => {
		void bridgeVersion;
		return shellBridge?.isPaused?.() ?? false;
	});
	const canRestart = $derived.by(() => {
		void bridgeVersion;
		return shellBridge?.canRestart?.() ?? false;
	});
	const isMuted = $derived.by(() => {
		void bridgeVersion;
		return shellBridge?.isMuted ? shellBridge.isMuted() : audioMutedFallback;
	});
	const isFillLayout = $derived(game.viewportMode === 'fill');

	function notifyShellChange(): void {
		bridgeVersion += 1;
	}

	function registerMetricsProvider(provider: () => GameRenderMetrics | null): void {
		metricsProvider = provider;
	}

	function registerShellBridge(bridge: GameShellControlsBridge): () => void {
		shellBridge = bridge;
		bridgeVersion += 1;
		reportLoadLatencyOnce(game.slug);
		return () => {
			if (shellBridge === bridge) {
				shellBridge = null;
				bridgeVersion += 1;
			}
		};
	}

	setContext('sidequest:registerMetrics', registerMetricsProvider);
	setContext('sidequest:shellBridge', registerShellBridge);

	function handleMuteAction(): void {
		platformAudio.unlock();
		if (shellBridge?.onMuteToggle) {
			shellBridge.onMuteToggle();
			audioMutedFallback = shellBridge.isMuted ? shellBridge.isMuted() : platformAudio.muted;
		} else {
			platformAudio.setMuted(!platformAudio.muted);
			audioMutedFallback = platformAudio.muted;
		}
		bridgeVersion += 1;
	}

	function handlePauseAction(): void {
		if (!(shellBridge?.canPause?.() ?? false) || !shellBridge?.onPauseToggle) return;
		shellBridge.onPauseToggle();
		bridgeVersion += 1;
	}

	function handleRestartAction(): void {
		if (!(shellBridge?.canRestart?.() ?? false) || !shellBridge?.onRestart) return;
		showControls = false;
		shellBridge.onRestart();
		bridgeVersion += 1;
	}

	async function handleFullscreenAction(): Promise<void> {
		if (typeof document === 'undefined') return;
		try {
			if (document.fullscreenElement) {
				await document.exitFullscreen();
			} else if (shellRootEl && typeof shellRootEl.requestFullscreen === 'function') {
				await shellRootEl.requestFullscreen();
			}
		} catch {
			// Ignore browser fullscreen permission errors in automated or embedded contexts
		}
	}

	function isTypingTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
	}

	function handleShellKeyDown(event: KeyboardEvent): void {
		if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
		if (isTypingTarget(event.target)) return;

		if (event.code === 'Escape' && showControls) {
			showControls = false;
			return;
		}

		if (event.code === 'KeyF') {
			event.preventDefault();
			void handleFullscreenAction();
			return;
		}

		if (event.code === 'KeyM' && !shellBridge?.handlesOwnShortcuts?.mute) {
			handleMuteAction();
			return;
		}

		if (event.code === 'KeyR' && !shellBridge?.handlesOwnShortcuts?.restart) {
			handleRestartAction();
			return;
		}

		if (event.code === 'KeyP' && !shellBridge?.handlesOwnShortcuts?.pause) {
			handlePauseAction();
		}
	}

	onMount(() => {
		const slug = game.slug;
		mountStartedAtMs = performance.now();
		loadLatencyReported = false;
		reportGameTelemetry({ gameSlug: slug, event: 'game_start' });
		if (new URLSearchParams(window.location.search).get('perf') === '1') {
			perfSessionEnabled = true;
		}
		showPerf = perfSessionEnabled;
		audioMutedFallback = platformAudio.muted;
		void platformAudio.preloadForGame(slug);

		const handleUnlock = (): void => {
			platformAudio.unlock();
		};
		const handleFullscreenChange = (): void => {
			isFullscreen = Boolean(document.fullscreenElement);
		};
		const handleVisibilityChange = (): void => {
			platformAudio.setHiddenSilenced(document.hidden);
		};

		platformAudio.setHiddenSilenced(document.hidden);
		const unsubscribeAudio = platformAudio.subscribe((prefs) => {
			audioMutedFallback = prefs.muted;
		});
		const unsubscribeTouch = observeTouchPointerPresence();
		window.addEventListener('pointerdown', handleUnlock, { passive: true });
		window.addEventListener('keydown', handleUnlock, { passive: true });
		window.addEventListener('keydown', handleShellKeyDown);
		document.addEventListener('fullscreenchange', handleFullscreenChange);
		document.addEventListener('visibilitychange', handleVisibilityChange);

		return () => {
			unsubscribeAudio();
			unsubscribeTouch();
			window.removeEventListener('pointerdown', handleUnlock);
			window.removeEventListener('keydown', handleUnlock);
			window.removeEventListener('keydown', handleShellKeyDown);
			document.removeEventListener('fullscreenchange', handleFullscreenChange);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			platformAudio.setHiddenSilenced(false);
			platformAudio.releaseGame(slug);
		};
	});

	$effect(() => {
		const host = containerEl;
		const entry = activeRuntime;
		const owner = authState.user?.id ?? null;
		const slug = game.slug;
		void reloadNonce;
		if (!host || !entry || entry.kind !== 'imperative') {
			imperativeLoading = false;
			imperativeProgressPct = null;
			return;
		}

		loadError = null;
		imperativeLoading = true;
		imperativeProgressPct = 0;

		const cleanup = mountImperativeGame({
			host,
			owner,
			createGame: entry.createGame,
			registerMetricsProvider,
			registerShellBridge,
			notifyStateChange: notifyShellChange,
			onProgress: (pct) => {
				imperativeProgressPct = pct;
			},
			onReady: () => {
				imperativeProgressPct = 100;
				imperativeLoading = false;
				reportLoadLatencyOnce(slug);
			},
			onError: (err) => {
				imperativeLoading = false;
				imperativeProgressPct = null;
				loadError = err instanceof Error ? err.message : 'Unable to launch game.';
				reportGameTelemetry({
					gameSlug: slug,
					event: 'game_crash',
					errorType: getSafeErrorType(err)
				});
			}
		});

		return () => {
			cleanup();
			imperativeLoading = false;
			imperativeProgressPct = null;
			metricsProvider = undefined;
			shellBridge = null;
		};
	});
</script>

<GameAccessGate {game}>
	<div
		bind:this={shellRootEl}
		data-testid="game-shell"
		class={isFillLayout
			? 'flex h-dvh w-dvw flex-col overflow-hidden bg-[var(--ka-canvas)] text-[var(--ka-ink)]'
			: 'flex min-h-dvh w-full flex-col overflow-x-hidden bg-[var(--ka-canvas)] text-[var(--ka-ink)]'}
	>
		<!-- Unified Multi-Game Shell Top Bar -->
		<GameShellHeader
			{game}
			{canPause}
			{isPaused}
			{canRestart}
			{isMuted}
			themeMode={themeState.mode}
			{isFullscreen}
			{showControls}
			screenShake={platformPrefs.screenShake}
			onToggleControls={() => {
				showControls = !showControls;
			}}
			onCloseControls={() => {
				showControls = false;
			}}
			onPause={handlePauseAction}
			onRestart={handleRestartAction}
			onMute={handleMuteAction}
			onToggleTheme={toggleThemeMode}
			onFullscreen={() => {
				void handleFullscreenAction();
			}}
			onToggleScreenShake={toggleScreenShake}
		/>

		<!-- Isolated Game Runtime Viewport -->
		<div
			class={isFillLayout
				? 'relative min-h-0 w-full flex-1 overflow-hidden'
				: 'relative w-full flex-1'}
		>
			{#key `${authState.user?.id ?? 'guest'}:${reloadNonce}`}
				{#if activeRuntime?.kind === 'svelte'}
					{#await activeRuntime.loadComponent()}
						<div
							data-testid="game-loading-state"
							class="flex h-full min-h-[60vh] w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] text-xs font-semibold tracking-wider text-[var(--ka-ink-secondary)] uppercase"
						>
							<span>Loading {game.title}...</span>
							<div
								aria-hidden="true"
								class="h-1 w-40 overflow-hidden rounded-full bg-[var(--ka-subtle)]"
							>
								<div
									class="h-full w-1/2 animate-pulse rounded-full"
									style={`background-color: ${game.theme.accent};`}
								></div>
							</div>
						</div>
					{:then loaded}
						{@const GameComponent = loaded.default}
						<svelte:boundary
							onerror={(err) => {
								reportGameTelemetry({
									gameSlug: game.slug,
									event: 'game_crash',
									errorType: getSafeErrorType(err)
								});
							}}
						>
							<GameComponent owner={authState.user?.id ?? null} />
							{#snippet failed(err, reset)}
								<GameCrashFallback
									message={`${game.title} encountered a runtime error (${getSafeErrorType(err)}).`}
									retryLabel="Reload Game"
									onRetry={reset}
								/>
							{/snippet}
						</svelte:boundary>
					{:catch err}
						<GameCrashFallback
							message={err instanceof Error ? err.message : 'Unable to load game module.'}
							retryLabel="Retry Launch"
							onRetry={() => {
								reloadNonce += 1;
							}}
						/>
					{/await}
				{:else if activeRuntime?.kind === 'imperative'}
					<div class="relative h-full min-h-[60vh] w-full overflow-hidden">
						<div bind:this={containerEl} class="h-full w-full"></div>
						{#if imperativeLoading}
							<div
								data-testid="game-preload-progress"
								class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)]/95 p-6 text-center text-[var(--ka-ink)]"
							>
								<p
									class="text-xs font-semibold tracking-wider text-[var(--ka-ink-secondary)] uppercase"
								>
									Loading {game.title}{imperativeProgressPct !== null
										? ` · ${imperativeProgressPct}%`
										: '...'}
								</p>
								<div
									role="progressbar"
									aria-label={`Loading ${game.title}`}
									aria-valuemin={0}
									aria-valuemax={100}
									aria-valuenow={imperativeProgressPct ?? 0}
									class="h-1.5 w-48 overflow-hidden rounded-full bg-[var(--ka-subtle)]"
								>
									<div
										class="h-full transition-[width] duration-150"
										style={`width: ${imperativeProgressPct ?? 0}%; background-color: ${game.theme.accent};`}
									></div>
								</div>
							</div>
						{:else if loadError}
							<GameCrashFallback
								overlay
								message={loadError}
								retryLabel="Retry Launch"
								onRetry={() => {
									reloadNonce += 1;
								}}
							/>
						{/if}
					</div>
				{:else}
					<div
						class="flex h-full min-h-[60vh] w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] p-6 text-center text-sm text-[var(--ka-ink-secondary)]"
					>
						<p>Game runtime "{game.slug}" is not registered yet.</p>
						<a
							href={resolve('/')}
							class="inline-flex min-h-9 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
						>
							Back to Hub
						</a>
					</div>
				{/if}
				{#if showPerf}
					<PerfMonitor enabled={showPerf} getMetrics={metricsProvider} />
				{/if}
			{/key}
		</div>
	</div>
</GameAccessGate>
