import { afterEach, describe, expect, it, vi } from 'vitest';
import { SideQuestAudioEngine } from '#lib/platform/audio/audio-engine.js';

interface CreatedSourceSpy {
	loop: boolean;
	playbackRate: { value: number; setTargetAtTime?: ReturnType<typeof vi.fn> };
	start: ReturnType<typeof vi.fn>;
	stop: ReturnType<typeof vi.fn>;
	disconnect: ReturnType<typeof vi.fn>;
}

function createFakeAudioEnv() {
	const sources: CreatedSourceSpy[] = [];
	const filterFreq = {
		value: 20_000,
		setTargetAtTime: vi.fn((target: number) => {
			filterFreq.value = target;
		})
	};

	const fakeCtx = {
		state: 'running' as AudioContextState,
		currentTime: 10,
		destination: {},
		suspend: vi.fn(() => Promise.resolve()),
		resume: vi.fn(() => Promise.resolve()),
		decodeAudioData: vi.fn(() => Promise.resolve({ duration: 0.5 } as AudioBuffer)),
		createGain: vi.fn(() => ({
			gain: {
				value: 1,
				cancelScheduledValues: vi.fn(),
				setValueAtTime: vi.fn(),
				linearRampToValueAtTime: vi.fn(),
				exponentialRampToValueAtTime: vi.fn(),
				setTargetAtTime: vi.fn()
			},
			connect: vi.fn(),
			disconnect: vi.fn()
		})),
		createBiquadFilter: vi.fn(() => ({
			type: 'lowpass',
			frequency: filterFreq,
			connect: vi.fn()
		})),
		createStereoPanner: vi.fn(() => ({
			pan: { value: 0 },
			connect: vi.fn(),
			disconnect: vi.fn()
		})),
		createOscillator: vi.fn(() => ({
			type: 'triangle',
			frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
			connect: vi.fn(),
			start: vi.fn(),
			stop: vi.fn(),
			disconnect: vi.fn(),
			onended: null as (() => void) | null
		})),
		createBufferSource: vi.fn(() => {
			const rateParam = {
				value: 1,
				setTargetAtTime: vi.fn((target: number) => {
					rateParam.value = target;
				})
			};
			const src: CreatedSourceSpy = {
				loop: false,
				playbackRate: rateParam,
				start: vi.fn(),
				stop: vi.fn(),
				disconnect: vi.fn()
			};
			const full = {
				...src,
				buffer: null,
				connect: vi.fn(),
				onended: null as (() => void) | null
			};
			sources.push(full);
			return full;
		})
	};

	const mockManifest = {
		shared: {
			ui_click: {
				src: '/audio/shared/ui_click.wav',
				loop: false,
				volume: 0.75,
				jitter: 0,
				description: 'click'
			}
		},
		'neon-dash': {
			bgm_dash: {
				src: '/audio/neon-dash/bgm_dash.wav',
				loop: true,
				volume: 0.6,
				jitter: 0,
				description: 'bgm'
			},
			jump: {
				src: '/audio/neon-dash/jump.wav',
				loop: false,
				volume: 0.8,
				jitter: 0,
				description: 'jump'
			}
		},
		pacman: {
			intro_jingle: {
				src: '/audio/pacman/intro_jingle.ogg',
				loop: false,
				volume: 0.75,
				jitter: 0,
				description: 'intro'
			},
			siren_tier2: {
				src: '/audio/pacman/siren_tier2.ogg',
				loop: true,
				volume: 0.5,
				jitter: 0,
				description: 'later chase siren'
			},
			siren_eyes: {
				src: '/audio/pacman/siren_eyes.ogg',
				loop: true,
				volume: 0.5,
				jitter: 0,
				description: 'returning eyes'
			}
		},
		skyhook: {
			wind_loop: {
				src: '/audio/skyhook/wind_loop.wav',
				loop: true,
				volume: 0.5,
				jitter: 0,
				description: 'wind'
			}
		}
	};

	const fetchedUrls: string[] = [];
	const fetchSpy = vi.fn((url: string | URL | Request) => {
		const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
		fetchedUrls.push(u);
		if (u.endsWith('audio_manifest.json')) {
			return Promise.resolve(Response.json(mockManifest));
		}
		return Promise.resolve(new Response(new Uint8Array([1, 2, 3, 4]).buffer));
	});

	let contextConstructCount = 0;

	class MockAudioContext {
		constructor() {
			contextConstructCount += 1;
			return fakeCtx;
		}
	}

	vi.stubGlobal('window', {
		AudioContext: MockAudioContext
	});
	vi.stubGlobal('fetch', fetchSpy);

	return {
		fakeCtx,
		sources,
		filterFreq,
		fetchedUrls,
		getContextConstructCount: () => contextConstructCount
	};
}

