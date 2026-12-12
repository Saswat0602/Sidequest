import type { AudioTelemetry, SoundCue } from '#lib/games/kerb-racing/audio/types.js';

export interface SoundEngineHandle {
	unlock: () => void;
	update: (telemetry: AudioTelemetry) => void;
	playCue: (cue: SoundCue) => void;
	setMuted: (muted: boolean) => void;
	isMuted: () => boolean;
	dispose: () => void;
}

type AudioContextCtor = new () => AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
	if (typeof window === 'undefined') return null;
	const win = window as unknown as {
		AudioContext?: AudioContextCtor;
		webkitAudioContext?: AudioContextCtor;
	};
	return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
	const sampleRate = ctx.sampleRate;
	const noiseBuffer = ctx.createBuffer(1, sampleRate * 2, sampleRate);
	const channel = noiseBuffer.getChannelData(0);
	for (let i = 0; i < channel.length; i += 1) {
		channel[i] = Math.random() * 2 - 1;
	}
	return noiseBuffer;
}

function buildEngineChain(
	ctx: AudioContext,
	masterGain: GainNode
): {
	osc1: OscillatorNode;
	osc2: OscillatorNode;
	filter: BiquadFilterNode;
	gain: GainNode;
} {
	const osc1 = ctx.createOscillator();
	osc1.type = 'sawtooth';
	osc1.frequency.value = 65;

	const osc2 = ctx.createOscillator();
	osc2.type = 'triangle';
	osc2.frequency.value = 32.5;

	const filter = ctx.createBiquadFilter();
	filter.type = 'lowpass';
	filter.frequency.value = 420;
	filter.Q.value = 2.4;

	const gain = ctx.createGain();
	gain.gain.value = 0;

	osc1.connect(filter);
	osc2.connect(filter);
	filter.connect(gain);
	gain.connect(masterGain);

	osc1.start();
	osc2.start();
	return { osc1, osc2, filter, gain };
}

function buildKerbChain(
	ctx: AudioContext,
	masterGain: GainNode
): { osc: OscillatorNode; gain: GainNode } {
	const osc = ctx.createOscillator();
	osc.type = 'sawtooth';
	osc.frequency.value = 44;

	const filter = ctx.createBiquadFilter();
	filter.type = 'lowpass';
	filter.frequency.value = 185;

	const gain = ctx.createGain();
	gain.gain.value = 0;

	osc.connect(filter);
	filter.connect(gain);
	gain.connect(masterGain);
	osc.start();
	return { osc, gain };
}

function buildScreechChain(
	ctx: AudioContext,
	masterGain: GainNode
): { source: AudioBufferSourceNode; gain: GainNode } {
	const source = ctx.createBufferSource();
	source.buffer = createNoiseBuffer(ctx);
	source.loop = true;

	const filter = ctx.createBiquadFilter();
	filter.type = 'bandpass';
	filter.frequency.value = 1280;
	filter.Q.value = 4.2;

	const gain = ctx.createGain();
	gain.gain.value = 0;

	source.connect(filter);
	filter.connect(gain);
	gain.connect(masterGain);
	source.start();
	return { source, gain };
}

/**
 * Procedural Web Audio API synthesizer for engine RPM, kerb rumble,
 * tyre screech, barrier impact thuds, and sector/lap chimes.
 */
