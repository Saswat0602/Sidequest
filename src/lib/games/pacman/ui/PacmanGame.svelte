<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { PacmanAudio } from '#lib/games/pacman/audio/arcade-sound.js';
	import { PacmanSimulation } from '#lib/games/pacman/game/engine.js';
	import type { Direction, FruitId, PacmanHudSnapshot } from '#lib/games/pacman/game/types.js';
	import {
		createPacmanScoreSubmission,
		pacmanSaveDescriptor,
		recordPacmanRun,
		type PacmanSave
	} from '#lib/games/pacman/progression/save.js';
	import PacmanCanvas from '#lib/games/pacman/ui/PacmanCanvas.svelte';
	import PacmanOverlays from '#lib/games/pacman/ui/PacmanOverlays.svelte';
	import PacmanTelemetryPanel from '#lib/games/pacman/ui/PacmanTelemetryPanel.svelte';
	import PacmanTouchPad from '#lib/games/pacman/ui/PacmanTouchPad.svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import { trySetPointerCapture } from '#lib/platform/input/surface-guards.js';
	import { touchPointerState } from '#lib/platform/input/touch-presence.svelte.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { createAccountStateController } from '#lib/platform/progression/game-storage.js';
	import { queueGameScore } from '#lib/platform/progression/score-outbox.js';
	import { themeState } from '#lib/platform/theme.svelte.js';

	const registerShellBridge = getContext<
		((bridge: GameShellControlsBridge) => () => void) | undefined
	>('sidequest:shellBridge');

	let { owner }: { owner: string | null } = $props();

	const sim = new PacmanSimulation();
	const audio = new PacmanAudio();
	const snapshot: PacmanHudSnapshot = $state(sim.createSnapshotBuffer());

	let save = $state<PacmanSave>(pacmanSaveDescriptor.createDefault());
	let muted = $state(platformAudio.muted);
	let aiDebug = $state(false);
	let ready = $state(false);
	let fruitHistory = $state<FruitId[]>(['cherry']);
	let stageSlotEl = $state<HTMLDivElement | null>(null);
	let stageWidth = $state(0);
	let stageHeight = $state(0);
	let mounted = false;
	let activeRunToken: string | null = null;
	let runIdNonce = 0;
	let saveController: ReturnType<typeof createAccountStateController<PacmanSave>> | null = null;

	const phase = $derived(snapshot.phase);
	const isActiveLoop = $derived(
		phase === 'INTRO' ||
			phase === 'READY' ||
			phase === 'PLAYING' ||
			phase === 'DYING' ||
			phase === 'LEVEL_CLEAR'
	);
	const canPause = $derived(
		phase === 'INTRO' || phase === 'READY' || phase === 'PLAYING' || phase === 'PAUSED'
	);
	const canRestart = $derived(phase !== 'MENU');
	const displayHigh = $derived(Math.max(save.highScore, snapshot.score));
	const cobaltInk = $derived(themeState.mode === 'night' ? '#7caae0' : '#1d4675');
	const stageBoxStyle = $derived(
		stageWidth > 0 && stageHeight > 0
			? `width: ${stageWidth}px; height: ${stageHeight}px;`
			: 'width: min(100%, 560px); max-height: 100%; aspect-ratio: 560 / 620;'
	);
	const touchControlsEnabled = $derived(
		platformPrefs.touchControls === 'always'
			? true
			: platformPrefs.touchControls === 'off'
				? false
				: touchPointerState.detected
	);

	const fruitColorMap: Readonly<Record<FruitId, string>> = {
		cherry: '#d94440',
		strawberry: '#d94466',
		orange: '#d9843b',
		apple: '#c93430',
		melon: '#2ea86a',
		galaxian: '#ecc94b',
		bell: '#ecc94b',
		key: '#4eaec9'
	};

	const modeBadgeText = $derived(snapshot.frightTimer > 0 ? 'FRIGHT' : snapshot.globalMode);

	function syncSnapshot(): void {
		sim.readSnapshot(snapshot);
		if (
			fruitHistory.length !== sim.fruitHistory.length ||
			fruitHistory[fruitHistory.length - 1] !== sim.fruitHistory[sim.fruitHistory.length - 1]
		) {
			fruitHistory = [...sim.fruitHistory];
		}
	}

	async function syncAccountSave(): Promise<void> {
		const merged = await saveController?.sync();
		if (!mounted || !merged) return;
		save = merged;
		aiDebug = merged.showAiDebug;
		await authState.refreshAccountOverview();
	}

	function commitSave(next: PacmanSave): void {
		save = next;
		saveController?.save(next);
		void syncAccountSave();
	}

	function requestTokenForRun(): void {
		activeRunToken = null;
		const capturedAccount = owner;
		if (!capturedAccount || capturedAccount !== authState.user?.id) return;
		const seq = ++runIdNonce;
		void authState.requestRunToken('pacman', 'classic').then((token) => {
			if (mounted && seq === runIdNonce && token && authState.user?.id === capturedAccount) {
				activeRunToken = token;
			}
		});
	}

	function startNewRun(): void {
		audio.unlock();
		audio.setPaused(false);
		sim.startNewGame();
		syncSnapshot();
		audio.playIntro();
		requestTokenForRun();
	}

	function handlePauseToggle(): void {
		if (sim.phase === 'PAUSED') {
			if (sim.resume()) {
				audio.setPaused(false);
				syncSnapshot();
			}
			return;
		}
		if (sim.pause()) {
			audio.setPaused(true);
			syncSnapshot();
		}
	}

	function handleAutoPause(): void {
		if (sim.pause()) {
			audio.setPaused(true);
			syncSnapshot();
		}
	}

	function handleGameOver(): void {
		syncSnapshot();
		const nextSave = recordPacmanRun(save, {
			score: sim.score,
			level: sim.level,
			dotsEaten: sim.dotsEatenRun,
			ghostsEaten: sim.ghostsEatenRun
		});
		commitSave(nextSave);

		if (sim.score >= 10 && owner && owner === authState.user?.id) {
			const token = activeRunToken ?? undefined;
			activeRunToken = null;
			queueGameScore(
				owner,
				'pacman',
				createPacmanScoreSubmission({
					score: sim.score,
					level: sim.level,
					dotsEaten: sim.dotsEatenRun,
					ghostsEaten: sim.ghostsEatenRun,
					fruitsEaten: sim.fruitsEatenRun,
					runToken: token
				})
			);
			void authState.retryPendingScores();
		}
	}

	function toggleAi(): void {
		aiDebug = !aiDebug;
		commitSave({ ...save, showAiDebug: aiDebug });
	}

	function handleButtonClick(event: MouseEvent, fn: () => void): void {
		if (event.currentTarget instanceof HTMLButtonElement) {
			event.currentTarget.blur();
		}
		fn();
	}

	function handleDpadPress(event: PointerEvent, dir: Direction): void {
		event.preventDefault();
		if (event.currentTarget instanceof HTMLElement) {
			event.currentTarget.blur();
			trySetPointerCapture(event.currentTarget, event.pointerId);
		}
		audio.unlock();
		sim.queueDirection(dir);
	}

	onMount(() => {
		mounted = true;
		const account = owner;
		saveController = createAccountStateController(
			pacmanSaveDescriptor,
			account,
			() => mounted && (authState.user?.id ?? null) === account,
			{ online: () => authState.online }
		);
		save = saveController.load();
		aiDebug = save.showAiDebug;
		syncSnapshot();
		void syncAccountSave().finally(() => {
			if (mounted) ready = true;
		});

		const onOnline = (): void => {
			void syncAccountSave();
		};
		const onKeyStart = (event: KeyboardEvent): void => {
			if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) {
				return;
			}
			if (event.code === 'Enter' && (sim.phase === 'MENU' || sim.phase === 'GAME_OVER')) {
				event.preventDefault();
				startNewRun();
			}
		};

		const unregisterBridge = registerShellBridge?.({
			canPause: () => canPause,
			isPaused: () => phase === 'PAUSED',
			canRestart: () => canRestart,
			isMuted: () => muted,
			onPauseToggle: handlePauseToggle,
			onRestart: startNewRun,
			onMuteToggle: () => {
				const next = !muted;
				muted = next;
				audio.setMuted(next);
				commitSave({ ...save, muted: next });
			}
		});
		const unsubscribeAudio = platformAudio.subscribe((prefs) => {
			muted = prefs.muted;
			if (muted) audio.stopSiren();
		});
		window.addEventListener('online', onOnline);
		window.addEventListener('keydown', onKeyStart);

		const updateStageBox = (w: number, h: number): void => {
			if (w <= 0 || h <= 0) return;
			const nextW = Math.max(120, Math.floor(Math.min(w, (h * 560) / 620)));
			const nextH = Math.floor((nextW * 620) / 560);
			if (nextW !== stageWidth || nextH !== stageHeight) {
				stageWidth = nextW;
				stageHeight = nextH;
			}
		};

		let slotObserver: ResizeObserver | null = null;
		if (stageSlotEl) {
			updateStageBox(stageSlotEl.clientWidth, stageSlotEl.clientHeight);
			if (typeof ResizeObserver !== 'undefined') {
				slotObserver = new ResizeObserver((entries) => {
					const rect = entries[0]?.contentRect;
					if (rect) updateStageBox(rect.width, rect.height);
				});
				slotObserver.observe(stageSlotEl);
			}
		}

		return () => {
			mounted = false;
			slotObserver?.disconnect();
			unsubscribeAudio();
			unregisterBridge?.();
			window.removeEventListener('online', onOnline);
			window.removeEventListener('keydown', onKeyStart);
			audio.dispose();
		};
	});
