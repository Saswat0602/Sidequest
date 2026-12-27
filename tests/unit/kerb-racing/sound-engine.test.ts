import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from '#lib/games/kerb-racing/audio/sound-engine.js';
import { SideQuestAudioEngine } from '#lib/platform/audio/audio-engine.js';

function createSharedAudioHarness() {
	let contextConstructCount = 0;
	const createdGains: Array<{
		gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
		disconnect: ReturnType<typeof vi.fn>;
	}> = [];
	const createdOscillators: Array<{
		frequency: {
			value: number;
			setValueAtTime: ReturnType<typeof vi.fn>;
			setTargetAtTime: ReturnType<typeof vi.fn>;
			exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
		};
		start: ReturnType<typeof vi.fn>;
		stop: ReturnType<typeof vi.fn>;
		disconnect: ReturnType<typeof vi.fn>;
		onended: (() => void) | null;
	}> = [];
	const createdFilters: Array<{
		type: string;
		frequency: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
	}> = [];
	const closeSpy = vi.fn(() => Promise.resolve());

	const fakeCtx = {
		state: 'running' as AudioContextState,
		sampleRate: 44_100,
		currentTime: 5,
		destination: {},
		close: closeSpy,
		resume: vi.fn(() => Promise.resolve()),
		createBuffer: vi.fn((_channels: number, length: number) => ({
			getChannelData: () => new Float32Array(length)
		})),
		createGain: vi.fn(() => {
			const node = {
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
			};
			createdGains.push(node);
			return node;
		}),
		createBiquadFilter: vi.fn(() => {
			const filter = {
				type: 'lowpass',
				Q: { value: 1 },
				frequency: { value: 420, setTargetAtTime: vi.fn() },
				connect: vi.fn(),
				disconnect: vi.fn()
			};
			createdFilters.push(filter);
			return filter;
		}),
		createOscillator: vi.fn(() => {
			const osc = {
				type: 'sawtooth',
				frequency: {
					value: 65,
					setValueAtTime: vi.fn(),
					setTargetAtTime: vi.fn(),
					exponentialRampToValueAtTime: vi.fn()
				},
				connect: vi.fn(),
				start: vi.fn(),
				stop: vi.fn(),
				disconnect: vi.fn(),
				onended: null as (() => void) | null
			};
			createdOscillators.push(osc);
			return osc;
		}),
		createBufferSource: vi.fn(() => ({
			buffer: null,
			loop: false,
			connect: vi.fn(),
			start: vi.fn(),
			stop: vi.fn(),
			disconnect: vi.fn()
		}))
	};

	class MockAudioContext {
		constructor() {
			contextConstructCount += 1;
			return fakeCtx;
		}
	}

	vi.stubGlobal('window', {
		AudioContext: MockAudioContext
	});

	return {
		fakeCtx,
		createdGains,
		createdFilters,
		createdOscillators,
		closeSpy,
		getContextConstructCount: () => contextConstructCount
	};
}

describe('Kerb Racing SoundEngine platformAudio unification', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('shares platformAudio single AudioContext, honors sfxVolume and mute, and avoids closing shared context on dispose', () => {
		const { createdGains, createdOscillators, closeSpy, getContextConstructCount } =
			createSharedAudioHarness();
		const engine = new SideQuestAudioEngine();
		engine.unlock();

		const sound = createSoundEngine(engine);
		sound.unlock();

		// Only 1 AudioContext exists across platformAudio + Kerb Racing sound engine
		expect(getContextConstructCount()).toBe(1);

		// Profile SFX volume updates platform sfxGain downstream of Kerb synth bus
		engine.setChannelVolumes({ sfxVolume: 0.45 });
		const sfxGainNode = createdGains[2];
		expect(sfxGainNode?.gain.setTargetAtTime).toHaveBeenCalledWith(0.45, 5, 0.02);

		// Hidden-tab or platform mute blocks Kerb tone burst oscillators cleanly
		const beforeCount = createdOscillators.length;
		sound.playCue('countdown_tick');
		expect(createdOscillators.length).toBe(beforeCount + 1);

		engine.setMuted(true);
		expect(sound.isMuted()).toBe(true);
		sound.playCue('lights_out');
		expect(createdOscillators.length).toBe(beforeCount + 1);

		// Disposing Kerb synth tears down oscillators and synth bus without closing shared AudioContext
		sound.dispose();
		expect(closeSpy).not.toHaveBeenCalled();
	});

	it('disconnects ended tone bursts, modulates screech filter dynamically, and screeches on brake lock-up', () => {
		const { createdGains, createdFilters, createdOscillators } = createSharedAudioHarness();
		const engine = new SideQuestAudioEngine();
		engine.unlock();
		const sound = createSoundEngine(engine);
		sound.unlock();

		const oscBefore = createdOscillators.length;
		const gainBefore = createdGains.length;
		sound.playCue('sector');
		const burstOsc = createdOscillators[oscBefore];
		const burstGain = createdGains[gainBefore];
		expect(typeof burstOsc.onended).toBe('function');
		burstOsc.onended?.();
		expect(burstOsc.disconnect).toHaveBeenCalledTimes(1);
		expect(burstGain.disconnect).toHaveBeenCalledTimes(1);

		const screechFilter = createdFilters.find((f) => f.type === 'bandpass');
		const screechGain = createdGains[gainBefore - 1];
		expect(screechFilter).toBeDefined();

		// Brake lock-up at speed with zero slip still screeches and modulates bandpass filter
		sound.update({
			speedMps: 28,
			rpmNormalized: 0.4,
			gear: -1,
			throttle: 0,
			brake: 0.95,
			slipAngle: 0,
			surface: 'asphalt',
			hitBarrierEdge: false,
			paused: false
		});
		expect(screechFilter?.frequency.setTargetAtTime).toHaveBeenCalled();
		const lockupCall = screechGain?.gain.setTargetAtTime.mock.calls.at(-1);
		expect(lockupCall?.[0]).toBeGreaterThan(0.1);

		// Reverse gear -1 must not dip engine pitch below idle baseFreq (58 Hz)
		const engineOsc1 = createdOscillators[0];
		const engineFreqCall = engineOsc1?.frequency.setTargetAtTime.mock.calls.at(-1);
		expect(engineFreqCall?.[0]).toBeGreaterThanOrEqual(58 + 0.4 * 165 - 0.01);

		sound.dispose();
	});
});
