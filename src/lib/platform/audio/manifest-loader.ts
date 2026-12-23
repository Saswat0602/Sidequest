import { DEFERRED_AUDIO_CUES, type AudioPackId } from '#lib/platform/audio/manifest.js';
import type {
	AudioPrefs,
	ManifestSoundEntry,
	RawAudioManifest
} from '#lib/platform/audio/types.js';
import {
	getBrowserLocalStorage,
	isPlainRecord,
	readRawStorage,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

declare const __SQ_AUDIO_VERSION__: string;

function audioUrl(url: string): string {
	if (!url.startsWith('/audio/') || typeof __SQ_AUDIO_VERSION__ === 'undefined') return url;
	return url + (url.includes('?') ? '&' : '?') + 'v=' + __SQ_AUDIO_VERSION__;
}

export const AUDIO_PREFS_KEY = 'side_quest_audio_prefs_v1';

export function clampAudio(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

export function browserSupportsOggVorbis(): boolean {
	if (typeof document === 'undefined') return true;
	try {
		const probe = document.createElement('audio');
		if (typeof probe.canPlayType !== 'function') return true;
		const support = probe.canPlayType('audio/ogg; codecs="vorbis"');
		return support === 'probably' || support === 'maybe';
	} catch {
		return true;
	}
}

export function buildCodecFallbackCandidates(src: string, preferOgg: boolean): readonly string[] {
	if (!src.endsWith('.ogg')) return [src];
	const mp3 = `${src.slice(0, -4)}.mp3`;
	return preferOgg ? [src, mp3] : [mp3, src];
}

export function parseAudioEntry(raw: unknown): ManifestSoundEntry | null {
	if (!isPlainRecord(raw) || typeof raw.src !== 'string') return null;
	return {
		src: raw.src,
		loop: raw.loop === true,
		volume:
			typeof raw.volume === 'number' && Number.isFinite(raw.volume)
				? clampAudio(raw.volume, 0, 1)
				: 0.7,
		jitter:
			typeof raw.jitter === 'number' && Number.isFinite(raw.jitter)
				? clampAudio(raw.jitter, 0, 0.5)
				: 0,
		description: typeof raw.description === 'string' ? raw.description : ''
	};
}

export function parsePackEntriesJson(raw: unknown): Record<string, ManifestSoundEntry> | null {
	if (!isPlainRecord(raw)) return null;
	const entries: Record<string, ManifestSoundEntry> = {};
	for (const [cueKey, cueVal] of Object.entries(raw)) {
		const entry = parseAudioEntry(cueVal);
		if (entry) entries[cueKey] = entry;
	}
	return Object.keys(entries).length > 0 ? entries : null;
}

export function parseManifestJson(raw: unknown): RawAudioManifest | null {
	if (!isPlainRecord(raw)) return null;
	const parsed: Record<string, Record<string, ManifestSoundEntry>> = {};
	for (const [packKey, packVal] of Object.entries(raw)) {
		const entries = parsePackEntriesJson(packVal);
		if (entries) parsed[packKey] = entries;
	}
	return parsed;
}

export function loadAudioPrefs(): AudioPrefs {
	const raw = readRawStorage(AUDIO_PREFS_KEY, getBrowserLocalStorage());
	if (!raw) return { muted: false, masterVolume: 1, bgmVolume: 1, sfxVolume: 1 };
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!isPlainRecord(parsed)) {
			return { muted: false, masterVolume: 1, bgmVolume: 1, sfxVolume: 1 };
		}
		return {
			muted: parsed.muted === true,
			masterVolume:
				typeof parsed.masterVolume === 'number' ? clampAudio(parsed.masterVolume, 0, 1) : 1,
			bgmVolume: typeof parsed.bgmVolume === 'number' ? clampAudio(parsed.bgmVolume, 0, 1) : 1,
			sfxVolume: typeof parsed.sfxVolume === 'number' ? clampAudio(parsed.sfxVolume, 0, 1) : 1
		};
	} catch {
		return { muted: false, masterVolume: 1, bgmVolume: 1, sfxVolume: 1 };
	}
}

