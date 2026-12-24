<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import { createAccountStateController } from '#lib/platform/progression/game-storage.js';
	import {
		CUP_TIERS,
		DIFFICULTY_LABELS,
		TABLE_THEME_LABELS,
		buildSetupFieldsets,
		generateMatchId,
		parseSave,
		pongSaveDescriptor,
		recordCupOutcome,
		recordSoloWin,
		resolveMatchSettings,
		type CupTier,
		type PlayType,
		type PongSave
	} from '../progression/state.js';
	import './cabinet.css';
	import {
		Match,
		powers,
		powerSymbols,
		powerColors,
		powerDescriptions,
		SMASH_COOLDOWN
	} from '../game/match.js';
	import Court from './Court.svelte';
	import PongResultOverlay from './PongResultOverlay.svelte';

	const registerShellBridge = getContext<
		((bridge: GameShellControlsBridge) => () => void) | undefined
	>('sidequest:shellBridge');
	let { owner }: { owner: string | null } = $props();
	let save = $state(parseSave({})),
		muted = $state(platformAudio.muted),
		phase = $state<'setup' | 'play' | 'pause' | 'result'>('setup'),
		playType = $state<PlayType>('solo'),
		activePlayType = $state<PlayType>('solo'),
		activeCupTier = $state<CupTier>(0),
		completedCupTier = $state<CupTier>(0);
	let match = $state.raw<Match | null>(null),
		score = $state<[number, number]>([0, 0]),
		rally = $state(0),
		best = $state(0);

	let hud = $state({
		serving: true,
		power: '',
		powerOwner: 0,
		cooldown: [0, 0],
		shield: [false, false],
		mega: [false, false]
	});

	const activeSettings = $derived(phase === 'setup' || !match ? save : match.settings);
	const opponent = $derived(
		activeSettings.mode === 'duo'
			? 'Player 2'
			: activePlayType === 'cup' && phase !== 'setup'
				? `Cup · ${DIFFICULTY_LABELS[activeSettings.ai]}`
				: `CPU ${DIFFICULTY_LABELS[activeSettings.ai]}`
	);
	const cupDisplayTier = $derived(save.cupCompleted ? 0 : save.cupTier);
	const setupFieldsets = $derived(buildSetupFieldsets(save, playType, selectPlayType, set));

	let id = '',
		ready = $state(false),
		alive = true,
		syncMessage = $state('');
	let saveController: ReturnType<typeof createAccountStateController<PongSave>> | null = null;

	async function syncNow(): Promise<void> {
		const merged = await saveController?.sync();
		if (!alive) return;
		if (merged) {
			save = merged;
			if (phase === 'setup' && playType !== 'cup') playType = merged.mode;
			syncMessage = '';
			await authState.refreshAccountOverview();
		} else if (owner && (authState.user?.id ?? null) === owner && !authState.online) {
			syncMessage = 'Cloud sync pending';
		}
	}

	function commit(next: PongSave): void {
		save = next;
		saveController?.save(next);
		void syncNow();
	}

	onMount(() => {
		const account = owner;
		saveController = createAccountStateController(
			pongSaveDescriptor,
			account,
			() => alive && (authState.user?.id ?? null) === account,
			{ online: () => authState.online }
		);
		save = saveController.load();
		playType = save.mode;
		void syncNow().finally(() => {
			if (alive) ready = true;
		});
		const retry = () => void syncNow();
		const unregisterBridge = registerShellBridge?.({
			canPause: () => phase === 'play' || phase === 'pause',
			isPaused: () => phase === 'pause',
			canRestart: () => match !== null && phase !== 'setup',
			isMuted: () => muted,
			handlesOwnShortcuts: {
				get pause() {
					return phase === 'play';
				}
			},
			onPauseToggle: () => {
				if (phase === 'play') phase = 'pause';
				else if (phase === 'pause') phase = 'play';
			},
			onRestart: () => {
				if (match) startMatch(activePlayType, activeCupTier);
			},
			onMuteToggle: () => {
				const next = !muted;
				muted = next;
				platformAudio.setMuted(next);
				set('muted', next);
			}
		});
		const unsubscribeAudio = platformAudio.subscribe((prefs) => (muted = prefs.muted));
		window.addEventListener('online', retry);
		return () => {
			alive = false;
			unsubscribeAudio();
			unregisterBridge?.();
			window.removeEventListener('online', retry);
		};
	});

	function startMatch(nextPlayType: PlayType, nextCupTier: CupTier): void {
		id = generateMatchId();
		activePlayType = nextPlayType;
		activeCupTier = nextCupTier;
		match = new Match(resolveMatchSettings(save, nextPlayType, nextCupTier));
		score = [0, 0];
		rally = 0;
		best = 0;
		hud = {
			serving: true,
			power: '',
			powerOwner: 0,
			cooldown: [0, 0],
			shield: [false, false],
			mega: [false, false]
		};
		phase = 'play';
		platformAudio.unlock();
		void platformAudio.playBgm('pingpong', 'bgm_lofi', 0.6);
	}

	function startFromSetup(): void {
		if (playType === 'cup') {
			const tier: CupTier = save.cupCompleted ? 0 : save.cupTier;
			if (save.cupCompleted) commit({ ...save, cupTier: 0, cupCompleted: false });
			startMatch('cup', tier);
			return;
		}
		startMatch(playType, save.cupTier);
	}

	$effect(() => {
		platformAudio.setSlowMo(phase === 'pause');
		if (phase === 'setup' || phase === 'result') platformAudio.stopBgm(0.35);
	});

	function update(): void {
		if (!match) return;
		score = [match.pads[0].score, match.pads[1].score];
		rally = match.rally;
		best = match.best;
		hud.serving = match.serve > 0;
		hud.power = match.powerTimer > 0 ? match.powerLabel : '';
		hud.powerOwner = match.powerOwner;
		for (let side = 0; side < 2; side++) {
			const pad = match.pads[side];
			hud.cooldown[side] = Math.ceil(pad.cooldown * 10) / 10;
			hud.shield[side] = pad.shield;
			hud.mega[side] = pad.mega > 0;
		}
		if (match.winner < 0 || phase !== 'play') return;
		phase = 'result';
		completedCupTier = activeCupTier;
		platformAudio.stopBgm(0.4);
		if (match.winner === 0) platformAudio.play('pingpong', 'match_win');
		if (activePlayType === 'solo') {
			commit(
				match.winner === 0
					? recordSoloWin(save, id, best)
					: { ...save, bestRally: Math.max(save.bestRally, best) }
			);
		} else if (activePlayType === 'cup') {
			const nextSave = recordCupOutcome(save, match.winner === 0, activeCupTier, best);
			if (nextSave !== save) commit(nextSave);
		}
	}

	function selectPlayType(next: PlayType): void {
		playType = next;
		if (next === 'solo' || next === 'duo') set('mode', next);
	}

	function smash(side: number, event: MouseEvent): void {
		if (event.detail > 0 && event.currentTarget instanceof HTMLButtonElement)
			event.currentTarget.blur();
		match?.smash(side);
	}

	function set<K extends keyof PongSave>(k: K, value: PongSave[K]): void {
		commit({ ...save, [k]: value });
	}
