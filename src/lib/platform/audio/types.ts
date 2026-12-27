import type { AudioCueKey, AudioPackId } from '#lib/platform/audio/manifest.js';

export interface ManifestSoundEntry {
	readonly src: string;
	readonly loop: boolean;
	readonly volume: number;
	readonly jitter: number;
	readonly description: string;
}

export type RawAudioManifest = Readonly<
	Record<string, Readonly<Record<string, ManifestSoundEntry>>>
>;

export interface PlaySfxOptions {
	readonly volume?: number;
	readonly velocity?: number;
	readonly combo?: number;
	readonly rate?: number;
	readonly pan?: number;
}

export interface LoopModulationOptions {
	readonly volume?: number;
	readonly rate?: number;
	readonly timeConstantSec?: number;
}

export interface SynthToneOptions {
	readonly fromFreq: number;
	readonly toFreq: number;
	readonly durationSec: number;
	readonly volume?: number;
	readonly type?: OscillatorType;
}

export interface SfxOutputConnection {
	readonly context: AudioContext;
	readonly node: GainNode;
}

export interface SynthBusConnection {
	readonly context: AudioContext;
	readonly bus: GainNode;
	readonly dispose: () => void;
}

export interface AudioPrefs {
	readonly muted: boolean;
	readonly masterVolume: number;
	readonly bgmVolume: number;
	readonly sfxVolume: number;
}

export interface PlatformAudioHandle {
	readonly muted: boolean;
	readonly masterVolume: number;
	readonly bgmVolume: number;
	readonly sfxVolume: number;
	init: (manifestUrl?: string) => Promise<boolean>;
	unlock: () => void;
	preloadPack: (packId: AudioPackId) => Promise<void>;
	preloadForGame: (slug: string) => Promise<void>;
	play: <P extends AudioPackId>(packId: P, cue: AudioCueKey<P>, opts?: PlaySfxOptions) => boolean;
	playSynthTone: (opts: SynthToneOptions) => boolean;
	playBgm: <P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		fadeSec?: number
	) => Promise<boolean>;
	stopBgm: (fadeSec?: number) => void;
	playLoop: <P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		opts?: PlaySfxOptions
	) => Promise<void>;
	stopLoop: <P extends AudioPackId>(packId: P, cue: AudioCueKey<P>, fadeSec?: number) => void;
	updateLoopParams?: <P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		opts: LoopModulationOptions
	) => void;
	stopLoopsForPack: (packId: AudioPackId, fadeSec?: number) => void;
	setSlowMo: (active: boolean) => void;
	setHiddenSilenced: (hidden: boolean) => void;
	isHiddenSilenced: () => boolean;
	setMuted: (muted: boolean) => void;
	toggleMute: () => boolean;
	setChannelVolumes: (partial: Partial<Omit<AudioPrefs, 'muted'>>) => void;
	getSfxOutputNode: () => SfxOutputConnection | null;
	connectSynthBus: (gain?: number) => SynthBusConnection | null;
	isBgmActive: () => boolean;
	subscribe: (listener: (prefs: AudioPrefs) => void) => () => void;
	releasePack: (packId: AudioPackId) => void;
	releaseGame: (slug: string) => void;
}
