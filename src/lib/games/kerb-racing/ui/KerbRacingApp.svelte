<script lang="ts">
	import { getContext, onMount, tick } from 'svelte';
	import {
		executeKerbPurchase,
		getMedalAudioCue,
		processLapCompletionOutcome,
		processRaceFinishOutcome,
		withUnlockMilestones,
		type KerbPurchaseKind
	} from '#lib/games/kerb-racing/game/app-economy.js';
	import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';
	import {
		type AppPhase,
		type GameCanvasControls,
		HudState,
		type SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import { KerbRunTokenCoordinator } from '#lib/games/kerb-racing/game/run-tokens.js';
	import {
		type CarId,
		getCarSpec,
		getHandlingPreset,
		getLivery,
		type HandlingPresetId,
		type LiveryId,
		resolveVehicleTuning
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import {
		createDefaultCareerSave,
		isTrackUnlocked
	} from '#lib/games/kerb-racing/progression/career.js';
	import { getTotalGarageRank } from '#lib/games/kerb-racing/progression/economy.js';
	import {
		fetchOwnerTimeTrialGhost,
		saveOwnerTimeTrialGhost
	} from '#lib/games/kerb-racing/progression/session-sync.js';
	import {
		extractRaceConfig,
		kerbSaveDescriptor
	} from '#lib/games/kerb-racing/progression/storage.js';
	import type {
		AiDifficultyId,
		CareerSaveData,
		MedalTier,
		RaceLapOption,
		SessionMode,
		TrackAtmosphereMode,
		TransmissionMode
	} from '#lib/games/kerb-racing/progression/types.js';
	import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import type { TrackDirection } from '#lib/games/kerb-racing/track/types.js';
	import GameCanvas from '#lib/games/kerb-racing/ui/GameCanvas.svelte';
	import LevelSelect from '#lib/games/kerb-racing/ui/LevelSelect.svelte';
	import MainMenu from '#lib/games/kerb-racing/ui/MainMenu.svelte';
	import PauseModal from '#lib/games/kerb-racing/ui/PauseModal.svelte';
	import RaceHud from '#lib/games/kerb-racing/ui/RaceHud.svelte';
	import RaceResults from '#lib/games/kerb-racing/ui/RaceResults.svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { AsyncRequestGuard } from '#lib/platform/engine/request-guard.js';
	import type { GameRenderMetrics, GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import type { TouchInputOverride } from '#lib/platform/input/types.js';
	import type { RunRewardSummary } from '#lib/platform/progression/economy.js';
	import { createAccountStateController } from '#lib/platform/progression/game-storage.js';

	interface Props {
		owner?: string | null;
	}

	let { owner = null }: Props = $props();
	const registerMetricsProvider = getContext<
		((p: () => GameRenderMetrics | null) => void) | undefined
	>('sidequest:registerMetrics');
	const registerShellBridge = getContext<((b: GameShellControlsBridge) => () => void) | undefined>(
		'sidequest:shellBridge'
	);

	const hud = new HudState();
	let save = $state<CareerSaveData>(createDefaultCareerSave(TRACK_CATALOG));
	let muted = $state(platformAudio.muted);
	let appPhase = $state<AppPhase>('menu');
	let canvasControls: GameCanvasControls | null = null;
	let stateController: ReturnType<typeof createAccountStateController<CareerSaveData>> | null =
		null;
	let mounted = false;
	const ghostGuard = new AsyncRequestGuard<string>();
	const runTokens = new KerbRunTokenCoordinator({
		isMounted: () => mounted,
		getContextKey: () =>
			owner && owner === authState.user?.id
				? `${authState.user.id}:${activeTrack.id}:${save.selectedMode}`
				: null,
		requestToken: (boardKey) => authState.requestRunToken('kerb-racing', boardKey)
	});

	let resultsSummary = $state<SessionResultSummary | null>(null);
	let sessionMedal = $state<MedalTier>('none');
	let sessionIsNewBest = $state(false);
	let sessionUnlockedTrackName = $state<string | null>(null);
	let sessionRewards = $state<RunRewardSummary | null>(null);
	let shopBusyKey = $state<string | null>(null);
	let shopError = $state<string | null>(null);
	function playSharedCue(c: 'star_1' | 'star_2' | 'star_3' | 'error_buzz'): void {
		if (muted) return;
		platformAudio.unlock();
		platformAudio.play('shared', c);
	}

	async function syncNow(): Promise<void> {
		const merged = await stateController?.sync();
		if (merged && mounted) {
			save = merged;
			await authState.refreshAccountOverview();
		}
	}

	async function hydrateSavedGhost(trackId: string, mode: SessionMode): Promise<void> {
		const account = owner;
		const ticket = ghostGuard.begin(`${account ?? ''}:${trackId}:${mode}`);
		const samples = await fetchOwnerTimeTrialGhost(account, trackId, mode);
		const currentCtx = `${authState.user?.id ?? ''}:${save.selectedTrackId}:${save.selectedMode}`;
		if (mounted && ghostGuard.isCurrent(ticket, currentCtx) && samples) {
			canvasControls?.loadGhostSamples?.(samples);
		}
	}

	function issueSessionRunTokens(): void {
		const boardKey = `${activeTrack.id}:${save.selectedMode}`;
		runTokens.issueForSession(boardKey, save.selectedMode === 'race');
	}

	onMount(() => {
		mounted = true;
		const account = owner;
		stateController = createAccountStateController(
			kerbSaveDescriptor,
			account,
			() => (authState.user?.id ?? null) === account,
			{ online: () => authState.online }
		);
		save = stateController.load();
		void syncNow().then(
			() => mounted && void hydrateSavedGhost(save.selectedTrackId, save.selectedMode)
		);

		const handleOnline = (): void => void syncNow();
		const autoPauseIfRacing = (): void => {
			if (appPhase === 'racing') appPhase = 'paused';
		};
		const handleVisibilityChange = (): void => {
			if (document.hidden) autoPauseIfRacing();
		};
		const unregisterBridge = registerShellBridge?.({
			canPause: () =>
				!canvasControls?.isContextLost() && (appPhase === 'racing' || appPhase === 'paused'),
			isPaused: () => appPhase === 'paused',
			canRestart: () =>
				!canvasControls?.isContextLost() &&
				(appPhase === 'racing' || appPhase === 'paused' || appPhase === 'results'),
			isMuted: () => muted,
			handlesOwnShortcuts: { pause: true, restart: true, mute: true },
			onPauseToggle: handleTogglePause,
			onRestart: startDrivingSession,
			onMuteToggle: handleToggleMute
		});
		const unsubscribeAudio = platformAudio.subscribe((p) => (muted = p.muted));
		const unsubscribeRewards = authState.onGameRewards('kerb-racing', (rewards) => {
			if (!mounted) return;
			const enriched = withUnlockMilestones(rewards);
			sessionRewards = enriched;
			save = { ...save, wallet: rewards.wallet };
			stateController?.applyAuthoritativeState(save);
			if (rewards.leveledUp) playSharedCue('star_3');
		});
		window.addEventListener('online', handleOnline);
		window.addEventListener('blur', autoPauseIfRacing);
		document.addEventListener('visibilitychange', handleVisibilityChange);

		return () => {
			mounted = false;
			unsubscribeAudio();
			unsubscribeRewards();
			ghostGuard.invalidate();
			runTokens.invalidate();
			unregisterBridge?.();
			window.removeEventListener('online', handleOnline);
			window.removeEventListener('blur', autoPauseIfRacing);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	});

	const activeTrack = $derived(getTrackById(save.selectedTrackId));
	const activeCar = $derived(getCarSpec(save.selectedCarId));
	const activeLivery = $derived(getLivery(save.selectedLiveryId));
	const activeHandling = $derived(getHandlingPreset(save.selectedHandling));
	const activeTuning = $derived(
		resolveVehicleTuning(
			save.selectedCarId,
			save.selectedHandling,
			save.selectedMode === 'time-trial' ? undefined : save.carUpgrades,
			save.selectedMode === 'time-trial' ? 1 : save.wallet.level
		)
	);
	const activeUpgradeTier = $derived(
		Math.min(3, Math.floor(getTotalGarageRank(save.carUpgrades) / 4))
	);
	const activeRaceConfig = $derived(extractRaceConfig(save));
	const activeRecord = $derived(
		save.records[activeTrack.id] ?? { bestLapSeconds: null, medal: 'none', completedLaps: 0 }
	);
	const nextTrack = $derived(
		TRACK_CATALOG.find((t) => t.levelNumber === activeTrack.levelNumber + 1) ?? null
	);
	const canAdvanceNext = $derived(
		nextTrack !== null && isTrackUnlocked(nextTrack, TRACK_CATALOG, save.records)
	);

	const persistSave = (nextSave: CareerSaveData): void => {
		save = nextSave;
		stateController?.save(nextSave);
		void syncNow();
	};
	const patchSave = (patch: Partial<CareerSaveData>): void => persistSave({ ...save, ...patch });

	function startDrivingSession(): void {
		if (canvasControls?.isContextLost()) return;
		resultsSummary = null;
		sessionMedal = 'none';
		sessionIsNewBest = false;
		sessionUnlockedTrackName = null;
		sessionRewards = null;
		shopError = null;
		canvasControls?.restart();
		void hydrateSavedGhost(activeTrack.id, save.selectedMode);
		issueSessionRunTokens();
		appPhase = 'racing';
	}

	function handleLapComplete(
		lapTimeSeconds: number,
		lapWallHits: number,
		lapInvalidated = false
	): void {
		if (lapInvalidated && save.selectedMode === 'time-trial') {
			return;
		}
		const isSignedIn = Boolean(owner && owner === authState.user?.id);
		const boardKey = `${activeTrack.id}:${save.selectedMode}`;
		const runToken = isSignedIn
			? runTokens.consumeLapToken(
					boardKey,
					save.selectedMode === 'time-trial' || hud.lap < hud.targetLaps
				)
			: null;
		const res = processLapCompletionOutcome({
			save,
			activeTrack,
			lapTimeSeconds,
			lapWallHits,
			owner,
			isSignedIn,
			specClass: activeTuning.specClass ?? 'stock',
			runToken
		});
		if (res.rewards) sessionRewards = res.rewards;
		persistSave(res.nextSave);
		sessionIsNewBest ||= res.isNewBest;
		sessionUnlockedTrackName = res.unlockedTrackName ?? sessionUnlockedTrackName;
	}

	function handleSessionFinish(summary: SessionResultSummary): void {
		resultsSummary = summary;
		const isSignedIn = Boolean(owner && owner === authState.user?.id);
		const isDnf =
			Boolean(summary.dnf) ||
			(summary.mode === 'race' &&
				summary.targetLaps !== undefined &&
				summary.lapTimes.length < summary.targetLaps);
		const runToken = isSignedIn && summary.mode === 'race' ? runTokens.consumeFinishToken() : null;
		if (isSignedIn && isDnf) {
			runTokens.invalidate();
		}
		const res = processRaceFinishOutcome({
			save,
			activeTrack,
			summary,
			owner,
			isSignedIn,
			specClass: activeTuning.specClass ?? 'stock',
			runToken
		});
		sessionMedal = res.medal;
		if (res.rewards) sessionRewards = res.rewards;
		if (res.nextSave) persistSave(res.nextSave);
		sessionUnlockedTrackName = res.unlockedTrackName ?? sessionUnlockedTrackName;
		appPhase = 'results';
		const cue = getMedalAudioCue(res.medal);
		if (cue) playSharedCue(cue);
	}

	async function handlePurchase(kind: KerbPurchaseKind, itemId: string): Promise<void> {
		if (shopBusyKey) return;
		shopBusyKey = `${kind}:${itemId}`;
		shopError = null;
		const out = await executeKerbPurchase({
			save,
			owner,
			signedInId: authState.user?.id ?? null,
			online: authState.online,
			kind,
			itemId
		});
		shopBusyKey = null;
		if (!mounted) return;
		if (!out.ok || !out.nextSave) {
			shopError = out.error ?? 'Purchase failed.';
			playSharedCue('error_buzz');
			return;
		}
		playSharedCue('star_1');
		if (out.revision !== undefined) {
			save = out.nextSave;
			stateController?.applyAuthoritativeState(out.nextSave, out.revision);
		} else {
			persistSave(out.nextSave);
		}
	}

	const handleTogglePause = () => {
		if (appPhase === 'racing') appPhase = 'paused';
		else if (appPhase === 'paused' && !canvasControls?.isContextLost()) appPhase = 'racing';
	};
	const handleToggleMute = () => {
		muted = !muted;
		platformAudio.setMuted(muted);
		patchSave({ muted });
	};
	const handleResetSelection = (patch: Partial<CareerSaveData>) => {
		ghostGuard.invalidate();
		runTokens.invalidate();
		patchSave(patch);
	};
	const handleSelectCar = (id: CarId) =>
		save.unlockedCars.includes(id) && patchSave({ selectedCarId: id });
	const handleSelectLivery = (id: LiveryId) =>
		save.unlockedLiveries.includes(id) && patchSave({ selectedLiveryId: id });
	const handleNextLevel = () => {
		if (!nextTrack) return;
		patchSave({ selectedTrackId: nextTrack.id });
		void tick().then(() => {
			if (mounted) startDrivingSession();
		});
	};
	const handleControlsReady = (c: GameCanvasControls) => {
		canvasControls = c;
		if (c.getRenderMetrics) registerMetricsProvider?.(c.getRenderMetrics);
		void hydrateSavedGhost(activeTrack.id, save.selectedMode);
	};
</script>

<svelte:head><title>Kerb Racing — {activeTrack.name}</title></svelte:head>

<main class="relative h-full w-full overflow-hidden">
	<GameCanvas
		track={activeTrack}
		liveryHex={activeLivery.hex}
		upgradeTier={activeUpgradeTier}
		tuning={activeTuning}
		atmosphere={save.atmosphere}
		mode={save.selectedMode}
		raceConfig={activeRaceConfig}
		phase={appPhase}
		{muted}
		{hud}
		onLapComplete={handleLapComplete}
		onBestGhostUpdated={(sec: number, samples: readonly GhostSample[]) =>
			saveOwnerTimeTrialGhost(owner, activeTrack.id, save.selectedMode, sec, samples)}
		onSessionFinish={handleSessionFinish}
		onPauseToggle={handleTogglePause}
		onMuteToggle={handleToggleMute}
		onControlsReady={handleControlsReady}
	/>

	{#if appPhase === 'menu'}
		<MainMenu
			track={activeTrack}
			car={activeCar}
			livery={activeLivery}
			handling={activeHandling}
			mode={save.selectedMode}
			raceConfig={activeRaceConfig}
			record={activeRecord}
			wallet={save.wallet}
			{muted}
			onDriveNow={startDrivingSession}
			onOpenSelect={() => (appPhase = 'select')}
			onToggleMute={handleToggleMute}
		/>
	{:else if appPhase === 'select'}
		<LevelSelect
			selectedTrackId={save.selectedTrackId}
			selectedCarId={save.selectedCarId}
			selectedLiveryId={save.selectedLiveryId}
			selectedHandling={save.selectedHandling}
			selectedAtmosphere={save.atmosphere}
			selectedMode={save.selectedMode}
			raceConfig={activeRaceConfig}
			records={save.records}
			wallet={save.wallet}
			unlockedCars={save.unlockedCars}
			unlockedLiveries={save.unlockedLiveries}
			carUpgrades={save.carUpgrades}
			{shopBusyKey}
			{shopError}
			onSelectTrack={(id: string) => handleResetSelection({ selectedTrackId: id })}
			onSelectCar={handleSelectCar}
			onSelectLivery={handleSelectLivery}
			onSelectHandling={(id: HandlingPresetId) => patchSave({ selectedHandling: id })}
			onSelectAtmosphere={(mode: TrackAtmosphereMode) => patchSave({ atmosphere: mode })}
			onSelectMode={(mode: SessionMode) => handleResetSelection({ selectedMode: mode })}
			onSelectDirection={(dir: TrackDirection) => patchSave({ trackDirection: dir })}
			onSelectLaps={(raceLaps: RaceLapOption) => patchSave({ raceLaps })}
			onSelectAiDifficulty={(aiDifficulty: AiDifficultyId) => patchSave({ aiDifficulty })}
			onSelectGridRivals={(gridRivals: number) => patchSave({ gridRivals })}
			onSelectTransmission={(transmission: TransmissionMode) => patchSave({ transmission })}
			onToggleRacingLine={() => patchSave({ racingLineEnabled: !save.racingLineEnabled })}
			onPurchase={(kind: KerbPurchaseKind, itemId: string) => void handlePurchase(kind, itemId)}
			onLaunch={startDrivingSession}
			onBack={() => (appPhase = 'menu')}
		/>
	{:else if appPhase === 'racing' || appPhase === 'paused'}
		<RaceHud
			track={activeTrack}
			{hud}
			transmission={save.transmission}
			onTogglePause={handleTogglePause}
			onToggleMute={handleToggleMute}
			onCycleCamera={() => canvasControls?.cycleCamera()}
			onTouchChange={(touch: TouchInputOverride | null) => canvasControls?.setTouchInput(touch)}
			onTouchReset={() => canvasControls?.resetCar?.()}
			onTouchShiftUp={() => canvasControls?.shiftUp?.()}
			onTouchShiftDown={() => canvasControls?.shiftDown?.()}
			onTouchRewindChange={(held: boolean) => canvasControls?.setRewindHeld?.(held)}
		/>
		{#if appPhase === 'paused'}
			<PauseModal
				{muted}
				canFinishEarly={true}
				completedLapsCount={hud.completedLapsCount}
				onResume={handleTogglePause}
				onRestart={startDrivingSession}
				onToggleMute={handleToggleMute}
				onFinishEarly={() => canvasControls?.finishEarly()}
				onQuitToMenu={() => (appPhase = 'menu')}
			/>
		{/if}
	{:else if appPhase === 'results' && resultsSummary}
		<RaceResults
			track={activeTrack}
			summary={resultsSummary}
			medalEarned={sessionMedal}
			isNewBest={sessionIsNewBest}
			unlockedTrackName={sessionUnlockedTrackName}
			rewards={sessionRewards}
			hasNextTrack={canAdvanceNext}
			onRetry={startDrivingSession}
			onNextLevel={handleNextLevel}
			onBackToMenu={() => (appPhase = 'menu')}
		/>
	{/if}
</main>
