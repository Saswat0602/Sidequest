<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		guardGameCallback,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import { PacmanAudio } from '#lib/games/pacman/audio/arcade-sound.js';
	import { PacmanSimulation } from '#lib/games/pacman/game/engine.js';
	import type { PacmanMazeId, PacmanThemeId } from '#lib/games/pacman/game/maze-variants.js';
	import type { Direction, FruitId, PacmanHudSnapshot } from '#lib/games/pacman/game/types.js';
	import {
		createPacmanScoreSubmission,
		pacmanSaveDescriptor,
		recordPacmanRun,
		type PacmanSave
	} from '#lib/games/pacman/progression/save.js';
	import PacmanCanvas from '#lib/games/pacman/ui/PacmanCanvas.svelte';
	import PacmanHudPanel from '#lib/games/pacman/ui/PacmanHudPanel.svelte';
	import PacmanOverlays from '#lib/games/pacman/ui/PacmanOverlays.svelte';
	import PacmanTouchPad from '#lib/games/pacman/ui/PacmanTouchPad.svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import { trySetPointerCapture } from '#lib/platform/input/surface-guards.js';
	import { touchPointerState } from '#lib/platform/input/touch-presence.svelte.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { createAccountStateController } from '#lib/platform/progression/game-storage.js';
	import { queueGameScore } from '#lib/platform/progression/score-outbox.js';

	const registerShellBridge = getContext<
		((bridge: GameShellControlsBridge) => () => void) | undefined
	>('sidequest:shellBridge');
	const reportFailure = getContext<RuntimeFailureHandler | undefined>(GAME_RUNTIME_FAILURE);

	let { owner }: { owner: string | null } = $props();
	const sim = new PacmanSimulation();
	const audio = new PacmanAudio();
	const snapshot: PacmanHudSnapshot = $state(sim.createSnapshotBuffer());

	let save = $state<PacmanSave>(pacmanSaveDescriptor.createDefault());
	let muted = $state(platformAudio.muted);
	let aiDebug = $state(false);
	let mazeId = $state<PacmanMazeId>('classic');
	let themeId = $state<PacmanThemeId>('carbon');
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
	const displayHigh = $derived(
		mazeId === 'classic'
			? Math.max(save.highScore, snapshot.score)
			: Math.max(save.altHighScores?.[mazeId] ?? 0, snapshot.score)
	);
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

	function syncSnapshot(): void {
		sim.readSnapshot(snapshot);
		const len = sim.fruitHistory.length;
		if (fruitHistory.length !== len || fruitHistory[len - 1] !== sim.fruitHistory[len - 1]) {
			fruitHistory = [...sim.fruitHistory];
		}
	}

	async function syncAccountSave(): Promise<void> {
		const merged = await saveController?.sync();
		if (!mounted || !merged) return;
		save = merged;
		aiDebug = merged.showAiDebug;
		themeId = merged.themeId ?? 'carbon';
		if (sim.phase === 'MENU') {
			mazeId = merged.mazeId ?? 'classic';
			sim.setMaze(mazeId);
			syncSnapshot();
		}
		await authState.refreshAccountOverview();
	}

	function commitSave(next: PacmanSave): void {
		save = next;
		saveController?.save(next);
		void syncAccountSave();
	}

	function requestTokenForRun(): void {
		activeRunToken = null;
		if (mazeId !== 'classic') return;
		const capturedAccount = owner;
		if (!capturedAccount || capturedAccount !== authState.user?.id) return;
		const seq = ++runIdNonce;
		void authState.requestRunToken('pacman', 'classic').then((token) => {
			if (mounted && seq === runIdNonce && token && authState.user?.id === capturedAccount) {
				activeRunToken = token;
			}
		});
	}

	function selectMaze(next: PacmanMazeId): void {
		mazeId = next;
		sim.setMaze(next);
		syncSnapshot();
		commitSave({ ...save, mazeId: next });
	}

	function selectTheme(next: PacmanThemeId): void {
		themeId = next;
		commitSave({ ...save, themeId: next });
	}

	function startNewRun(): void {
		audio.unlock();
		audio.setPaused(false);
		sim.startNewGame(undefined, mazeId);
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
		commitSave(
			recordPacmanRun(save, {
				score: sim.score,
				level: sim.level,
				dotsEaten: sim.dotsEatenRun,
				ghostsEaten: sim.ghostsEatenRun,
				mazeId: sim.mazeId
			})
		);
		if (sim.mazeId !== 'classic' || sim.score < 10 || !owner || owner !== authState.user?.id)
			return;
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
				mazeId: sim.mazeId,
				runToken: token
			})
		);
		void authState.retryPendingScores();
	}

	function toggleAi(): void {
		aiDebug = !aiDebug;
		commitSave({ ...save, showAiDebug: aiDebug });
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

	function updateStageBox(w: number, h: number): void {
		if (w <= 0 || h <= 0) return;
		const nextW = Math.max(120, Math.floor(Math.min(w, (h * 560) / 620)));
		const nextH = Math.floor((nextW * 620) / 560);
		if (nextW !== stageWidth || nextH !== stageHeight) {
			stageWidth = nextW;
			stageHeight = nextH;
		}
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
		mazeId = save.mazeId ?? 'classic';
		themeId = save.themeId ?? 'carbon';
		sim.setMaze(mazeId);
		syncSnapshot();
		void syncAccountSave().finally(() => {
			if (mounted) ready = true;
		});
		const onOnline = () => void syncAccountSave();
		const onKeyStart = (event: KeyboardEvent): void => {
			if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)
				return;
			if (event.code === 'Enter' && (sim.phase === 'MENU' || sim.phase === 'GAME_OVER')) {
				event.preventDefault();
				startNewRun();
			}
		};
		const unregisterBridge = registerShellBridge?.({
			canPause: () => canPause,
			isPaused: () => phase === 'PAUSED',
			canRestart: () => phase !== 'MENU',
			isMuted: () => muted,
			onPauseToggle: handlePauseToggle,
			onRestart: startNewRun,
			onMuteToggle: () => {
				muted = !muted;
				audio.setMuted(muted);
				commitSave({ ...save, muted });
			}
		});
		const unsubscribeAudio = platformAudio.subscribe((prefs) => {
			muted = prefs.muted;
			if (muted) audio.stopSiren();
		});
		window.addEventListener('online', onOnline);
		window.addEventListener('keydown', onKeyStart);
		let slotObserver: ResizeObserver | null = null;
		if (stageSlotEl) {
			updateStageBox(stageSlotEl.clientWidth, stageSlotEl.clientHeight);
			if (typeof ResizeObserver !== 'undefined') {
				slotObserver = new ResizeObserver(
					guardGameCallback((entries: ResizeObserverEntry[]) => {
						const rect = entries[0]?.contentRect;
						if (rect) updateStageBox(rect.width, rect.height);
					}, reportFailure)
				);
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
	class="relative flex h-full w-full flex-col overflow-hidden bg-(--ka-canvas) text-(--ka-ink) select-none"
>
	<div
		class="mx-auto flex h-full min-h-0 w-full max-w-360 flex-1 flex-col gap-2 overflow-hidden p-2 sm:p-3 lg:flex-row lg:items-stretch lg:justify-center lg:gap-6 lg:px-8 lg:py-4"
	>
		<div
			class="order-2 flex min-h-0 min-w-0 flex-1 flex-col items-stretch justify-center gap-2 lg:order-1 landscape:flex-row lg:landscape:flex-col"
		>
			<div
				bind:this={stageSlotEl}
				class="flex min-h-0 min-w-0 flex-1 items-start justify-center overflow-hidden pt-2 lg:items-center lg:pt-0 landscape:items-center landscape:pt-0"
			>
				<div
					data-testid="pacman-stage"
					class="relative overflow-hidden border border-(--ka-border) bg-[#0b0e16]"
					style={stageBoxStyle}
				>
					<PacmanCanvas
						{sim}
						active={isActiveLoop}
						{aiDebug}
						{mazeId}
						{themeId}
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
						{mazeId}
						{themeId}
						onSelectMaze={selectMaze}
						onSelectTheme={selectTheme}
						onStart={startNewRun}
						onResume={handlePauseToggle}
					/>
				</div>
			</div>
			{#if touchControlsEnabled && phase !== 'MENU'}
				<PacmanTouchPad onPress={handleDpadPress} />
			{/if}
		</div>
		<PacmanHudPanel
			{snapshot}
			{displayHigh}
			{mazeId}
			{fruitHistory}
			{aiDebug}
			onToggleAi={toggleAi}
		/>
	</div>
</div>
