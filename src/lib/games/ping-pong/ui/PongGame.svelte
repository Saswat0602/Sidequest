<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { platformAudio } from '#lib/platform/audio/audio-engine.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameShellControlsBridge } from '#lib/platform/engine/types.js';
	import NextGameActions from '#lib/platform/ui/NextGameActions.svelte';
	import {
		getResilientSessionStorage,
		readRawStorage,
		writeRawStorage
	} from '#lib/platform/storage/json-storage.js';
	import { parseSave, type PongSave } from '../progression/state.js';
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
	const registerShellBridge = getContext<
		((bridge: GameShellControlsBridge) => () => void) | undefined
	>('sidequest:shellBridge');
	let { owner }: { owner: string | null } = $props();
	let save = $state(parseSave({})),
		muted = $state(platformAudio.muted),
		phase = $state<'setup' | 'play' | 'pause' | 'result'>('setup');
	let match = $state.raw<Match | null>(null),
		score = $state([0, 0]),
		rally = $state(0),
		best = $state(0);
	const players = [
		{ label: 'Solo vs AI', value: 'solo' },
		{ label: 'Local versus', value: 'duo' }
	] as const;
	const difficulties = { rookie: 'Rookie', pro: 'Pro', overlord: 'Overlord' } as const;
	const difficultyOptions = ['rookie', 'pro', 'overlord'] as const;
	const rules = { classic: 'Classic', overdrive: 'Overdrive' } as const;
	const ruleOptions = ['classic', 'overdrive'] as const;
	const targetScores = [5, 7, 11] as const;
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
		activeSettings.mode === 'duo' ? 'Player 2' : 'CPU ' + difficulties[activeSettings.ai]
	);
	let id = '',
		ready = $state(false),
		alive = true,
		pending: Promise<void> = Promise.resolve(),
		syncMessage = $state('');
	const storage = getResilientSessionStorage();
	function key() {
		return 'sq_game_v1_ping-pong/' + (owner ?? 'guest');
	}
	function current() {
		return alive && (authState.user?.id ?? null) === owner;
	}
	async function sync(upload: boolean) {
		if (!owner || authState.user?.id !== owner) return;
		const snapshot = readRawStorage(key(), storage);
		const body = JSON.stringify({ ...save, winIds: pendingWins() });
		try {
			const res = await fetch('/api/games/ping-pong/state', {
				method: upload ? 'PUT' : 'GET',
				headers: { 'Content-Type': 'application/json', 'X-Sidequest-Account': owner },
				body: upload ? body : undefined,
				keepalive: upload
			});
			if (!res.ok) throw new Error('sync');
			const data = (await res.json()) as { envelope?: { state: unknown } };
			if (!data.envelope) throw new Error('offline');
			if (authState.user?.id !== owner || readRawStorage(key(), storage) !== snapshot) return;
			save = parseSave(data.envelope.state);
			writeRawStorage(key(), save, storage);
			writeRawStorage(key() + '/pending', [], storage);
			writeRawStorage(key() + '/dirty', false, storage);
			syncMessage = '';
			await authState.refreshAccountOverview();
		} catch {
			if (current()) syncMessage = 'Cloud sync pending';
		}
	}
	function pendingWins(): string[] {
		try {
			const winIds: unknown = JSON.parse(readRawStorage(key() + '/pending', storage) ?? '[]');
			return parseSave({ winIds }).winIds;
		} catch {
			return [];
		}
	}
	function persist() {
		writeRawStorage(key(), save, storage);
		if (owner) {
			writeRawStorage(key() + '/dirty', true, storage);
			pending = pending.then(() => sync(true));
		}
	}
	function restore() {
		pending = pending.then(() => sync(readRawStorage(key() + '/dirty', storage) === 'true'));
		return pending;
	}
	onMount(() => {
		try {
			save = parseSave(JSON.parse(readRawStorage(key(), storage) ?? '{}'));
		} catch {
			save = parseSave({});
		}
		void restore().finally(() => {
			if (alive) ready = true;
		});
		const retry = () => void restore();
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
				if (match) start();
			},
			onMuteToggle: () => {
				const next = !muted;
				muted = next;
				platformAudio.setMuted(next);
				set('muted', next);
			}
		});
		const unsubscribeAudio = platformAudio.subscribe((prefs) => {
			muted = prefs.muted;
		});
		window.addEventListener('online', retry);
		return () => {
			alive = false;
			unsubscribeAudio();
			unregisterBridge?.();
			window.removeEventListener('online', retry);
		};
	});
	function start() {
		id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
			n.toString(16).padStart(2, '0')
		).join('');
		match = new Match({ ...save });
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
	$effect(() => {
		platformAudio.setSlowMo(phase === 'pause');
		if (phase === 'setup' || phase === 'result') {
			platformAudio.stopBgm(0.35);
		}
	});
	function update() {
		if (!match) return;
		score[0] = match.pads[0].score;
		score[1] = match.pads[1].score;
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
		platformAudio.stopBgm(0.4);
		if (match.winner === 0) {
			platformAudio.play('pingpong', 'match_win');
		}
		if (match.settings.mode === 'solo') {
			save.bestRally = Math.max(save.bestRally, best);
			if (match.winner === 0) {
				save.winIds = [...save.winIds, id];
				if (owner) writeRawStorage(key() + '/pending', [...pendingWins(), id], storage);
			}
			persist();
		}
	}
	function smash(side: number, event: MouseEvent) {
		if (event.detail > 0 && event.currentTarget instanceof HTMLButtonElement)
			event.currentTarget.blur();
		match?.smash(side);
	}
	function set<K extends keyof PongSave>(k: K, value: PongSave[K]) {
		save[k] = value;
		persist();
	}
</script>