export function saveAudioPrefs(snapshot: AudioPrefs): void {
	writeRawStorage(AUDIO_PREFS_KEY, snapshot, getBrowserLocalStorage());
}

async function fetchAndDecodeCandidateBuffer(
	decode: (bytes: ArrayBuffer) => Promise<AudioBuffer | null>,
	candidates: readonly string[],
	signal: AbortSignal | undefined,
	isStillCurrent: () => boolean
): Promise<AudioBuffer | null> {
	for (const url of candidates) {
		if (!isStillCurrent()) return null;
		try {
			const res = await fetch(audioUrl(url), signal ? { signal } : undefined);
			if (!res.ok || !isStillCurrent()) continue;
			const ab = await res.arrayBuffer();
			if (!isStillCurrent()) return null;
			const buf = await decode(ab);
			if (!isStillCurrent()) return null;
			if (buf) return buf;
		} catch {
			if (!isStillCurrent()) return null;
		}
	}
	return null;
}

export async function fetchManifestFromUrl(url: string): Promise<RawAudioManifest | null> {
	try {
		const res = await fetch(audioUrl(url));
		return res.ok ? parseManifestJson(await res.json()) : null;
	} catch {
		return null;
	}
}

export async function fetchPackEntriesFromUrl(
	packId: string
): Promise<Record<string, ManifestSoundEntry> | null> {
	try {
		const res = await fetch(audioUrl(`/audio/${packId}/manifest.json`));
		return res.ok ? parsePackEntriesJson(await res.json()) : null;
	} catch {
		return null;
	}
}

interface InflightCueLoad {
	readonly epoch: number;
	readonly promise: Promise<AudioBuffer | null>;
}

const MAX_CONCURRENT_DECODES = 3;

/** Manages audio manifest hydration, epoch-safe cue decoding, and pack cache teardown. */
export class AudioManifestBank {
	private manifest: Record<string, Readonly<Record<string, ManifestSoundEntry>>> | null = null;
	private manifestPromise: Promise<boolean> | null = null;
	private explicitManifestUrl: string | null = null;
	private manifestUrlLoaded: string | null = null;
	private readonly packManifestPromises = new Map<AudioPackId, Promise<boolean>>();
	readonly buffers = new Map<string, AudioBuffer>();
	readonly loading = new Map<string, InflightCueLoad>();
	private readonly packEpochs = new Map<AudioPackId, number>();
	private readonly packControllers = new Map<AudioPackId, AbortController>();
	private readonly queuedDecodes: (() => void)[] = [];
	private activeDecodes = 0;

	private decode(
		ctx: AudioContext,
		bytes: ArrayBuffer,
		isStillCurrent: () => boolean
	): Promise<AudioBuffer | null> {
		return new Promise((resolve) => {
			const run = async () => {
				this.activeDecodes += 1;
				try {
					resolve(isStillCurrent() ? await ctx.decodeAudioData(bytes) : null);
				} catch {
					resolve(null);
				} finally {
					this.activeDecodes -= 1;
					this.queuedDecodes.shift()?.();
				}
			};
			if (this.activeDecodes < MAX_CONCURRENT_DECODES) void run();
			else this.queuedDecodes.push(() => void run());
		});
	}

	getEntry(packId: AudioPackId, cue: string): ManifestSoundEntry | null {
		return this.manifest?.[packId]?.[cue] ?? null;
	}

	getBufferedCue(packId: AudioPackId, cue: string): AudioBuffer | null {
		return this.buffers.get(`${packId}/${cue}`) ?? null;
	}

	getPackEpoch(packId: AudioPackId): number {
		return this.packEpochs.get(packId) ?? 0;
	}

	bumpPackEpoch(packId: AudioPackId): void {
		this.packEpochs.set(packId, this.getPackEpoch(packId) + 1);
		const controller = this.packControllers.get(packId);
		if (controller) {
			controller.abort();
			this.packControllers.delete(packId);
		}
	}

	private getPackAbortSignal(packId: AudioPackId): AbortSignal | undefined {
		if (typeof AbortController === 'undefined') return undefined;
		let controller = this.packControllers.get(packId);
		if (!controller || controller.signal.aborted) {
			controller = new AbortController();
			this.packControllers.set(packId, controller);
		}
		return controller.signal;
	}