</script>

{#snippet smashControl(side: 0 | 1)}
	<button
		class="pong-smash"
		class:pong-smash-right={side === 1}
		aria-label="Player {side + 1} smash"
		aria-disabled={phase !== 'play' || hud.cooldown[side] > 0}
		onclick={(event) => phase === 'play' && smash(side, event)}
	>
		<span>P{side + 1} Smash</span>
		<strong>{hud.cooldown[side] > 0 ? hud.cooldown[side].toFixed(1) + ' s' : 'Ready'}</strong>
		<meter
			aria-label="Player {side + 1} smash charge"
			min="0"
			max={SMASH_COOLDOWN}
			value={SMASH_COOLDOWN - hud.cooldown[side]}
		></meter>
	</button>
{/snippet}

<main
	class="pong-cabinet"
	class:pong-active={phase !== 'setup'}
	data-table-theme={activeSettings.theme}
>
	<header class="pong-title">
		<p>Arcade table tennis</p>
		<h1>Ping <span>Pong</span></h1>
	</header>

	{#if phase === 'setup'}
		<div class="pong-setup">
			<div class="pong-machine">
				<div class="pong-marquee">
					<span>{save.rules} · {TABLE_THEME_LABELS[save.theme]}</span>
					<span>First to {save.target}</span>
				</div>
				<div class="pong-dial" aria-hidden="true">
					<div class="pong-preview">
						<span class="pong-preview-table"><span class="pong-net"></span></span>
						<span class="pong-preview-paddle"></span>
						<span class="pong-preview-paddle pong-preview-right"></span>
						<span class="pong-preview-streak"></span>
						<span class="pong-preview-ball"></span>
					</div>
				</div>
				<section class="pong-record" aria-labelledby="pong-record-title">
					<h2 id="pong-record-title">Personal records</h2>
					<span><strong>{save.soloWins}</strong> Solo wins</span>
					<span><strong>{save.bestRally}</strong> Best rally</span>
					<span><strong>{save.cupWins}</strong> Cup wins</span>
				</section>
			</div>

			<section class="pong-settings" aria-labelledby="pong-setup-title">
				<h2 id="pong-setup-title">Match setup</h2>
				{#each setupFieldsets as group, groupIdx (group.label)}
					<fieldset>
						<legend>{group.label}</legend>
						<div class="pong-options">
							{#each group.options as opt (opt.id)}
								<button aria-pressed={opt.active} onclick={opt.pick}>{opt.label}</button>
							{/each}
						</div>
					</fieldset>
					{#if groupIdx === 0 && playType === 'cup'}
						<fieldset>
							<legend>Cup ladder</legend>
							<div class="pong-cup-ladder" aria-live="polite">
								{#each CUP_TIERS as tierName, idx (tierName)}
									<span class:pong-cup-active={cupDisplayTier === idx}>
										{idx + 1}. {DIFFICULTY_LABELS[tierName]}
									</span>
								{/each}
							</div>
						</fieldset>
					{/if}
				{/each}
				<button class="pong-start" disabled={!ready} onclick={startFromSetup}>
					Start match <span aria-hidden="true">▶</span>
				</button>
			</section>
		</div>
	{:else if match}
		<section class="pong-machine pong-match" aria-label="Match">
			<div class="pong-scoreboard" aria-label="Scoreboard">
				<div class="pong-player pong-player-one">
					<span>Player 1</span><strong>{score[0]}</strong>
				</div>
				<div class="pong-match-format">
					<span>{match.settings.rules}</span><span>First to {match.settings.target}</span>
				</div>
				<div class="pong-player pong-player-two">
					<span>{opponent}</span><strong>{score[1]}</strong>
				</div>
			</div>
			<div class="pong-dial">
				<div class="pong-arena">
					{#key match}
						<Court
							{match}
							playing={phase === 'play'}
							{muted}
							theme={match.settings.theme}
							onchange={update}
							onpause={() => (phase = 'pause')}
						/>
					{/key}
					{#if phase === 'play'}
						{#if hud.serving}<span class="pong-serve">Serve incoming</span>{/if}
						{#if hud.power}
							<span class="pong-pickup" role="status">
								{hud.power} <small>· {hud.powerOwner === 0 ? 'Player 1' : opponent}</small>
							</span>
						{/if}
					{:else if phase === 'pause'}
						<div class="pong-overlay">
							<div class="pong-dialog">
								<h2>Paused</h2>
								<div class="pong-dialog-actions">
									<button class="pong-start" onclick={() => (phase = 'play')}>Resume</button>
									<button
										class="pong-switch"
										onclick={() => startMatch(activePlayType, activeCupTier)}
									>
										Restart
									</button>
									<button class="pong-switch" onclick={() => (phase = 'setup')}>Match setup</button>
								</div>
							</div>
						</div>
					{:else}
						<PongResultOverlay
							{match}
							{score}
							{best}
							{opponent}
							{activePlayType}
							{completedCupTier}
							onRematch={() => startMatch(activePlayType, activeCupTier)}
							onCupNext={() => startMatch('cup', save.cupTier)}
							onCupRetry={() => startMatch('cup', completedCupTier)}
							onCupReset={() => {
								commit({ ...save, cupTier: 0, cupCompleted: false });
								startMatch('cup', 0);
							}}
							onSetup={() => (phase = 'setup')}
						/>
					{/if}
				</div>
			</div>
			<div class="pong-control-deck">
				{@render smashControl(0)}
				<div class="pong-rally">
					<strong>{rally} rally</strong><span>Best {best}</span>
					{#if phase === 'play'}
						<button class="pong-switch" onclick={() => (phase = 'pause')}>Pause</button>
					{/if}
				</div>
				{#if match.settings.mode === 'duo'}
					{@render smashControl(1)}
				{:else}
					<div class="pong-cpu">
						<span>{opponent}</span><strong>
							{hud.shield[1] ? 'Shield active' : hud.mega[1] ? 'Mega paddle' : 'AI opponent'}
						</strong>
					</div>
				{/if}
			</div>
		</section>
	{/if}

	{#if activeSettings.rules === 'overdrive'}
		<section aria-label="Overdrive power-ups">
			<p class="pong-hint">Send the ball through a pickup to activate it.</p>
			<div class="pong-powerups">
				{#each powers as power, index (power)}
					<div class="pong-power" style:--power-color={powerColors[index]}>
						<span aria-hidden="true">{powerSymbols[index]}</span>
						<div><strong>{power}</strong><small>{powerDescriptions[index]}</small></div>
					</div>
				{/each}
			</div>
		</section>
	{/if}
	<p class="pong-hint">
		{#if playType === 'duo' || (phase !== 'setup' && activeSettings.mode === 'duo')}
			<kbd>W</kbd> <kbd>S</kbd> and <kbd>Space</kbd> for P1 · <kbd>↑</kbd> <kbd>↓</kbd> and
			<kbd>Enter</kbd> for P2 · Drag on either side on touchscreens
		{:else}
			<kbd>W</kbd> <kbd>S</kbd> or drag to move · <kbd>Space</kbd> or tap to smash
		{/if}
	</p>
	{#if syncMessage}<p class="pong-sync" role="status">{syncMessage}</p>{/if}
</main>
