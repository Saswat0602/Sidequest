<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
	import NextGameActions from '#lib/platform/ui/NextGameActions.svelte';
	import { RhythmAudio } from '../audio/rhythm.js';
	import { DashRun } from '../game/run.js';
	import {
		stages,
		type Stage,
		type StageDifficulty,
		type StageMechanicTag
	} from '../game/stages.js';
	import { createDashProgress } from '../progression/client.js';
	import {
		countDashCoins,
		dashSaveDescriptor,
		dashScore,
		runnerColors,
		type DashSave
	} from '../progression/save.js';
	import { getDashThemeAccent } from '../renderer/themes.js';
	import Playfield from './Playfield.svelte';
	import StageLeaderboard from './StageLeaderboard.svelte';
	import './neon-dash.css';

	type DifficultyFilter = 'All' | StageDifficulty;
	const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = [
		'All',
		'Normal',
		'Hard',
		'Expert',
		'Insane'
	];
	const MECHANIC_LABELS: Readonly<Record<StageMechanicTag, string>> = {
		bounce: 'Bounce',
		gravity: 'Gravity',
		speed: 'Speed',
		glide: 'Glide',
		'flip-ring': 'Flip Ring',
		saws: 'Saws',
		turbo: 'Turbo',
		slow: 'Slow'
	};

	const registerShellBridge = getContext<
		((bridge: GameShellControlsBridge) => () => void) | undefined
	>('sidequest:shellBridge');
	let { owner }: { owner: string | null } = $props();
	let save = $state(dashSaveDescriptor.createDefault());
	let muted = $state(platformAudio.muted);
	let phase = $state<'menu' | 'play' | 'pause' | 'clear'>('menu');
	let run = $state.raw<DashRun | null>(null);
	let practice = $state(false);
	let checkpoint = $state.raw<DashRun | null>(null);
	let attempt = $state(1);
	let progress = $state(0);
	let runCoins = $state(0);
	let difficultyFilter = $state<DifficultyFilter>('All');
	let crashed = $state(false);
	let beat = $state(false);
	let ready = $state(false);
	let boardsOpen = $state(false);
	let ranked: ReturnType<typeof createRankedRun> | undefined;
	const audio = new RhythmAudio();
	let saves: ReturnType<typeof createDashProgress> | undefined;
	let mounted = false;
	const colors = Object.keys(runnerColors) as (keyof typeof runnerColors)[];
	const visibleStages = $derived(
		difficultyFilter === 'All'
			? stages
			: stages.filter((stage) => stage.difficulty === difficultyFilter)
	);

	async function sync() {
		const merged = await saves?.sync();
		if (merged && mounted) {
			save = merged;
			await authState.refreshAccountOverview();
		}
	}

	onMount(() => {
		mounted = true;
		const account = owner;
		ranked = createRankedRun('neon-dash', account, authState);
		saves = createDashProgress(account, () => (authState.user?.id ?? null) === account);
		save = saves.load();
		void sync().finally(() => {
			if (mounted) ready = true;
		});
		const retrySync = () => void sync();
		const unregisterBridge = registerShellBridge?.({
			canPause: () => phase === 'play' || phase === 'pause',
			isPaused: () => phase === 'pause',
			canRestart: () => run !== null && phase !== 'menu',
			isMuted: () => muted,
			handlesOwnShortcuts: {
				get pause() {
					return phase === 'play';
				},
				get restart() {
					return phase === 'play';
				}
			},
			onPauseToggle: () => {
				if (phase === 'play') phase = 'pause';
				else if (phase === 'pause') phase = 'play';
			},
			onRestart: retry,
			onMuteToggle: () => {
				const next = !muted;
				muted = next;
				platformAudio.setMuted(next);
				commit({ ...save, muted: next });
			}
		});
		const unsubscribeAudio = platformAudio.subscribe((prefs) => {
			muted = prefs.muted;
		});
		window.addEventListener('online', retrySync);
		return () => {
			mounted = false;
			ranked?.dispose();
			unsubscribeAudio();
			unregisterBridge?.();
			window.removeEventListener('online', retrySync);
			audio.dispose();
		};
	});

	$effect(() => {
		audio.setPaused(phase === 'pause');
		if (phase === 'menu' || phase === 'clear') {
			audio.stopBgm();
		}
	});

	function commit(next: DashSave) {
		save = next;
		saves?.save(next);
		void sync();
	}

	function begin(stage: Stage, nextAttempt = 1) {
		audio.enable();
		attempt = nextAttempt;
		if (nextAttempt === 1 || !practice || checkpoint?.stage !== stage) checkpoint = null;
		run = checkpoint?.checkpoint() ?? new DashRun(stage, practice);
		progress = run.percent;
		runCoins = countDashCoins(run.coinMask);
		crashed = false;
		beat = false;
		phase = 'play';
		if (!run.practice) ranked?.start(stage.id);
	}

	function update() {
		if (!run) return;
		progress = run.percent;
		runCoins = countDashCoins(run.coinMask);
		beat = ((run.elapsed * run.stage.bpm) / 60) % 1 < 0.18 && run.status === 'running';
	}

	function end() {
		if (!run) return;
		update();
		crashed = run.status === 'crashed';
		if (!crashed) phase = 'clear';
		if (run.practice) return;
		const stageId = run.stage.id;
		const value = run.percent;
		const nextCoins = (save.coins[stageId] | run.coinMask) & 0x7;
		const improvedCoins = nextCoins !== save.coins[stageId];
		const improvedPct = value > save.records[stageId];
		if (!improvedPct && !improvedCoins) return;
		commit({
			...save,
			records: improvedPct ? { ...save.records, [stageId]: value } : save.records,
			coins: improvedCoins ? { ...save.coins, [stageId]: nextCoins } : save.coins
		});
		if (improvedPct) {
			void ranked?.finish(dashScore(stageId, value, undefined, run.inputEvents));
		}
	}

	function retry() {
		if (run) begin(run.stage, attempt + 1);
	}

	function handleRestartClick(event: MouseEvent) {
		if (event.detail > 0 && event.currentTarget instanceof HTMLButtonElement) {
			event.currentTarget.blur();
		}
		retry();
	}

	function mark(event: MouseEvent) {
		if (event.currentTarget instanceof HTMLButtonElement) event.currentTarget.blur();
		if (run?.practice && run.status === 'running') checkpoint = run.checkpoint();
	}
	function exit() {
		checkpoint = null;
		run = null;
		phase = 'menu';
	}
