<script lang="ts">
	import { onMount } from 'svelte';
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
	import { loadCareerSave, saveCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
	import type {
		CareerSaveData,
		MedalTier,
		SessionMode,
		TrackAtmosphereMode
	} from '#lib/games/kerb-racing/progression/types.js';
	import type { TouchInputOverride } from '#lib/platform/input/types.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { GAME_CATALOG } from '#lib/platform/game-catalog.js';
	import GameAccessGate from '#lib/platform/ui/GameAccessGate.svelte';

	const kerbGameManifest = GAME_CATALOG.find((game) => game.slug === 'kerb-racing')!;
	import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import GameCanvas from '#lib/games/kerb-racing/ui/GameCanvas.svelte';
	import LevelSelect from '#lib/games/kerb-racing/ui/LevelSelect.svelte';
	import MainMenu from '#lib/games/kerb-racing/ui/MainMenu.svelte';
	import PauseModal from '#lib/games/kerb-racing/ui/PauseModal.svelte';
	import RaceHud from '#lib/games/kerb-racing/ui/RaceHud.svelte';
	import RaceResults from '#lib/games/kerb-racing/ui/RaceResults.svelte';

	const hud = new HudState();

	let save = $state<CareerSaveData>(createDefaultCareerSave(TRACK_CATALOG));
	let appPhase = $state<AppPhase>('menu');
	let canvasControls: GameCanvasControls | null = null;

	let resultsSummary = $state<SessionResultSummary | null>(null);
	let sessionMedal = $state<MedalTier>('none');
	let sessionIsNewBest = $state(false);
	let sessionUnlockedTrackName = $state<string | null>(null);

	onMount(() => {
		save = loadCareerSave(window.sessionStorage, TRACK_CATALOG);
		void authState.refresh().then(async () => {
			if (authState.user && authState.online) {
				const previousSave = save;
				const synced = await authState.syncLocalKerbCareer();
				if (synced && save === previousSave) {
					save = synced;
				}
			}
		});
	});

	const activeTrack = $derived(getTrackById(save.selectedTrackId));
	const activeCar = $derived(getCarSpec(save.selectedCarId));
	const activeLivery = $derived(getLivery(save.selectedLiveryId));
	const activeHandling = $derived(getHandlingPreset(save.selectedHandling));
	const activeTuning = $derived(resolveVehicleTuning(save.selectedCarId, save.selectedHandling));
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
		if (typeof window !== 'undefined') {
			saveCareerSave(nextSave, window.sessionStorage);
			if (authState.user && authState.online) {
				void authState.syncLocalKerbCareer();
			}
		}
	}

	function startDrivingSession(): void {
		resultsSummary = null;
		sessionMedal = 'none';
		sessionIsNewBest = false;
		sessionUnlockedTrackName = null;
		canvasControls?.restart();
		appPhase = 'racing';
	}

	function handleLapComplete(lapTimeSeconds: number): void {
		const outcome = recordLapCompletion(save, activeTrack, lapTimeSeconds, TRACK_CATALOG);
		persistSave(outcome.save);
		if (outcome.isNewBest) sessionIsNewBest = true;
		if (outcome.unlockedTrackId) {
			sessionUnlockedTrackName = getTrackById(outcome.unlockedTrackId).name;
		}
		if (authState.user) {
			void authState.submitKerbRecord({
				trackId: activeTrack.id,
				mode: save.selectedMode,
				carId: save.selectedCarId,
				liveryId: save.selectedLiveryId,
				handling: save.selectedHandling,
				lapTimeSeconds
			});
		}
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
			if (authState.user && summary.bestLapSeconds !== null) {
				void authState.submitKerbRecord({
					trackId: activeTrack.id,
					mode: summary.mode,
					carId: save.selectedCarId,
					liveryId: save.selectedLiveryId,
					handling: save.selectedHandling,
					lapTimeSeconds: summary.bestLapSeconds,
					playerPosition: summary.playerPosition
				});
			}
		}
		appPhase = 'results';
	}

	function handleTogglePause(): void {
		if (appPhase === 'racing') {
			appPhase = 'paused';
		} else if (appPhase === 'paused') {
			appPhase = 'racing';
		}
	}

	function handleToggleMute(): void {
		persistSave({ ...save, muted: !save.muted });
	}

	function handleSelectTrack(id: string): void {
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
		persistSave({ ...save, selectedMode: mode });
	}

	function handleNextLevel(): void {
		if (!nextTrack) return;
		persistSave({ ...save, selectedTrackId: nextTrack.id });
		// Allow reactive track swap before restarting session on next frame
		queueMicrotask(() => {
			startDrivingSession();
		});
	}
</script>

<svelte:head>
	<title>Kerb Racing — {activeTrack.name}</title>
</svelte:head>

<GameAccessGate game={kerbGameManifest}>
	<main class="relative h-dvh w-dvw overflow-hidden">
		<GameCanvas
			track={activeTrack}
			liveryHex={activeLivery.hex}
			tuning={activeTuning}
			atmosphere={save.atmosphere}
			mode={save.selectedMode}
			phase={appPhase}
			muted={save.muted}
			{hud}
			onLapComplete={handleLapComplete}
			onSessionFinish={handleSessionFinish}
			onPauseToggle={handleTogglePause}
			onMuteToggle={handleToggleMute}
			onControlsReady={(c: GameCanvasControls) => {
				canvasControls = c;
			}}
		/>

		{#if appPhase === 'menu'}
			<MainMenu
				track={activeTrack}
				car={activeCar}
				livery={activeLivery}
				handling={activeHandling}
				mode={save.selectedMode}
				record={activeRecord}
				muted={save.muted}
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
				records={save.records}
				onSelectTrack={handleSelectTrack}
				onSelectCar={handleSelectCar}
				onSelectLivery={handleSelectLivery}
				onSelectHandling={handleSelectHandling}
				onSelectAtmosphere={handleSelectAtmosphere}
				onSelectMode={handleSelectMode}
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
					muted={save.muted}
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
</GameAccessGate>