<main class="pong-cabinet" class:pong-active={phase !== 'setup'}>
	<header class="pong-title">
		<p>Arcade table tennis</p>
		<h1>Ping <span>Pong</span></h1>
	</header>

	{#if phase === 'setup'}
		<div class="pong-setup">
			<div class="pong-machine">
				<div class="pong-marquee">
					<span>{save.rules}</span>
					<span>First to {save.target}</span>
				</div>
				<div class="pong-dial" aria-hidden="true">
					<div class="pong-preview">
						<span class="pong-preview-table">
							<span class="pong-net"></span>
						</span>
						<span class="pong-preview-paddle"></span>
						<span class="pong-preview-paddle pong-preview-right"></span>
						<span class="pong-preview-streak"></span>
						<span class="pong-preview-ball"></span>
					</div>
				</div>
				<section class="pong-record" aria-labelledby="pong-record-title">
					<h2 id="pong-record-title">Personal records</h2>
					<span><strong>{save.winIds.length}</strong> Solo wins</span>
					<span><strong>{save.bestRally}</strong> Best rally</span>
				</section>
			</div>

			<section class="pong-settings" aria-labelledby="pong-setup-title">
				<h2 id="pong-setup-title">Match setup</h2>
				<fieldset>
					<legend>Players</legend>
					<div class="pong-options">
						{#each players as player (player.value)}
							<button
								aria-pressed={save.mode === player.value}
								onclick={() => set('mode', player.value)}
							>
								{player.label}
							</button>
						{/each}
					</div>
				</fieldset>
				{#if save.mode === 'solo'}
					<fieldset>
						<legend>Opponent</legend>
						<div class="pong-options">
							{#each difficultyOptions as difficulty (difficulty)}
								<button aria-pressed={save.ai === difficulty} onclick={() => set('ai', difficulty)}>
									{difficulties[difficulty]}
								</button>
							{/each}
						</div>
					</fieldset>
				{/if}
				<fieldset>
					<legend>Rules</legend>
					<div class="pong-options">
						{#each ruleOptions as rule (rule)}
							<button aria-pressed={save.rules === rule} onclick={() => set('rules', rule)}>
								{rules[rule]}
							</button>
						{/each}
					</div>
				</fieldset>
				<fieldset>
					<legend>First to</legend>
					<div class="pong-options">
						{#each targetScores as target (target)}
							<button aria-pressed={save.target === target} onclick={() => set('target', target)}>
								{target}
							</button>
						{/each}
					</div>
				</fieldset>
				<button class="pong-start" disabled={!ready} onclick={start}>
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
					<span>{match.settings.rules}</span>
					<span>First to {match.settings.target}</span>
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
					{:else}
						<div class="pong-overlay">
							<div class="pong-dialog">
								<h2>
									{phase === 'pause'
										? 'Paused'
										: match.winner === 0
											? 'Player 1 wins'
											: opponent + ' wins'}
								</h2>
								{#if phase === 'result'}<p>{score[0]} – {score[1]} · Best rally {best}</p>{/if}
								<div class="pong-dialog-actions">
									{#if phase === 'pause'}
										<button class="pong-start" onclick={() => (phase = 'play')}>Resume</button>
									{/if}
									<button class={phase === 'result' ? 'pong-start' : 'pong-switch'} onclick={start}>
										{phase === 'result' ? 'Rematch' : 'Restart'}
									</button>
									<button class="pong-switch" onclick={() => (phase = 'setup')}>Match setup</button>
								</div>
								{#if phase === 'result'}
									<NextGameActions currentSlug="ping-pong" />
								{/if}
							</div>
						</div>
					{/if}
				</div>
			</div>
			<div class="pong-control-deck">
				<button
					class="pong-smash"
					aria-label="Player 1 smash"
					aria-disabled={phase !== 'play' || hud.cooldown[0] > 0}
					onclick={(event) => phase === 'play' && smash(0, event)}
				>
					<span>P1 Smash</span>
					<strong>{hud.cooldown[0] > 0 ? hud.cooldown[0].toFixed(1) + ' s' : 'Ready'}</strong>
					<meter
						aria-label="Player 1 smash charge"
						min="0"
						max={SMASH_COOLDOWN}
						value={SMASH_COOLDOWN - hud.cooldown[0]}
					></meter>
				</button>
				<div class="pong-rally">
					<strong>{rally} rally</strong>
					<span>Best {best}</span>
					{#if phase === 'play'}<button class="pong-switch" onclick={() => (phase = 'pause')}>
							Pause
						</button>{/if}
				</div>
				{#if match.settings.mode === 'duo'}
					<button
						class="pong-smash pong-smash-right"
						aria-label="Player 2 smash"
						aria-disabled={phase !== 'play' || hud.cooldown[1] > 0}
						onclick={(event) => phase === 'play' && smash(1, event)}
					>
						<span>P2 Smash</span>
						<strong>{hud.cooldown[1] > 0 ? hud.cooldown[1].toFixed(1) + ' s' : 'Ready'}</strong>
						<meter
							aria-label="Player 2 smash charge"
							min="0"
							max={SMASH_COOLDOWN}
							value={SMASH_COOLDOWN - hud.cooldown[1]}
						></meter>
					</button>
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
		{#if activeSettings.mode === 'duo'}
			<kbd>W</kbd> <kbd>S</kbd> and <kbd>Space</kbd> for P1 · <kbd>↑</kbd> <kbd>↓</kbd> and
			<kbd>Enter</kbd> for P2 · Drag on either side on touchscreens
		{:else}
			<kbd>W</kbd> <kbd>S</kbd> or drag to move · <kbd>Space</kbd> or tap to smash
		{/if}
	</p>
	{#if syncMessage}<p class="pong-sync" role="status">{syncMessage}</p>{/if}
</main>