</script>

<main class="dash" class:dash-active={phase !== 'menu'}>
	<header class="dash-title">
		<p>Rhythm platformer</p>
		<h1>Neon <span>Dash</span></h1>
	</header>

	{#if phase === 'menu'}
		<div class="dash-grid">
			<div class="dash-illustration" aria-hidden="true">
				<div class="dash-rail">
					<span class="dash-block"></span><span class="dash-spikes"></span>
					<span class="dash-ring"></span><span
						class="dash-cube"
						style:--runner={runnerColors[save.color].hex}
					></span>
				</div>
			</div>
			<section class="dash-setup" aria-labelledby="dash-stages">
				<h2 id="dash-stages">Choose a stage ({stages.length})</h2>
				<div class="dash-filters" role="tablist" aria-label="Filter stages by difficulty">
					{#each DIFFICULTY_FILTERS as tier (tier)}
						<button
							type="button"
							role="tab"
							aria-selected={difficultyFilter === tier}
							data-testid={`dash-filter-${tier.toLowerCase()}`}
							class:dash-filter-active={difficultyFilter === tier}
							onclick={() => (difficultyFilter = tier)}
						>
							{tier}
						</button>
					{/each}
				</div>
				<label class="dash-practice">
					<input type="checkbox" bind:checked={practice} /> Practice mode
					<small>Checkpoints · No scores</small>
				</label>
				{#each visibleStages as stage (stage.id)}
					<button
						class="dash-stage"
						data-testid={`dash-stage-${stage.id}`}
						style:--stage-theme={getDashThemeAccent(stage.theme)}
						disabled={!ready}
						onclick={() => begin(stage)}
					>
						<span class="dash-bpm">
							<span class="dash-swatch" aria-hidden="true"></span>
							{stage.difficulty} · {stage.bpm} BPM
						</span>
						<strong>{stage.name}</strong>
						<span class="dash-coins" aria-label="{countDashCoins(save.coins[stage.id])} of 3 coins">
							{#if stage.obstacles.some((o) => o.type === 'coin')}
								◆ {countDashCoins(save.coins[stage.id])}/3
							{/if}
						</span>
						<span class="dash-tagline">{stage.tagline}</span>
						<span class="dash-chips">
							{#each stage.mechanics.slice(0, 3) as tag (tag)}
								<span class="dash-chip">{MECHANIC_LABELS[tag]}</span>
							{/each}
						</span>
						<span class="dash-best">Best {save.records[stage.id]}%</span>
						<meter
							aria-label={stage.name + ' best completion'}
							min="0"
							max="100"
							value={save.records[stage.id]}
						></meter>
					</button>
				{/each}
				<fieldset class="dash-colors">
					<legend>Runner color</legend>
					{#each colors as color (color)}
						<button
							disabled={!ready}
							style:--runner={runnerColors[color].hex}
							aria-label={runnerColors[color].label}
							aria-pressed={save.color === color}
							onclick={() => commit({ ...save, color })}
						></button>
					{/each}
				</fieldset>
			</section>
		</div>
		<details class="dash-boards" bind:open={boardsOpen}>
			<summary>Public stage leaderboards</summary>
			{#if boardsOpen}
				<StageLeaderboard refreshNonce={0} />
			{/if}
		</details>
		<ul class="dash-guide" aria-label="Course mechanics">
			<li>
				<span>◇</span>
				<div>
					<strong>Spikes & Saws</strong><small>Jump over hazards and spinning blades</small>
				</div>
			</li>
			<li>
				<span>○</span>
				<div>
					<strong>Rings & Flip Rings</strong><small>Bounce mid-air or invert gravity</small>
				</div>
			</li>
			<li>
				<span>▸</span>
				<div><strong>Glide Portals</strong><small>Hold to lift, release to descend</small></div>
			</li>
			<li>
				<span>↕</span>
				<div><strong>Gravity Portals</strong><small>Switch between floor and ceiling</small></div>
			</li>
			<li>
				<span>»</span>
				<div>
					<strong>Speed Gates</strong><small>Slow (0.8×), Normal, Fast, and Turbo (1.5×)</small>
				</div>
			</li>
		</ul>
	{:else if run}
		<section class="dash-run" aria-label="Stage">
			<div class="dash-hud">
				<div>
					<strong>{run.stage.name}</strong><span class:dash-beat={beat}>{run.stage.bpm} BPM</span>
				</div>
				<div>
					{#if run.stage.obstacles.some((o) => o.type === 'coin')}
						<span data-testid="dash-run-coins">◆ {runCoins}/3</span>
					{/if}
					<span>Attempt {attempt}</span><strong>{progress}%</strong>
				</div>
			</div>
			<progress class="dash-progress" aria-label="Stage progress" value={progress} max="100"
			></progress>
			<div class="dash-screen">
				{#key run}
					<Playfield
						{run}
						{audio}
						best={run.practice ? 0 : save.records[run.stage.id]}
						checkpointX={checkpoint?.x ?? -Infinity}
						color={runnerColors[save.color].hex}
						running={phase === 'play'}
						onupdate={update}
						onend={end}
						onretry={retry}
						onpause={() => (phase = 'pause')}
					/>
				{/key}
				{#if phase === 'pause' || phase === 'clear'}
					<div class="dash-overlay">
						<div class="dash-result">
							<h2>{phase === 'pause' ? 'Paused' : 'Stage clear'}</h2>
							{#if phase === 'clear'}<p>{run.stage.name} · 100% · Attempt {attempt}</p>{/if}
							<div class="dash-actions">
								{#if phase === 'pause'}
									<button class="dash-primary" onclick={() => (phase = 'play')}>Resume</button>
								{:else if stages.indexOf(run.stage) < stages.length - 1}
									<button
										class="dash-primary"
										onclick={() => run && begin(stages[stages.indexOf(run.stage) + 1])}
									>
										Next stage
									</button>
								{/if}
								<button onclick={phase === 'clear' ? () => run && begin(run.stage) : retry}>
									{phase === 'clear' ? 'Replay' : 'Restart'}
								</button>
								<button onclick={exit}>Stage select</button>
							</div>
							{#if phase === 'clear'}
								<NextGameActions currentSlug="neon-dash" />
							{/if}
						</div>
					</div>
				{:else if crashed}
					<span class="dash-retry" role="status">Retrying…</span>
				{/if}
			</div>
			<div class="dash-run-controls">
				<span>
					{run.practice
						? checkpoint
							? 'Practice · ' + checkpoint.percent + '% checkpoint'
							: 'Practice · No scores'
						: 'Best ' + save.records[run.stage.id] + '%'}
				</span>
				{#if phase === 'play'}
					<div class="dash-actions">
						{#if run.practice}
							<button disabled={crashed} onclick={mark}>Set checkpoint</button>
							{#if checkpoint}<button onclick={() => (checkpoint = null)}>
									Clear checkpoint
								</button>{/if}
						{/if}
						<button onclick={() => (phase = 'pause')}>Pause</button>
						<button onclick={handleRestartClick}>Restart</button>
						<button onclick={exit}>Stage select</button>
					</div>
				{/if}
			</div>
		</section>
	{/if}
	<p class="dash-hint"><kbd>Space</kbd> <kbd>W</kbd> <kbd>↑</kbd> or tap the playfield to jump</p>
</main>