	init(manifestUrl = '/audio/audio_manifest.json'): Promise<boolean> {
		if (manifestUrl !== '/audio/audio_manifest.json') {
			this.explicitManifestUrl = manifestUrl;
		}
		if (this.manifest && this.manifestPromise === null && !this.explicitManifestUrl) {
			return Promise.resolve(true);
		}
		if (this.explicitManifestUrl && this.manifest && this.manifestUrlLoaded === manifestUrl) {
			return Promise.resolve(true);
		}
		if (typeof fetch === 'undefined') return Promise.resolve(false);
		this.manifestPromise ??= fetchManifestFromUrl(manifestUrl)
			.then((parsed) => {
				if (!parsed) return false;
				this.manifest = { ...(this.manifest ?? {}), ...parsed };
				this.manifestUrlLoaded = manifestUrl;
				return true;
			})
			.finally(() => {
				this.manifestPromise = null;
			});
		return this.manifestPromise;
	}

	initPack(packId: AudioPackId): Promise<boolean> {
		if (this.manifest?.[packId]) return Promise.resolve(true);
		if (this.explicitManifestUrl) return this.init(this.explicitManifestUrl);
		if (typeof fetch === 'undefined') return Promise.resolve(false);

		const inflight = this.packManifestPromises.get(packId);
		if (inflight) return inflight;

		const promise = fetchPackEntriesFromUrl(packId)
			.then((direct) => {
				if (direct) {
					this.manifest = { ...(this.manifest ?? {}), [packId]: direct };
					return true;
				}
				return this.init('/audio/audio_manifest.json');
			})
			.finally(() => {
				this.packManifestPromises.delete(packId);
			});

		this.packManifestPromises.set(packId, promise);
		return promise;
	}

	loadCue(
		ensureCtx: () => AudioContext | null,
		packId: AudioPackId,
		cue: string,
		expectedEpoch: number = this.getPackEpoch(packId)
	): Promise<AudioBuffer | null> {
		if (this.getPackEpoch(packId) !== expectedEpoch) return Promise.resolve(null);

		const id = `${packId}/${cue}`;
		const cached = this.buffers.get(id);
		if (cached) return Promise.resolve(cached);
		const inflight = this.loading.get(id);
		if (inflight && inflight.epoch === expectedEpoch) return inflight.promise;

		const entry = this.getEntry(packId, cue);
		const ctx = ensureCtx();
		if (!entry || !ctx || typeof fetch === 'undefined') return Promise.resolve(null);

		const candidates = buildCodecFallbackCandidates(entry.src, browserSupportsOggVorbis());
		const signal = this.getPackAbortSignal(packId);
		const isStillCurrent = () => this.getPackEpoch(packId) === expectedEpoch;
		const promise = fetchAndDecodeCandidateBuffer(
			(bytes) => this.decode(ctx, bytes, isStillCurrent),
			candidates,
			signal,
			isStillCurrent
		)
			.then((buf) => {
				if (buf && this.getPackEpoch(packId) === expectedEpoch) {
					this.buffers.set(id, buf);
					return buf;
				}
				return null;
			})
			.finally(() => {
				if (this.loading.get(id)?.promise === promise) {
					this.loading.delete(id);
				}
			});

		this.loading.set(id, { epoch: expectedEpoch, promise });
		return promise;
	}

	async preloadPack(
		ensureCtx: () => AudioContext | null,
		packId: AudioPackId,
		expectedEpoch: number,
		phase: 'initial' | 'later-sfx' = 'initial'
	): Promise<void> {
		const ok = await this.initPack(packId);
		if (!ok || this.getPackEpoch(packId) !== expectedEpoch) return;
		const pack = this.manifest?.[packId];
		if (!pack) return;
		const deferred = DEFERRED_AUDIO_CUES[packId];
		const keys =
			phase === 'initial'
				? Object.keys(pack).filter((cue) => !deferred?.includes(cue))
				: (deferred?.filter((cue) => pack[cue]?.loop === false) ?? []);
		await Promise.all(keys.map((cue) => this.loadCue(ensureCtx, packId, cue, expectedEpoch)));
	}
}
