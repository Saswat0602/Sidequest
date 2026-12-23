import { trackVoice } from '#lib/platform/engine/runtime-resources.js';
import type { AudioPackId } from '#lib/platform/audio/manifest.js';
import { clampAudio } from '#lib/platform/audio/manifest-loader.js';
import type {
	ManifestSoundEntry,
	PlaySfxOptions,
	SynthBusConnection,
	SynthToneOptions
} from '#lib/platform/audio/types.js';

export interface ActiveLoopVoice {
	readonly id: string;
	readonly packId: AudioPackId;
	readonly source: AudioBufferSourceNode;
	readonly gain: GainNode;
}

export interface DeferredBgmRequest {
	readonly packId: AudioPackId;
	readonly cue: string;
	readonly fadeSec: number;
}

export interface DeferredLoopRequest {
	readonly packId: AudioPackId;
	readonly cue: string;
	readonly opts?: PlaySfxOptions;
}

export interface AudioBusGraph {
	readonly masterGain: GainNode;
	readonly bgmFilter: BiquadFilterNode;
	readonly bgmGain: GainNode;
	readonly sfxGain: GainNode;
}

export function createAudioBusGraph(
	ctx: AudioContext,
	initial: {
		readonly effectiveMaster: number;
		readonly bgmVolume: number;
		readonly sfxVolume: number;
	}
): AudioBusGraph {
	const masterGain = ctx.createGain();
	masterGain.gain.value = initial.effectiveMaster;
	masterGain.connect(ctx.destination);

	const bgmFilter = ctx.createBiquadFilter();
	bgmFilter.type = 'lowpass';
	bgmFilter.frequency.value = 20_000;

	const bgmGain = ctx.createGain();
	bgmGain.gain.value = initial.bgmVolume;
	bgmGain.connect(bgmFilter);
	bgmFilter.connect(masterGain);

	const sfxGain = ctx.createGain();
	sfxGain.gain.value = initial.sfxVolume;
	sfxGain.connect(masterGain);

	return { masterGain, bgmFilter, bgmGain, sfxGain };
}

export function scheduleSfxVoice(
	ctx: AudioContext,
	sfxGain: GainNode,
	buf: AudioBuffer,
	entry: ManifestSoundEntry,
	opts?: PlaySfxOptions
): void {
	const src = ctx.createBufferSource();
	src.buffer = buf;
	const jitter = entry.jitter > 0 ? (Math.random() * 2 - 1) * entry.jitter : 0;
	const comboBoost = opts?.combo ? Math.min(opts.combo * 0.06, 0.8) : 0;
	src.playbackRate.value = Math.max(0.4, (opts?.rate ?? 1) + jitter + comboBoost);

	const voiceGain = ctx.createGain();
	const vel = opts?.velocity !== undefined ? clampAudio(opts.velocity, 0.15, 1) : 1;
	voiceGain.gain.value = (opts?.volume ?? entry.volume) * vel;

	if (opts?.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
		const panner = ctx.createStereoPanner();
		panner.pan.value = clampAudio(opts.pan, -1, 1);
		src.connect(voiceGain);
		voiceGain.connect(panner);
		panner.connect(sfxGain);
		src.onended = () => {
			src.disconnect();
			voiceGain.disconnect();
			panner.disconnect();
		};
	} else {
		src.connect(voiceGain);
		voiceGain.connect(sfxGain);
		src.onended = () => {
			src.disconnect();
			voiceGain.disconnect();
		};
	}

	src.start(0);
	trackVoice(src);
}

export function playSynthToneOnBus(
	ctx: AudioContext,
	sfxGain: GainNode,
	opts: SynthToneOptions
): void {
	const duration = Math.max(0.01, opts.durationSec);
	const now = ctx.currentTime;
	const osc = ctx.createOscillator();
	const gain = ctx.createGain();
	osc.type = opts.type ?? 'triangle';
	osc.frequency.setValueAtTime(Math.max(20, opts.fromFreq), now);
	osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.toFreq), now + duration);
	const targetGain = clampAudio(opts.volume ?? 0.08, 0.001, 0.5);
	gain.gain.setValueAtTime(targetGain, now);
	gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
	osc.connect(gain);
	gain.connect(sfxGain);
	osc.onended = () => {
		osc.disconnect();
		gain.disconnect();
	};
	osc.start(now);
	trackVoice(osc);
	osc.stop(now + duration);
}

