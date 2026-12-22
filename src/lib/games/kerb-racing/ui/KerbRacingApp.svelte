<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';
	import { AsyncRequestGuard } from '#lib/games/kerb-racing/game/request-guard.js';
	import {
		type AppPhase,
		type GameCanvasControls,
		HudState,
		type SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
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
		evaluateMedal,
		isTrackUnlocked,
		recordLapCompletion,
		recordRaceFinishUnlock
	} from '#lib/games/kerb-racing/progression/career.js';
	import {
		fetchOwnerTimeTrialGhost,
		saveOwnerTimeTrialGhost,
		submitVerifiedKerbScore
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
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameRenderMetrics, GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import type { TouchInputOverride } from '#lib/platform/input/types.js';
	import { createAccountStateController } from '#lib/platform/progression/game-storage.js';

	interface Props {
		owner?: string | null;
	}

	let { owner = null }: Props = $props();
	const registerMetricsProvider = getContext<
		((provider: () => GameRenderMetrics | null) => void) | undefined
	>('sidequest:registerMetrics');
	const registerShellBridge = getContext<
		((bridge: GameShellControlsBridge) => () => void) | undefined
	>('sidequest:shellBridge');

	const hud = new HudState();

	let save = $state<CareerSaveData>(createDefaultCareerSave(TRACK_CATALOG));
	let muted = $state(platformAudio.muted);
	let appPhase = $state<AppPhase>('menu');
	let canvasControls: GameCanvasControls | null = null;
	let stateController: ReturnType<typeof createAccountStateController<CareerSaveData>> | null =
		null;
	let mounted = false;
	let activeRunToken: string | null = null;
	const ghostGuard = new AsyncRequestGuard<string>();
	const runTokenGuard = new AsyncRequestGuard<string>();

	let resultsSummary = $state<SessionResultSummary | null>(null);
	let sessionMedal = $state<MedalTier>('none');
	let sessionIsNewBest = $state(false);
	let sessionUnlockedTrackName = $state<string | null>(null);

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

	function issueNextRunToken(): void {
		const account = owner;
		const trackId = activeTrack.id;
		const mode = save.selectedMode;
		const boardKey = `${trackId}:${mode}`;
		const ticket = runTokenGuard.begin(`${account ?? ''}:${boardKey}`);
		activeRunToken = null;
		if (!account || account !== authState.user?.id) {
			return;
		}
		void authState.requestRunToken('kerb-racing', boardKey).then((token) => {
			const currentCtx = `${authState.user?.id ?? ''}:${activeTrack.id}:${save.selectedMode}`;
			if (mounted && token && runTokenGuard.isCurrent(ticket, currentCtx)) {
				activeRunToken = token;
			}
		});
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

		void syncNow().then(() => {
			if (mounted) {
				void hydrateSavedGhost(save.selectedTrackId, save.selectedMode);
			}
		});

		const handleOnline = (): void => {
			void syncNow();
		};
		const autoPauseIfRacing = (): void => {
			if (appPhase === 'racing') {
				appPhase = 'paused';
			}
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
		const unsubscribeAudio = platformAudio.subscribe((prefs) => {
			muted = prefs.muted;
		});
		window.addEventListener('online', handleOnline);
		window.addEventListener('blur', autoPauseIfRacing);
		document.addEventListener('visibilitychange', handleVisibilityChange);

		return () => {
			mounted = false;
			unsubscribeAudio();
			ghostGuard.invalidate();
			runTokenGuard.invalidate();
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
	const activeTuning = $derived(resolveVehicleTuning(save.selectedCarId, save.selectedHandling));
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

	function persistSave(nextSave: CareerSaveData): void {
		save = nextSave;
		stateController?.save(nextSave);
		void syncNow();
	}

	function startDrivingSession(): void {
		if (canvasControls?.isContextLost()) return;
		resultsSummary = null;
		sessionMedal = 'none';
		sessionIsNewBest = false;
		sessionUnlockedTrackName = null;
		canvasControls?.restart();
		void hydrateSavedGhost(activeTrack.id, save.selectedMode);
		issueNextRunToken();
		appPhase = 'racing';
	}

	function handleLapComplete(lapTimeSeconds: number): void {
		const outcome = recordLapCompletion(save, activeTrack, lapTimeSeconds, TRACK_CATALOG);
		persistSave(outcome.save);
		if (outcome.isNewBest) sessionIsNewBest = true;
		if (outcome.unlockedTrackId) {
			sessionUnlockedTrackName = getTrackById(outcome.unlockedTrackId).name;
		}
		if (owner && owner === authState.user?.id) {
			const token = activeRunToken;
			issueNextRunToken();
			submitVerifiedKerbScore({
				owner,
				trackId: activeTrack.id,
				mode: save.selectedMode,
				carId: save.selectedCarId,
				liveryId: save.selectedLiveryId,
				handling: save.selectedHandling,
				lapTimeSeconds,
				runToken: token
			});
		}
	}

	function handleBestGhostUpdated(lapTimeSeconds: number, samples: readonly GhostSample[]): void {
		saveOwnerTimeTrialGhost(owner, activeTrack.id, save.selectedMode, lapTimeSeconds, samples);
	}

	function handleSessionFinish(summary: SessionResultSummary): void {
		resultsSummary = summary;
		sessionMedal =
			summary.bestLapSeconds !== null
				? evaluateMedal(summary.bestLapSeconds, activeTrack.parTimes)
				: 'none';
		if (summary.mode === 'race') {
			const unlockOutcome = recordRaceFinishUnlock(
				save,
				activeTrack,
				summary.playerPosition,
				TRACK_CATALOG
			);
			persistSave(unlockOutcome.save);
			if (unlockOutcome.unlockedTrackId) {
				sessionUnlockedTrackName = getTrackById(unlockOutcome.unlockedTrackId).name;
			}
			if (owner && owner === authState.user?.id && summary.bestLapSeconds !== null) {
				const token = activeRunToken;
				activeRunToken = null;
				runTokenGuard.invalidate();
				submitVerifiedKerbScore({
					owner,
					trackId: activeTrack.id,
					mode: summary.mode,
					carId: save.selectedCarId,
					liveryId: save.selectedLiveryId,
					handling: save.selectedHandling,
					lapTimeSeconds: summary.bestLapSeconds,
					playerPosition: summary.playerPosition,
					runToken: token
				});
			}
		}
		appPhase = 'results';
		if (!muted) {
			platformAudio.unlock();
			if (sessionMedal === 'gold') platformAudio.play('shared', 'star_3');
			else if (sessionMedal === 'silver') platformAudio.play('shared', 'star_2');
			else if (sessionMedal === 'bronze') platformAudio.play('shared', 'star_1');
		}
	}

	function handleTogglePause(): void {
		if (appPhase === 'racing') {
			appPhase = 'paused';
		} else if (appPhase === 'paused' && !canvasControls?.isContextLost()) {
			appPhase = 'racing';
		}
	}

	function handleToggleMute(): void {
		const next = !muted;
		muted = next;
		platformAudio.setMuted(next);
		persistSave({ ...save, muted: next });
	}

	function handleSelectTrack(id: string): void {
		ghostGuard.invalidate();
		runTokenGuard.invalidate();
		activeRunToken = null;
		persistSave({ ...save, selectedTrackId: id });
	}

	function handleSelectCar(id: CarId): void {
		persistSave({ ...save, selectedCarId: id });
	}

	function handleSelectLivery(id: LiveryId): void {
		persistSave({ ...save, selectedLiveryId: id });
	}

	function handleSelectHandling(id: HandlingPresetId): void {
		persistSave({ ...save, selectedHandling: id });
	}

	function handleSelectAtmosphere(mode: TrackAtmosphereMode): void {
		persistSave({ ...save, atmosphere: mode });
	}

	function handleSelectMode(mode: SessionMode): void {
		ghostGuard.invalidate();
		runTokenGuard.invalidate();
		activeRunToken = null;
		persistSave({ ...save, selectedMode: mode });
	}

	function handleSelectDirection(dir: TrackDirection): void {
		persistSave({ ...save, trackDirection: dir });
	}

	function handleSelectLaps(laps: RaceLapOption): void {
		persistSave({ ...save, raceLaps: laps });
	}

	function handleSelectAiDifficulty(aiDifficulty: AiDifficultyId): void {
		persistSave({ ...save, aiDifficulty });
	}

	function handleSelectGridRivals(gridRivals: number): void {
		persistSave({ ...save, gridRivals });
	}

	function handleSelectTransmission(transmission: TransmissionMode): void {
		persistSave({ ...save, transmission });
	}

	function handleToggleRacingLine(): void {
		persistSave({ ...save, racingLineEnabled: !save.racingLineEnabled });
	}

	function handleNextLevel(): void {
		if (!nextTrack) return;
		persistSave({ ...save, selectedTrackId: nextTrack.id });
		queueMicrotask(() => {
			startDrivingSession();
		});
	}
</script>

<svelte:head>
	<title>Kerb Racing — {activeTrack.name}</title>
</svelte:head>

<main class="relative h-full w-full overflow-hidden">
	<GameCanvas
		track={activeTrack}
		liveryHex={activeLivery.hex}
		tuning={activeTuning}
		atmosphere={save.atmosphere}
		mode={save.selectedMode}
		raceConfig={activeRaceConfig}
		phase={appPhase}
		{muted}
		{hud}
		onLapComplete={handleLapComplete}
		onBestGhostUpdated={handleBestGhostUpdated}
		onSessionFinish={handleSessionFinish}
		onPauseToggle={handleTogglePause}
		onMuteToggle={handleToggleMute}
		onControlsReady={(c: GameCanvasControls) => {
			canvasControls = c;
			if (c.getRenderMetrics) {
				registerMetricsProvider?.(c.getRenderMetrics);
			}
			void hydrateSavedGhost(activeTrack.id, save.selectedMode);
		}}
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
			{muted}
			onDriveNow={startDrivingSession}
			onOpenSelect={() => {
				appPhase = 'select';
			}}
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
			onSelectTrack={handleSelectTrack}
			onSelectCar={handleSelectCar}
			onSelectLivery={handleSelectLivery}
			onSelectHandling={handleSelectHandling}
			onSelectAtmosphere={handleSelectAtmosphere}
			onSelectMode={handleSelectMode}
			onSelectDirection={handleSelectDirection}
			onSelectLaps={handleSelectLaps}
			onSelectAiDifficulty={handleSelectAiDifficulty}
			onSelectGridRivals={handleSelectGridRivals}
			onSelectTransmission={handleSelectTransmission}
			onToggleRacingLine={handleToggleRacingLine}
			onLaunch={startDrivingSession}
			onBack={() => {
				appPhase = 'menu';
			}}
		/>
	{:else if appPhase === 'racing' || appPhase === 'paused'}
		<RaceHud
			track={activeTrack}
			{hud}
			onTogglePause={handleTogglePause}
			onToggleMute={handleToggleMute}
			onCycleCamera={() => canvasControls?.cycleCamera()}
			onTouchChange={(touch: TouchInputOverride | null) => canvasControls?.setTouchInput(touch)}
		/>

		{#if appPhase === 'paused'}
			<PauseModal
				{muted}
				canFinishEarly={hud.completedLapsCount > 0}
				onResume={handleTogglePause}
				onRestart={startDrivingSession}
				onToggleMute={handleToggleMute}
				onFinishEarly={() => canvasControls?.finishEarly()}
				onQuitToMenu={() => {
					appPhase = 'menu';
				}}
			/>
		{/if}
	{:else if appPhase === 'results' && resultsSummary}
		<RaceResults
			track={activeTrack}
			summary={resultsSummary}
			medalEarned={sessionMedal}
			isNewBest={sessionIsNewBest}
			unlockedTrackName={sessionUnlockedTrackName}
			hasNextTrack={canAdvanceNext}
			onRetry={startDrivingSession}
			onNextLevel={handleNextLevel}
			onBackToMenu={() => {
				appPhase = 'menu';
			}}
		/>
	{/if}
</main>