describe('Side Quest Platform AudioEngine', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('preloads only shared + target game pack, plays cached SFX synchronously with pitch math, and evicts cleanly on releaseGame', async () => {
		const { sources, filterFreq, fetchedUrls } = createFakeAudioEnv();
		const engine = new SideQuestAudioEngine();
		engine.unlock();

		// Preloading neon-dash must NOT download skyhook assets
		await engine.preloadForGame('neon-dash');
		expect(fetchedUrls).toContain('/audio/shared/ui_click.wav');
		expect(fetchedUrls).toContain('/audio/neon-dash/jump.wav');
		expect(fetchedUrls).not.toContain('/audio/skyhook/wind_loop.wav');
		expect(engine.getCachedBufferCount()).toBe(3);

		// Cached SFX plays synchronously and scales playbackRate with combo
		const played = engine.play('neon-dash', 'jump', { combo: 5 });
		expect(played).toBe(true);
		expect(sources[0]?.playbackRate.value).toBeCloseTo(1.3, 3);
		expect(sources[0]?.start).toHaveBeenCalledWith(0);

		// Mute blocks playback until unmuted
		engine.setMuted(true);
		expect(engine.play('shared', 'ui_click')).toBe(false);
		expect(engine.playSynthTone({ fromFreq: 220, toFreq: 440, durationSec: 0.1 })).toBe(false);
		engine.setMuted(false);
		expect(engine.playSynthTone({ fromFreq: 220, toFreq: 440, durationSec: 0.1 })).toBe(true);

		// Lowpass ducking works cleanly
		await engine.playBgm('neon-dash', 'bgm_dash', 0.2);
		engine.setSlowMo(true);
		expect(filterFreq.value).toBe(650);
		engine.setSlowMo(false);
		expect(filterFreq.value).toBe(20_000);

		// Exiting game stops game BGM & loops and evicts neon-dash buffers while keeping shared warm
		await engine.playLoop('skyhook', 'wind_loop');
		expect(engine.getCachedBufferCount()).toBe(4);
		engine.releaseGame('neon-dash');
		expect(engine.getCachedBufferCount()).toBe(2); // shared/ui_click + skyhook/wind_loop remain
		engine.stopLoopsForPack('skyhook');
		engine.releasePack('skyhook');
		expect(engine.getCachedBufferCount()).toBe(1); // shared/ui_click stays warm
	});

	it.each(['siren_eyes', 'siren_tier2'] as const)(
		'loads Pac-Man %s on demand and releases it on exit',
		async (cue) => {
			const { sources, fetchedUrls } = createFakeAudioEnv();
			const engine = new SideQuestAudioEngine();
			engine.unlock();
			await engine.preloadForGame('pacman');
			expect(fetchedUrls).toContain('/audio/pacman/intro_jingle.ogg');
			const cueUrl = `/audio/pacman/${cue}.ogg`;
			expect(fetchedUrls).not.toContain(cueUrl);
			await engine.playLoop('pacman', cue);
			expect(fetchedUrls).toContain(cueUrl);
			expect(sources[0]?.start).toHaveBeenCalledOnce();
			engine.releaseGame('pacman');
			expect(engine.getCachedBufferCount()).toBe(1);
		}
	);

	it('cancels pending playBgm, playLoop, and preloadForGame when released mid-flight and resets slowMo on stop/release', async () => {
		const { sources, filterFreq, fetchedUrls } = createFakeAudioEnv();
		let releaseDelayedFetch!: () => void;
		const delayedBgmPromise = new Promise<Response>((resolve) => {
			releaseDelayedFetch = () => resolve(new Response(new Uint8Array([1, 2, 3, 4]).buffer));
		});
		let releaseSharedFetch!: () => void;
		const delayedSharedPromise = new Promise<Response>((resolve) => {
			releaseSharedFetch = () => resolve(new Response(new Uint8Array([1, 2, 3, 4]).buffer));
		});

		const baseFetch = globalThis.fetch;
		vi.stubGlobal(
			'fetch',
			vi.fn((url: string | URL | Request, init?: RequestInit) => {
				const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
				if (u.includes('/audio/neon-dash/bgm_dash')) {
					fetchedUrls.push(u);
					return delayedBgmPromise;
				}
				if (u.includes('/audio/shared/ui_click')) {
					fetchedUrls.push(u);
					return delayedSharedPromise;
				}
				return baseFetch(url, init);
			})
		);

		const engine = new SideQuestAudioEngine();
		engine.unlock();

		// 1. Start playBgm and playLoop while bgm_dash fetch is pending, then exit via releaseGame
		const pendingBgm = engine.playBgm('neon-dash', 'bgm_dash', 0.4);
		const pendingLoop = engine.playLoop('skyhook', 'wind_loop');
		engine.setSlowMo(true);
		expect(filterFreq.value).toBe(650);

		engine.releaseGame('neon-dash');
		expect(filterFreq.value).toBe(20_000); // releasePack resets leaked slowMo filter
		engine.stopLoop('skyhook', 'wind_loop');

		releaseDelayedFetch();
		releaseSharedFetch();
		expect(await pendingBgm).toBe(false);
		await pendingLoop;

		// Delayed decode must NOT start any AudioBufferSourceNode or refill neon-dash cache
		expect(sources.length).toBe(0);
		expect(engine.getCachedBufferCount()).toBe(0);

		// 2. Releasing during a manifest fetch aborts the game cue preload and one-shot cache miss.
		const manifest = Promise.withResolvers<Response>();
		const engine2 = new SideQuestAudioEngine();
		engine2.unlock();
		const preloadCalls: string[] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn((url: string | URL | Request, init?: RequestInit) => {
				const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
				preloadCalls.push(u);
				if (u === '/audio/neon-dash/manifest.json') return manifest.promise;
				return baseFetch(url, init);
			})
		);

		const preloadPromise = engine2.preloadForGame('neon-dash');
		expect(engine2.play('neon-dash', 'jump')).toBe(false);
		engine2.releaseGame('neon-dash');
		manifest.resolve(Response.json({ jump: { src: '/audio/neon-dash/jump.wav' } }));
		await preloadPromise;
		expect(preloadCalls).toContain('/audio/neon-dash/manifest.json');
		expect(preloadCalls).not.toContain('/audio/neon-dash/jump.wav');
		expect(sources).toHaveLength(0);

		// 3. stopBgm alone resets slowMo filter even if called directly
		await engine2.playBgm('neon-dash', 'bgm_dash', 0.1);
		engine2.setSlowMo(true);
		expect(filterFreq.value).toBe(650);
		engine2.stopBgm(0.1);
		expect(filterFreq.value).toBe(20_000);
	});

	it('caps concurrent decodes and discards active and queued game cues on release', async () => {
		const { fakeCtx, sources } = createFakeAudioEnv();
		const decode = Promise.withResolvers<AudioBuffer>();
		const baseFetch = globalThis.fetch;
		vi.stubGlobal('fetch', (url: string) => {
			if (url !== '/audio/shooter/manifest.json') return baseFetch(url);
			const entries = Object.fromEntries(
				['gun_pistol', 'gun_shotgun', 'gun_smg', 'gun_railgun', 'reload'].map((cue) => [
					cue,
					{ src: `/audio/shooter/${cue}.wav` }
				])
			);
			return Promise.resolve(Response.json(entries));
		});
		fakeCtx.decodeAudioData.mockReturnValue(decode.promise);
		const engine = new SideQuestAudioEngine();
		const preload = engine.preloadPack('shooter');
		await vi.waitFor(() => expect(fakeCtx.decodeAudioData).toHaveBeenCalledTimes(3));
		engine.releaseGame('shooter');
		decode.resolve({ duration: 0.5 } as AudioBuffer);
		await preload;
		expect(fakeCtx.decodeAudioData).toHaveBeenCalledTimes(3);
		expect(engine.getCachedBufferCount()).toBe(0);
		expect(sources).toHaveLength(0);
	});

	it('silences BGM and SFX while hidden without mutating persisted user mute preference or slowMo ducking', async () => {
		const { fakeCtx, filterFreq } = createFakeAudioEnv();
		const createdGains = fakeCtx.createGain.mock.results;
		const engine = new SideQuestAudioEngine();
		engine.unlock();

		await engine.preloadForGame('neon-dash');
		await engine.playBgm('neon-dash', 'bgm_dash', 0.1);
		engine.setSlowMo(true);
		expect(filterFreq.value).toBe(650);
		expect(engine.muted).toBe(false);

		const masterGainNode = createdGains[0]?.value as { gain: { value: number } };
		engine.setHiddenSilenced(true);
		expect(engine.isHiddenSilenced()).toBe(true);
		expect(fakeCtx.suspend).toHaveBeenCalledOnce();
		expect(engine.muted).toBe(false);
		expect(masterGainNode.gain.value).toBe(0);
		expect(engine.play('shared', 'ui_click')).toBe(false);
		expect(engine.playSynthTone({ fromFreq: 220, toFreq: 440, durationSec: 0.1 })).toBe(false);

		engine.setHiddenSilenced(false);
		expect(engine.isHiddenSilenced()).toBe(false);
		expect(fakeCtx.resume).toHaveBeenCalledOnce();
		expect(engine.muted).toBe(false);
		expect(filterFreq.value).toBe(650);
		expect(engine.play('shared', 'ui_click')).toBe(true);
		expect(engine.playSynthTone({ fromFreq: 220, toFreq: 440, durationSec: 0.1 })).toBe(true);
	});

	it('keeps audio silent until every renderer and visibility suspension has ended', () => {
		const { fakeCtx } = createFakeAudioEnv();
		const engine = new SideQuestAudioEngine();
		const restoreFirst = engine.suspendOutput();
		engine.unlock();
		const master = fakeCtx.createGain.mock.results[0]?.value as {
			gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
		};
		expect(master.gain.value).toBe(0);

		const restoreSecond = engine.suspendOutput();
		restoreFirst();
		restoreFirst();
		expect(master.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, fakeCtx.currentTime, 0.02);
		engine.setHiddenSilenced(true);
		restoreSecond();
		expect(master.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, fakeCtx.currentTime, 0.02);

		engine.setHiddenSilenced(false);
		expect(master.gain.setTargetAtTime).toHaveBeenLastCalledWith(
			engine.masterVolume,
			fakeCtx.currentTime,
			0.02
		);
		expect(engine.muted).toBe(false);
	});

	it('recovers suspended and WebKit interrupted states on unlock, flushes deferred BGM/loops, and notifies subscribers', async () => {
		const { fakeCtx, sources, getContextConstructCount } = createFakeAudioEnv();
		fakeCtx.state = 'suspended';
		fakeCtx.resume = vi.fn(() => {
			fakeCtx.state = 'running';
			return Promise.resolve();
		});

		const engine = new SideQuestAudioEngine();
		const observedMuted: boolean[] = [];
		const unsubscribe = engine.subscribe((prefs) => observedMuted.push(prefs.muted));

		// Defer playBgm and playLoop while suspended
		const startedBeforeUnlock = await engine.playBgm('neon-dash', 'bgm_dash', 0.2);
		await engine.playLoop('skyhook', 'wind_loop');
		expect(startedBeforeUnlock).toBe(false);
		expect(sources.length).toBe(0);
		expect(engine.isBgmActive()).toBe(false);

		// Simulate Safari/WebKit interruption prior to user gesture
		(fakeCtx as { state: string }).state = 'interrupted';
		engine.unlock();
		await Promise.resolve();
		await Promise.resolve();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(fakeCtx.resume).toHaveBeenCalledTimes(1);
		expect(sources.length).toBe(2);
		expect(engine.isBgmActive()).toBe(true);

		// Verify connectSynthBus reuses single AudioContext and subscribe tracks mute updates
		const synthBus = engine.connectSynthBus(0.38);
		expect(synthBus).not.toBeNull();
		expect(getContextConstructCount()).toBe(1);
		engine.setMuted(true);
		engine.setMuted(false);
		expect(observedMuted).toEqual([true, false]);
		unsubscribe();
		synthBus?.dispose();

		// Releasing pack cancels deferred BGM so unlock does not play stale game music
		engine.releaseGame('neon-dash');
		engine.stopLoopsForPack('skyhook');
		fakeCtx.state = 'suspended';
		const beforeExitCount = sources.length;
		await engine.playBgm('neon-dash', 'bgm_dash', 0.2);
		engine.releaseGame('neon-dash');
		engine.unlock();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(sources.length).toBe(beforeExitCount);
	});

	it('loads per-pack manifest.json files lazily without requesting monolithic audio_manifest.json', async () => {
		const { fetchedUrls } = createFakeAudioEnv();
		const baseFetch = globalThis.fetch;
		vi.stubGlobal(
			'fetch',
			vi.fn((url: string | URL | Request, init?: RequestInit) => {
				const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
				if (u === '/audio/shared/manifest.json') {
					fetchedUrls.push(u);
					return Promise.resolve(
						Response.json({
							ui_click: {
								src: '/audio/shared/ui_click.wav',
								loop: false,
								volume: 0.75,
								jitter: 0,
								description: 'click'
							}
						})
					);
				}
				if (u === '/audio/neon-dash/manifest.json') {
					fetchedUrls.push(u);
					return Promise.resolve(
						Response.json({
							jump: {
								src: '/audio/neon-dash/jump.wav',
								loop: false,
								volume: 0.8,
								jitter: 0,
								description: 'jump'
							}
						})
					);
				}
				return baseFetch(url, init);
			})
		);

		const engine = new SideQuestAudioEngine();
		engine.unlock();
		await engine.preloadForGame('neon-dash');

		expect(fetchedUrls).toContain('/audio/shared/manifest.json');
		expect(fetchedUrls).toContain('/audio/neon-dash/manifest.json');
		expect(fetchedUrls).not.toContain('/audio/audio_manifest.json');
		expect(fetchedUrls).not.toContain('/audio/pingpong/manifest.json');
		expect(engine.play('neon-dash', 'jump')).toBe(true);
	});

	it('modulates active loop volume and playback rate safely and no-ops after release or mute', async () => {
		const { sources } = createFakeAudioEnv();
		const engine = new SideQuestAudioEngine();
		engine.unlock();
		await engine.playLoop('skyhook', 'wind_loop', { volume: 0.2, rate: 1 });
		expect(sources).toHaveLength(1);

		engine.updateLoopParams('skyhook', 'wind_loop', { volume: 1.5, rate: 0.1 });
		expect(sources[0]?.playbackRate.value).toBe(0.4);

		engine.updateLoopParams('skyhook', 'wind_loop', { volume: 0.45, rate: 1.8 });
		expect(sources[0]?.playbackRate.value).toBe(1.8);

		engine.setMuted(true);
		engine.updateLoopParams('skyhook', 'wind_loop', { rate: 2.2 });
		expect(sources[0]?.playbackRate.value).toBe(1.8);

		engine.setMuted(false);
		engine.releasePack('skyhook');
		engine.updateLoopParams('skyhook', 'wind_loop', { rate: 2.5 });
		expect(sources[0]?.playbackRate.value).toBe(1.8);
	});
});