export function createSoundEngine(): SoundEngineHandle {
	let ctx: AudioContext | null = null;
	let masterGain: GainNode | null = null;
	let engineOsc1: OscillatorNode | null = null;
	let engineOsc2: OscillatorNode | null = null;
	let engineFilter: BiquadFilterNode | null = null;
	let engineGain: GainNode | null = null;
	let kerbOsc: OscillatorNode | null = null;
	let kerbGain: GainNode | null = null;
	let screechSource: AudioBufferSourceNode | null = null;
	let screechGain: GainNode | null = null;

	let muted = false;
	let disposed = false;
	const masterVolume = 0.38;

	const ensureInitialized = (): boolean => {
		if (disposed) return false;
		if (ctx) return true;

		const Ctor = resolveAudioContextCtor();
		if (!Ctor) return false;

		try {
			ctx = new Ctor();
			masterGain = ctx.createGain();
			masterGain.gain.value = muted ? 0 : masterVolume;
			masterGain.connect(ctx.destination);

			const engine = buildEngineChain(ctx, masterGain);
			engineOsc1 = engine.osc1;
			engineOsc2 = engine.osc2;
			engineFilter = engine.filter;
			engineGain = engine.gain;

			const kerb = buildKerbChain(ctx, masterGain);
			kerbOsc = kerb.osc;
			kerbGain = kerb.gain;

			const screech = buildScreechChain(ctx, masterGain);
			screechSource = screech.source;
			screechGain = screech.gain;
			return true;
		} catch {
			ctx = null;
			return false;
		}
	};

	const unlock = (): void => {
		if (!ensureInitialized() || !ctx) return;
		if (ctx.state === 'suspended') {
			void ctx.resume().catch(() => {});
		}
	};

	const setMuted = (nextMuted: boolean): void => {
		muted = nextMuted;
		if (!ctx || !masterGain) return;
		const now = ctx.currentTime;
		masterGain.gain.setTargetAtTime(muted ? 0 : masterVolume, now, 0.03);
	};

	const isTabHidden = (): boolean => typeof document !== 'undefined' && document.hidden;

	const playToneBurst = (
		freqStart: number,
		freqEnd: number,
		duration: number,
		gainPeak: number,
		delay = 0
	): void => {
		if (!ctx || !masterGain || muted || isTabHidden() || ctx.state !== 'running') return;
		const startAt = ctx.currentTime + delay;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'triangle';
		osc.frequency.setValueAtTime(freqStart, startAt);
		osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startAt + duration);

		gain.gain.setValueAtTime(0.0001, startAt);
		gain.gain.linearRampToValueAtTime(gainPeak, startAt + 0.012);
		gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

		osc.connect(gain);
		gain.connect(masterGain);
		osc.start(startAt);
		osc.stop(startAt + duration + 0.02);
	};

	const playCue = (cue: SoundCue): void => {
		if (cue === 'countdown_tick') {
			playToneBurst(440, 440, 0.11, 0.18);
			return;
		}
		if (cue === 'lights_out') {
			playToneBurst(880, 880, 0.24, 0.22);
			return;
		}
		if (cue === 'sector') {
			playToneBurst(784, 784, 0.11, 0.16);
			return;
		}
		if (cue === 'lap') {
			playToneBurst(659, 659, 0.1, 0.18, 0);
			playToneBurst(880, 880, 0.16, 0.2, 0.09);
			return;
		}
		playToneBurst(659, 659, 0.09, 0.18, 0);
		playToneBurst(880, 880, 0.09, 0.19, 0.08);
		playToneBurst(1175, 1175, 0.2, 0.22, 0.16);
	};

	const update = (telemetry: AudioTelemetry): void => {
		if (
			!ctx ||
			!engineOsc1 ||
			!engineOsc2 ||
			!engineFilter ||
			!engineGain ||
			!kerbOsc ||
			!kerbGain ||
			!screechGain
		) {
			return;
		}
		if (ctx.state !== 'running') return;

		const now = ctx.currentTime;
		if (telemetry.paused || muted || isTabHidden()) {
			engineGain.gain.setTargetAtTime(0, now, 0.04);
			kerbGain.gain.setTargetAtTime(0, now, 0.03);
			screechGain.gain.setTargetAtTime(0, now, 0.03);
			return;
		}

		// Engine pitch & harmonic filter
		const baseFreq = 58 + telemetry.rpmNormalized * 165 + (telemetry.gear - 1) * 6;
		engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
		engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.03);
		engineFilter.frequency.setTargetAtTime(
			320 + telemetry.rpmNormalized * 1250 + telemetry.throttle * 420,
			now,
			0.04
		);
		engineGain.gain.setTargetAtTime(
			0.09 + telemetry.throttle * 0.1 + telemetry.rpmNormalized * 0.07,
			now,
			0.04
		);

		// Kerb rumble strictly while on kerb surfaces at speed
		const onRumble = telemetry.surface === 'kerb_rumble' && telemetry.speedMps > 2.0;
		const onFlatKerb = telemetry.surface === 'kerb_flat' && telemetry.speedMps > 2.0;
		const kerbLevel = onRumble ? 0.28 : onFlatKerb ? 0.1 : 0;
		kerbOsc.frequency.setTargetAtTime(34 + clamp(telemetry.speedMps, 0, 60) * 0.48, now, 0.03);
		kerbGain.gain.setTargetAtTime(kerbLevel, now, 0.025);

		// Tyre screech tied to slip angle & asphalt/kerb grip surfaces
		const slipMag = Math.abs(telemetry.slipAngle);
		const screechActive =
			telemetry.speedMps > 4.0 &&
			(telemetry.surface === 'asphalt' || onRumble || onFlatKerb) &&
			slipMag > 0.14;
		const screechLevel = screechActive ? clamp((slipMag - 0.14) / 0.45, 0, 1) * 0.22 : 0;
		screechGain.gain.setTargetAtTime(screechLevel, now, 0.03);

		if (telemetry.hitBarrierEdge && telemetry.speedMps > 3) {
			const impactGain = clamp(telemetry.speedMps / 40, 0.08, 0.35);
			playToneBurst(140, 42, 0.13, impactGain);
		}
	};

	const dispose = (): void => {
		if (disposed) return;
		disposed = true;
		try {
			engineOsc1?.stop();
			engineOsc2?.stop();
			kerbOsc?.stop();
			screechSource?.stop();
		} catch {
			// Ignore already-stopped nodes during teardown
		}
		masterGain?.disconnect();
		if (ctx) {
			void ctx.close().catch(() => {});
		}
		ctx = null;
	};

	return {
		unlock,
		update,
		playCue,
		setMuted,
		isMuted: () => muted,
		dispose
	};
}