</script>

<div
	data-testid="pacman-cabinet"
	class="flex h-full w-full flex-col overflow-hidden bg-(--ka-canvas) text-(--ka-ink) select-none"
>
	<!-- Compact Arcade Telemetry Header -->
	<div
		data-testid="pacman-hud"
		class="shrink-0 border-b border-(--ka-border) bg-(--ka-surface) px-3 py-1.5 sm:px-5"
	>
		<div class="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2">
			<div class="flex items-center gap-4 sm:gap-6">
				<div>
					<div class="text-[10px] font-bold tracking-wider text-(--ka-warn-ink) uppercase">1UP</div>
					<div data-testid="pacman-score" class="font-mono text-sm font-bold tabular-nums">
						{String(snapshot.score).padStart(2, '0')}
					</div>
				</div>
				<div>
					<div
						class="text-[10px] font-bold tracking-wider uppercase"
						style={`color: ${cobaltInk};`}
					>
						High Score
					</div>
					<div data-testid="pacman-high" class="font-mono text-sm font-bold tabular-nums">
						{String(displayHigh).padStart(2, '0')}
					</div>
				</div>
				<div>
					<div class="text-[10px] font-bold tracking-wider text-(--ka-ink-muted) uppercase">
						Level
					</div>
					<div data-testid="pacman-level" class="font-mono text-sm font-bold tabular-nums">
						{String(snapshot.level).padStart(2, '0')}
					</div>
				</div>
				<div class="hidden sm:block">
					<div class="text-[10px] font-bold tracking-wider text-(--ka-ink-muted) uppercase">
						Mode
					</div>
					<div
						data-testid="pacman-mode"
						class="font-mono text-xs font-bold"
						style={`color: ${cobaltInk};`}
					>
						{modeBadgeText}
					</div>
				</div>
			</div>

			<div class="flex items-center gap-3">
				<div
					data-testid="pacman-lives"
					aria-label={`Lives remaining: ${snapshot.lives}`}
					class="flex items-center gap-1"
				>
					{#each Array.from({ length: Math.max(0, snapshot.lives - 1) }, (_, idx) => idx) as idx (idx)}
						<svg viewBox="0 0 20 20" class="h-4 w-4" aria-hidden="true">
							<path d="M10 10 L18 5 A9 9 0 1 0 18 15 Z" fill="#f5c948" />
						</svg>
					{/each}
				</div>

				<div
					data-testid="pacman-fruits"
					class="hidden items-center gap-1 sm:flex"
					aria-hidden="true"
				>
					{#each fruitHistory as fruitId, idx (`${fruitId}-${idx}`)}
						<span
							class="inline-block h-2.5 w-2.5 rounded-full border border-(--ka-border)"
							style={`background-color:${fruitColorMap[fruitId]};`}
							title={fruitId}
						></span>
					{/each}
				</div>

				<button
					type="button"
					data-testid="pacman-ai-toggle"
					aria-pressed={aiDebug}
					onclick={(e) => handleButtonClick(e, toggleAi)}
					class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
						aiDebug
							? 'border-[#255387] bg-[#255387] text-white'
							: 'border-(--ka-border) bg-(--ka-subtle) text-(--ka-ink) hover:border-(--ka-border-strong)'
					}`}
				>
					<span>AI Debug</span>
					<span class="hidden font-mono text-[10px] opacity-80 sm:inline">T</span>
				</button>
			</div>
		</div>
	</div>

	<!-- Center Stage + Optional AI Panel + Touch D-Pad -->
	<div
		class="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col items-stretch justify-center gap-2 p-2 sm:p-3 landscape:flex-row"
	>
		<div
			class="relative flex min-h-0 min-w-0 flex-1 items-stretch justify-center gap-3 overflow-hidden"
		>
			<div
				bind:this={stageSlotEl}
				class="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
			>
				<div
					data-testid="pacman-stage"
					class="relative overflow-hidden rounded-xl border-2 border-[#255387] bg-[#101319] shadow-sm"
					style={stageBoxStyle}
				>
					<PacmanCanvas
						{sim}
						active={isActiveLoop}
						{aiDebug}
						{audio}
						onHudSync={syncSnapshot}
						onToggleAi={toggleAi}
						onAutoPause={handleAutoPause}
						onGameOver={handleGameOver}
					/>

					<PacmanOverlays
						{phase}
						{ready}
						level={snapshot.level}
						score={snapshot.score}
						dotsEatenRun={snapshot.dotsEatenRun}
						ghostsEatenRun={snapshot.ghostsEatenRun}
						onStart={startNewRun}
						onResume={handlePauseToggle}
					/>
				</div>
			</div>

			{#if aiDebug}
				<PacmanTelemetryPanel {snapshot} />
			{/if}
		</div>

		{#if touchControlsEnabled && phase !== 'MENU'}
			<PacmanTouchPad onPress={handleDpadPress} />
		{/if}
	</div>
</div>