export function fadeOutVoice(
	ctx: AudioContext | null,
	voice: ActiveLoopVoice,
	fadeSec: number
): void {
	if (!ctx) return;
	const now = ctx.currentTime;
	const safeFade = Math.max(0.02, fadeSec);
	try {
		voice.gain.gain.cancelScheduledValues(now);
		voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
		voice.gain.gain.linearRampToValueAtTime(0.0001, now + safeFade);
		voice.source.onended = () => {
			voice.source.disconnect();
			voice.gain.disconnect();
		};
		voice.source.stop(now + safeFade + 0.04);
	} catch {
		voice.source.disconnect();
		voice.gain.disconnect();
	}
}

export function startBgmVoice(
	ctx: AudioContext,
	bgmGain: GainNode,
	buf: AudioBuffer,
	id: string,
	packId: AudioPackId,
	entryVolume: number,
	fadeSec: number
): ActiveLoopVoice {
	const src = ctx.createBufferSource();
	src.buffer = buf;
	src.loop = true;

	const voiceGain = ctx.createGain();
	const now = ctx.currentTime;
	voiceGain.gain.setValueAtTime(0.0001, now);
	voiceGain.gain.linearRampToValueAtTime(entryVolume, now + Math.max(0.02, fadeSec));

	src.connect(voiceGain);
	voiceGain.connect(bgmGain);
	src.start(0);
	trackVoice(src);
	return { id, packId, source: src, gain: voiceGain };
}

export function startLoopVoice(
	ctx: AudioContext,
	sfxGain: GainNode,
	buf: AudioBuffer,
	id: string,
	packId: AudioPackId,
	entryVolume: number,
	opts?: PlaySfxOptions
): ActiveLoopVoice {
	const src = ctx.createBufferSource();
	src.buffer = buf;
	src.loop = true;
	src.playbackRate.value = Math.max(0.4, opts?.rate ?? 1);

	const voiceGain = ctx.createGain();
	voiceGain.gain.value = opts?.volume ?? entryVolume;
	src.connect(voiceGain);
	voiceGain.connect(sfxGain);
	src.start(0);
	trackVoice(src);
	return { id, packId, source: src, gain: voiceGain };
}

export function createSynthBusHandle(
	ctx: AudioContext,
	sfxGain: GainNode,
	gain: number
): SynthBusConnection {
	const bus = ctx.createGain();
	bus.gain.value = clampAudio(gain, 0, 1);
	bus.connect(sfxGain);
	let disposed = false;
	return {
		context: ctx,
		bus,
		dispose: () => {
			if (disposed) return;
			disposed = true;
			try {
				bus.disconnect();
			} catch {
				// Ignore already-disconnected synth bus during teardown
			}
		}
	};
}

export function applyMasterGainNodeValue(
	ctx: AudioContext | null,
	masterGain: GainNode | null,
	target: number,
	immediate: boolean
): void {
	if (!masterGain || !ctx) return;
	const now = ctx.currentTime;
	if (immediate) {
		masterGain.gain.cancelScheduledValues?.(now);
		masterGain.gain.setValueAtTime?.(target, now);
		masterGain.gain.value = target;
	} else {
		masterGain.gain.setTargetAtTime(target, now, 0.02);
	}
}

export function stopPackVoicesInMaps(input: {
	readonly ctx: AudioContext | null;
	readonly packId: AudioPackId;
	readonly fadeSec: number;
	readonly pendingLoops: Map<string, DeferredLoopRequest>;
	readonly loopRequests: Map<string, number>;
	readonly activeLoops: Map<string, ActiveLoopVoice>;
}): void {
	const prefix = `${input.packId}/`;
	for (const key of input.pendingLoops.keys()) {
		if (key.startsWith(prefix)) input.pendingLoops.delete(key);
	}
	for (const key of input.loopRequests.keys()) {
		if (key.startsWith(prefix)) {
			input.loopRequests.set(key, (input.loopRequests.get(key) ?? 0) + 1);
		}
	}
	for (const [id, voice] of input.activeLoops.entries()) {
		if (voice.packId === input.packId) {
			input.activeLoops.delete(id);
			fadeOutVoice(input.ctx, voice, input.fadeSec);
		}
	}
}

export function clearPackBuffersFromMap(
	packId: AudioPackId,
	loading: Map<string, unknown>,
	buffers: Map<string, AudioBuffer>
): void {
	const prefix = `${packId}/`;
	for (const key of loading.keys()) {
		if (key.startsWith(prefix)) loading.delete(key);
	}
	if (packId === 'shared') return;
	for (const key of buffers.keys()) {
		if (key.startsWith(prefix)) buffers.delete(key);
	}
}
