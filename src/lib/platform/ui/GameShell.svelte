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
	import KeycapBadges from '#lib/platform/ui/KeycapBadges.svelte';
	import PerfMonitor from '#lib/platform/ui/PerfMonitor.svelte';

	interface Props {
		game: GameManifest;
		runtime?: ClientGameRuntimeEntry | null;
	}

	let { game, runtime = null }: Props = $props();

	let shellRootEl = $state<HTMLElement | null>(null);
	let metricsProvider = $state<(() => GameRenderMetrics | null) | undefined>(undefined);
	let shellBridge = $state<GameShellControlsBridge | null>(null);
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

	const canPause = $derived(shellBridge?.canPause?.() ?? false);
	const isPaused = $derived(shellBridge?.isPaused?.() ?? false);
	const canRestart = $derived(shellBridge?.canRestart?.() ?? false);
	const isMuted = $derived(shellBridge?.isMuted ? shellBridge.isMuted() : audioMutedFallback);
	const isFillLayout = $derived(game.viewportMode === 'fill');

	function registerMetricsProvider(provider: () => GameRenderMetrics | null): void {
		metricsProvider = provider;
	}

	function registerShellBridge(bridge: GameShellControlsBridge): () => void {
		shellBridge = bridge;
		reportLoadLatencyOnce(game.slug);
		return () => {
			if (shellBridge === bridge) {
				shellBridge = null;
			}
		};
	}

	setContext('sidequest:registerMetrics', registerMetricsProvider);
	setContext('sidequest:shellBridge', registerShellBridge);

	function blurAfterClick(event: MouseEvent): void {
		if (event.currentTarget instanceof HTMLButtonElement) {
			event.currentTarget.blur();
		}
	}

	function handleMuteAction(): void {
		platformAudio.unlock();
		if (shellBridge?.onMuteToggle) {
			shellBridge.onMuteToggle();
			audioMutedFallback = shellBridge.isMuted ? shellBridge.isMuted() : platformAudio.muted;
		} else {
			platformAudio.setMuted(!platformAudio.muted);
			audioMutedFallback = platformAudio.muted;
		}
	}

	function handlePauseAction(): void {
		if (!canPause || !shellBridge?.onPauseToggle) return;
		shellBridge.onPauseToggle();
	}

	function handleRestartAction(): void {
		if (!canRestart || !shellBridge?.onRestart) return;
		showControls = false;
		shellBridge.onRestart();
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

		if (event.code === 'KeyR' && canRestart && !shellBridge?.handlesOwnShortcuts?.restart) {
			handleRestartAction();
			return;
		}

		if (event.code === 'KeyP' && canPause && !shellBridge?.handlesOwnShortcuts?.pause) {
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
		<header
			data-testid="game-shell-bar"
			class="relative z-30 shrink-0 border-b border-[var(--ka-border)] bg-[var(--ka-surface)]/95 backdrop-blur-md"
		>
			<div
				class="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6"
			>
				<div class="flex min-w-0 items-center gap-2 sm:gap-3">
					<a
						href={resolve('/')}
						data-testid="shell-hub-link"
						aria-label="Game Library"
						class="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
					>
						<span aria-hidden="true">←</span>
						<span class="hidden sm:inline">Game Library</span>
						<span class="sm:hidden">Hub</span>
					</a>

					<div class="flex min-w-0 items-center gap-2">
						<span
							class="h-2.5 w-1 shrink-0 rounded-xs"
							style={`background-color: ${game.theme.accent};`}
							aria-hidden="true"
						></span>
						<span class="truncate text-xs font-bold tracking-wide text-[var(--ka-ink)] sm:text-sm">
							{game.title}
						</span>
						<span
							class="hidden rounded border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--ka-ink-muted)] uppercase md:inline-block"
						>
							{game.inputSupport.badge}
						</span>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-1.5">
					<button
						type="button"
						data-testid="shell-controls-btn"
						aria-expanded={showControls}
						aria-label="Controls and display options"
						onclick={(e) => {
							blurAfterClick(e);
							showControls = !showControls;
						}}
						class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
					>
						<span>Controls</span>
						<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">?</span>
					</button>

					{#if canPause}
						<button
							type="button"
							data-testid="shell-pause-btn"
							aria-label={isPaused ? 'Resume game (P)' : 'Pause game (P)'}
							onclick={(e) => {
								blurAfterClick(e);
								handlePauseAction();
							}}
							class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
						>
							<span>{isPaused ? 'Resume' : 'Pause'}</span>
							<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">
								P
							</span>
						</button>
					{/if}

					{#if canRestart}
						<button
							type="button"
							data-testid="shell-restart-btn"
							aria-label="Restart session (R)"
							onclick={(e) => {
								blurAfterClick(e);
								handleRestartAction();
							}}
							class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
						>
							<span>Restart</span>
							<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">
								R
							</span>
						</button>
					{/if}

					<button
						type="button"
						data-testid="shell-mute-btn"
						aria-pressed={isMuted}
						aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
						onclick={(e) => {
							blurAfterClick(e);
							handleMuteAction();
						}}
						class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
					>
						<span>{isMuted ? 'Muted' : 'Audio'}</span>
						<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">M</span>
					</button>

					<button
						type="button"
						data-testid="shell-theme-toggle"
						aria-pressed={themeState.mode === 'night'}
						onclick={(e) => {
							blurAfterClick(e);
							toggleThemeMode();
						}}
						class="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
					>
						{themeState.mode === 'day' ? 'Night mode' : 'Day mode'}
					</button>

					<button
						type="button"
						data-testid="shell-fullscreen-btn"
						aria-pressed={isFullscreen}
						aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
						onclick={(e) => {
							blurAfterClick(e);
							void handleFullscreenAction();
						}}
						class="hidden min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)] sm:inline-flex"
					>
						<span>{isFullscreen ? 'Exit FS' : 'Full'}</span>
						<span class="font-mono text-[10px] text-[var(--ka-ink-muted)]">F</span>
					</button>
				</div>
			</div>

			{#if showControls}
				<div
					data-testid="shell-controls-overlay"
					role="region"
					aria-label={`${game.title} controls`}
					class="border-t border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-3 sm:px-5"
				>
					<div
						class="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4"
					>
						<div class="space-y-1.5">
							<p
								class="text-[11px] font-semibold tracking-[0.14em] text-[var(--ka-ink-muted)] uppercase"
							>
								{game.title} Controls
							</p>
							<KeycapBadges bindings={game.controls} />
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<KeycapBadges
								compact
								bindings={[
									{ keys: ['P'], action: 'Pause' },
									{ keys: ['R'], action: 'Restart' },
									{ keys: ['M'], action: 'Mute' },
									{ keys: ['F'], action: 'Fullscreen' }
								]}
							/>

							<button
								type="button"
								data-testid="shell-shake-toggle"
								aria-pressed={platformPrefs.screenShake}
								onclick={(e) => {
									blurAfterClick(e);
									toggleScreenShake();
								}}
								class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-3 py-1 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
							>
								<span>Screen Shake:</span>
								<strong>{platformPrefs.screenShake ? 'On' : 'Off'}</strong>
							</button>

							<a
								href={resolve('/support')}
								class="inline-flex min-h-8 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
							>
								Help &amp; Support →
							</a>

							<button
								type="button"
								onclick={(e) => {
									blurAfterClick(e);
									showControls = false;
								}}
								class="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
							>
								Close
							</button>
						</div>
					</div>
				</div>
			{/if}
		</header>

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
								<div
									role="alert"
									data-testid="game-crash-fallback"
									class="flex h-full min-h-[60vh] w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] p-6 text-center text-[var(--ka-ink)]"
								>
									<p class="text-sm font-semibold">
										{game.title} encountered a runtime error ({getSafeErrorType(err)}).
									</p>
									<div class="flex flex-wrap justify-center gap-2">
										<button
											type="button"
											data-testid="game-crash-retry"
											onclick={reset}
											class="min-h-9 cursor-pointer rounded-lg bg-[var(--ka-cta-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--ka-cta-ink)] hover:bg-[var(--ka-cta-hover)]"
										>
											Reload Game
										</button>
										<a
											href={resolve('/')}
											data-testid="game-crash-hub"
											class="inline-flex min-h-9 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-1.5 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
										>
											Back to Hub
										</a>
									</div>
								</div>
							{/snippet}
						</svelte:boundary>
					{:catch err}
						<div
							role="alert"
							data-testid="game-crash-fallback"
							class="flex h-full min-h-[60vh] w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] p-6 text-center text-[var(--ka-ink)]"
						>
							<p class="text-sm font-semibold">
								{err instanceof Error ? err.message : 'Unable to load game module.'}
							</p>
							<div class="flex flex-wrap justify-center gap-2">
								<button
									type="button"
									data-testid="game-crash-retry"
									onclick={() => {
										reloadNonce += 1;
									}}
									class="min-h-9 cursor-pointer rounded-lg bg-[var(--ka-cta-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--ka-cta-ink)] hover:bg-[var(--ka-cta-hover)]"
								>
									Retry Launch
								</button>
								<a
									href={resolve('/')}
									data-testid="game-crash-hub"
									class="inline-flex min-h-9 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-1.5 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
								>
									Back to Hub
								</a>
							</div>
						</div>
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
							<div
								role="alert"
								data-testid="game-crash-fallback"
								class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)]/95 p-6 text-center text-[var(--ka-ink)]"
							>
								<p class="text-sm font-semibold">{loadError}</p>
								<div class="flex flex-wrap justify-center gap-2">
									<button
										type="button"
										data-testid="game-crash-retry"
										onclick={() => {
											reloadNonce += 1;
										}}
										class="min-h-9 cursor-pointer rounded-lg bg-[var(--ka-cta-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--ka-cta-ink)] hover:bg-[var(--ka-cta-hover)]"
									>
										Retry Launch
									</button>
									<a
										href={resolve('/')}
										data-testid="game-crash-hub"
										class="inline-flex min-h-9 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-1.5 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
									>
										Back to Hub
									</a>
								</div>
							</div>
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
