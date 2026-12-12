import {
	type AudioCueKey,
	type AudioPackId,
	resolveAudioPack
} from '#lib/platform/audio/manifest.js';
import type {
	AudioPrefs,
	ManifestSoundEntry,
	PlatformAudioHandle,
	PlaySfxOptions,
	RawAudioManifest,
	SfxOutputConnection,
	SynthBusConnection,
	SynthToneOptions
} from '#lib/platform/audio/types.js';
import {
	getBrowserLocalStorage,
	isPlainRecord,
	readRawStorage,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

const AUDIO_PREFS_KEY = 'side_quest_audio_prefs_v1';

interface ActiveLoopVoice {
	readonly id: string;
	readonly packId: AudioPackId;
	readonly source: AudioBufferSourceNode;
	readonly gain: GainNode;
}

interface DeferredBgmRequest {
	readonly packId: AudioPackId;
	readonly cue: string;
	readonly fadeSec: number;
}

interface DeferredLoopRequest {
	readonly packId: AudioPackId;
	readonly cue: string;
	readonly opts?: PlaySfxOptions;
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function browserSupportsOggVorbis(): boolean {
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

function buildCodecFallbackCandidates(src: string, preferOgg: boolean): readonly string[] {
	if (!src.endsWith('.ogg')) return [src];
	const mp3 = `${src.slice(0, -4)}.mp3`;
	return preferOgg ? [src, mp3] : [mp3, src];
}

function parseEntry(raw: unknown): ManifestSoundEntry | null {
	if (!isPlainRecord(raw) || typeof raw.src !== 'string') return null;
	return {
		src: raw.src,
		loop: raw.loop === true,
		volume:
			typeof raw.volume === 'number' && Number.isFinite(raw.volume) ? clamp(raw.volume, 0, 1) : 0.7,
		jitter:
			typeof raw.jitter === 'number' && Number.isFinite(raw.jitter) ? clamp(raw.jitter, 0, 0.5) : 0,
		description: typeof raw.description === 'string' ? raw.description : ''
	};
}

function parsePackEntriesJson(raw: unknown): Record<string, ManifestSoundEntry> | null {
	if (!isPlainRecord(raw)) return null;
	const entries: Record<string, ManifestSoundEntry> = {};
	for (const [cueKey, cueVal] of Object.entries(raw)) {
		const entry = parseEntry(cueVal);
		if (entry) entries[cueKey] = entry;
	}
	return Object.keys(entries).length > 0 ? entries : null;
}

function parseManifestJson(raw: unknown): RawAudioManifest | null {
	if (!isPlainRecord(raw)) return null;
	const parsed: Record<string, Record<string, ManifestSoundEntry>> = {};
	for (const [packKey, packVal] of Object.entries(raw)) {
		const entries = parsePackEntriesJson(packVal);
		if (entries) parsed[packKey] = entries;
	}
	return parsed;
}

function loadPrefs(): AudioPrefs {
	const raw = readRawStorage(AUDIO_PREFS_KEY, getBrowserLocalStorage());
	if (!raw) return { muted: false, masterVolume: 1, bgmVolume: 1, sfxVolume: 1 };
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!isPlainRecord(parsed)) {
			return { muted: false, masterVolume: 1, bgmVolume: 1, sfxVolume: 1 };
		}
		return {
			muted: parsed.muted === true,
			masterVolume: typeof parsed.masterVolume === 'number' ? clamp(parsed.masterVolume, 0, 1) : 1,
			bgmVolume: typeof parsed.bgmVolume === 'number' ? clamp(parsed.bgmVolume, 0, 1) : 1,
			sfxVolume: typeof parsed.sfxVolume === 'number' ? clamp(parsed.sfxVolume, 0, 1) : 1
		};
	} catch {
		return { muted: false, masterVolume: 1, bgmVolume: 1, sfxVolume: 1 };
	}
}

interface InflightCueLoad {
	readonly epoch: number;
	readonly promise: Promise<AudioBuffer | null>;
}

export class SideQuestAudioEngine implements PlatformAudioHandle {
	private ctx: AudioContext | null = null;
	private masterGain: GainNode | null = null;
	private bgmGain: GainNode | null = null;
	private bgmFilter: BiquadFilterNode | null = null;
	private sfxGain: GainNode | null = null;

	private manifest: Record<string, Readonly<Record<string, ManifestSoundEntry>>> | null = null;
	private manifestPromise: Promise<boolean> | null = null;
	private explicitManifestUrl: string | null = null;
	private readonly packManifestPromises = new Map<AudioPackId, Promise<boolean>>();
	private readonly buffers = new Map<string, AudioBuffer>();
	private readonly loading = new Map<string, InflightCueLoad>();
	private readonly packEpochs = new Map<AudioPackId, number>();
	private readonly packControllers = new Map<AudioPackId, AbortController>();
	private readonly loopRequests = new Map<string, number>();
	private readonly activeLoops = new Map<string, ActiveLoopVoice>();
	private currentBgm: ActiveLoopVoice | null = null;
	private bgmSequence = 0;
	private hiddenSilenced = false;
	private boundStateCtx: AudioContext | null = null;
	private pendingBgm: DeferredBgmRequest | null = null;
	private readonly pendingLoops = new Map<string, DeferredLoopRequest>();
	private readonly listeners = new Set<(prefs: AudioPrefs) => void>();

	muted = false;
	masterVolume = 1;
	bgmVolume = 1;
	sfxVolume = 1;

	constructor() {
		if (typeof window !== 'undefined') {
			const prefs = loadPrefs();
			this.muted = prefs.muted;
			this.masterVolume = prefs.masterVolume;
			this.bgmVolume = prefs.bgmVolume;
			this.sfxVolume = prefs.sfxVolume;
		}
	}

	private persistPrefs(): void {
		writeRawStorage(AUDIO_PREFS_KEY, this.getPrefsSnapshot(), getBrowserLocalStorage());
	}

	private getPrefsSnapshot(): AudioPrefs {
		return {
			muted: this.muted,
			masterVolume: this.masterVolume,
			bgmVolume: this.bgmVolume,
			sfxVolume: this.sfxVolume
		};
	}

	private emitPrefs(): void {
		const snapshot = this.getPrefsSnapshot();
		for (const listener of this.listeners) {
			listener(snapshot);
		}
	}

	private ensureContext(): AudioContext | null {
		if (typeof window === 'undefined') return null;
		const win = window as unknown as {
			AudioContext?: typeof AudioContext;
			webkitAudioContext?: typeof AudioContext;
		};
		const Ctor = win.AudioContext ?? win.webkitAudioContext;
		if (!Ctor) return null;

		if (!this.ctx) {
			const ctx = new Ctor();
			this.ctx = ctx;
			this.masterGain = ctx.createGain();
			this.masterGain.gain.value = this.muted || this.hiddenSilenced ? 0 : this.masterVolume;
			this.masterGain.connect(ctx.destination);

			this.bgmFilter = ctx.createBiquadFilter();
			this.bgmFilter.type = 'lowpass';
			this.bgmFilter.frequency.value = 20_000;

			this.bgmGain = ctx.createGain();
			this.bgmGain.gain.value = this.bgmVolume;
			this.bgmGain.connect(this.bgmFilter);
			this.bgmFilter.connect(this.masterGain);

			this.sfxGain = ctx.createGain();
			this.sfxGain.gain.value = this.sfxVolume;
			this.sfxGain.connect(this.masterGain);
		}

		if (this.boundStateCtx !== this.ctx) {
			const targetCtx = this.ctx as AudioContext & {
				addEventListener?: (type: string, listener: () => void) => void;
			};
			this.boundStateCtx = this.ctx;
			targetCtx.addEventListener?.('statechange', () => {
				if (this.ctx === targetCtx && targetCtx.state === 'running') {
					this.flushDeferredAudio();
				}
			});
		}
		return this.ctx;
	}

	private flushDeferredAudio(): void {
		if (!this.ctx || this.ctx.state !== 'running') return;
		const bgm = this.pendingBgm;
		if (bgm) {
			this.pendingBgm = null;
			void this.playBgm(bgm.packId, bgm.cue as AudioCueKey<typeof bgm.packId>, bgm.fadeSec);
		}
		if (this.pendingLoops.size > 0) {
			const loops = [...this.pendingLoops.values()];
			this.pendingLoops.clear();
			for (const loop of loops) {
				void this.playLoop(loop.packId, loop.cue as AudioCueKey<typeof loop.packId>, loop.opts);
			}
		}
	}

	unlock(): void {
		const ctx = this.ensureContext();
		if (!ctx) return;
		if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
			void ctx
				.resume()
				.then(() => {
					if (this.ctx === ctx && ctx.state === 'running') {
						this.flushDeferredAudio();
					}
				})
				.catch(() => undefined);
			return;
		}
		if (ctx.state === 'running') {
			this.flushDeferredAudio();
		}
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
		this.manifestPromise ??= fetch(manifestUrl)
			.then((res) => (res.ok ? res.json() : null))
			.then((raw: unknown) => {
				const parsed = parseManifestJson(raw);
				if (!parsed) return false;
				this.manifest = { ...(this.manifest ?? {}), ...parsed };
				this.manifestUrlLoaded = manifestUrl;
				return true;
			})
			.catch(() => false)
			.finally(() => {
				this.manifestPromise = null;
			});
		return this.manifestPromise;
	}

	private manifestUrlLoaded: string | null = null;

	private initPack(packId: AudioPackId): Promise<boolean> {
		if (this.manifest?.[packId]) return Promise.resolve(true);
		if (this.explicitManifestUrl) return this.init(this.explicitManifestUrl);
		if (typeof fetch === 'undefined') return Promise.resolve(false);

		const inflight = this.packManifestPromises.get(packId);
		if (inflight) return inflight;

		const promise = fetch(`/audio/${packId}/manifest.json`)
			.then((res) => (res.ok ? res.json() : null))
			.then((raw: unknown) => {
				const direct = parsePackEntriesJson(raw);
				if (direct) {
					this.manifest = { ...(this.manifest ?? {}), [packId]: direct };
					return true;
				}
				return this.init('/audio/audio_manifest.json');
			})
			.catch(() => this.init('/audio/audio_manifest.json'))
			.finally(() => {
				this.packManifestPromises.delete(packId);
			});

		this.packManifestPromises.set(packId, promise);
		return promise;
	}

	private getEntry(packId: AudioPackId, cue: string): ManifestSoundEntry | null {
		return this.manifest?.[packId]?.[cue] ?? null;
	}

	private getPackEpoch(packId: AudioPackId): number {
		return this.packEpochs.get(packId) ?? 0;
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

	private loadCue(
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
		const ctx = this.ensureContext();
		if (!entry || !ctx || typeof fetch === 'undefined') return Promise.resolve(null);

		const candidates = buildCodecFallbackCandidates(entry.src, browserSupportsOggVorbis());
		const signal = this.getPackAbortSignal(packId);
		const decodeCandidate = async (): Promise<AudioBuffer | null> => {
			for (const url of candidates) {
				if (this.getPackEpoch(packId) !== expectedEpoch) return null;
				try {
					const res = await fetch(url, signal ? { signal } : undefined);
					if (!res.ok || this.getPackEpoch(packId) !== expectedEpoch) continue;
					const ab = await res.arrayBuffer();
					if (this.getPackEpoch(packId) !== expectedEpoch) return null;
					const buf = await ctx.decodeAudioData(ab);
					if (this.getPackEpoch(packId) !== expectedEpoch) return null;
					this.buffers.set(id, buf);
					return buf;
				} catch {
					if (this.getPackEpoch(packId) !== expectedEpoch) return null;
					// Try next codec candidate (e.g., .mp3 fallback for older Safari)
				}
			}
			return null;
		};

		const promise = decodeCandidate().finally(() => {
			if (this.loading.get(id)?.promise === promise) {
				this.loading.delete(id);
			}
		});

		this.loading.set(id, { epoch: expectedEpoch, promise });
		return promise;
	}

	async preloadPack(
		packId: AudioPackId,
		expectedEpoch: number = this.getPackEpoch(packId)
	): Promise<void> {
		const ok = await this.initPack(packId);
		if (!ok || this.getPackEpoch(packId) !== expectedEpoch) return;
		const pack = this.manifest?.[packId];
		if (!pack) return;
		await Promise.all(Object.keys(pack).map((cue) => this.loadCue(packId, cue, expectedEpoch)));
	}

	async preloadForGame(slug: string): Promise<void> {
		const pack = resolveAudioPack(slug);
		const expectedPackEpoch = pack ? this.getPackEpoch(pack) : 0;
		await this.preloadPack('shared');
		if (pack && this.getPackEpoch(pack) === expectedPackEpoch) {
			await this.preloadPack(pack, expectedPackEpoch);
		}
	}

	play<P extends AudioPackId>(packId: P, cue: AudioCueKey<P>, opts?: PlaySfxOptions): boolean {
		const ctx = this.ensureContext();
		const entry = this.getEntry(packId, cue);
		if (!ctx || !this.sfxGain) return false;
		if (!entry) {
			void this.initPack(packId).then((ok) => {
				if (ok) void this.loadCue(packId, cue);
			});
			return false;
		}
		if (this.muted || this.hiddenSilenced || ctx.state !== 'running') {
			void this.loadCue(packId, cue);
			return false;
		}

		const id = `${packId}/${cue}`;
		const buf = this.buffers.get(id);
		if (!buf) {
			void this.loadCue(packId, cue);
			return false;
		}

		const src = ctx.createBufferSource();
		src.buffer = buf;
		const jitter = entry.jitter > 0 ? (Math.random() * 2 - 1) * entry.jitter : 0;
		const comboBoost = opts?.combo ? Math.min(opts.combo * 0.06, 0.8) : 0;
		src.playbackRate.value = Math.max(0.4, (opts?.rate ?? 1) + jitter + comboBoost);

		const voiceGain = ctx.createGain();
		const vel = opts?.velocity !== undefined ? clamp(opts.velocity, 0.15, 1) : 1;
		voiceGain.gain.value = (opts?.volume ?? entry.volume) * vel;

		if (opts?.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
			const panner = ctx.createStereoPanner();
			panner.pan.value = clamp(opts.pan, -1, 1);
			src.connect(voiceGain);
			voiceGain.connect(panner);
			panner.connect(this.sfxGain);
			src.onended = () => {
				src.disconnect();
				voiceGain.disconnect();
				panner.disconnect();
			};
		} else {
			src.connect(voiceGain);
			voiceGain.connect(this.sfxGain);
			src.onended = () => {
				src.disconnect();
				voiceGain.disconnect();
			};
		}

		src.start(0);
		return true;
	}

	/** Plays a lightweight Web Audio oscillator fallback through the shared SFX bus. */
	playSynthTone(opts: SynthToneOptions): boolean {
		const ctx = this.ensureContext();
		if (!ctx || !this.sfxGain || this.muted || this.hiddenSilenced || ctx.state !== 'running') {
			return false;
		}
		const duration = Math.max(0.01, opts.durationSec);
		const now = ctx.currentTime;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = opts.type ?? 'triangle';
		osc.frequency.setValueAtTime(Math.max(20, opts.fromFreq), now);
		osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.toFreq), now + duration);
		const targetGain = clamp(opts.volume ?? 0.08, 0.001, 0.5);
		gain.gain.setValueAtTime(targetGain, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
		osc.connect(gain);
		gain.connect(this.sfxGain);
		osc.onended = () => {
			osc.disconnect();
			gain.disconnect();
		};
		osc.start(now);
		osc.stop(now + duration);
		return true;
	}

	async playBgm<P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		fadeSec = 0.5
	): Promise<boolean> {
		const expectedEpoch = this.getPackEpoch(packId);
		const bgmGen = ++this.bgmSequence;
		if (!(await this.initPack(packId))) return false;
		if (this.getPackEpoch(packId) !== expectedEpoch || this.bgmSequence !== bgmGen) return false;
		const ctx = this.ensureContext();
		const entry = this.getEntry(packId, cue);
		if (!ctx || !entry || !this.bgmGain) return false;

		const id = `${packId}/${cue}`;
		if (this.currentBgm?.id === id) return true;

		const buf = await this.loadCue(packId, cue, expectedEpoch);
		if (!buf || !this.bgmGain) return false;
		if (this.getPackEpoch(packId) !== expectedEpoch || this.bgmSequence !== bgmGen) return false;
		if (this.currentBgm?.id === id) return true;
		if (ctx.state !== 'running') {
			this.pendingBgm = { packId, cue, fadeSec };
			return false;
		}

		this.pendingBgm = null;
		if (this.currentBgm) {
			this.stopVoice(this.currentBgm, fadeSec);
			this.currentBgm = null;
		}
		this.setSlowMo(false);

		const src = ctx.createBufferSource();
		src.buffer = buf;
		src.loop = true;

		const voiceGain = ctx.createGain();
		const now = ctx.currentTime;
		voiceGain.gain.setValueAtTime(0.0001, now);
		voiceGain.gain.linearRampToValueAtTime(entry.volume, now + Math.max(0.02, fadeSec));

		src.connect(voiceGain);
		voiceGain.connect(this.bgmGain);
		src.start(0);
		this.currentBgm = { id, packId, source: src, gain: voiceGain };
		return true;
	}

	private stopVoice(voice: ActiveLoopVoice, fadeSec: number): void {
		if (!this.ctx) return;
		const now = this.ctx.currentTime;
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

	stopBgm(fadeSec = 0.35): void {
		this.bgmSequence += 1;
		this.pendingBgm = null;
		this.setSlowMo(false);
		if (!this.currentBgm) return;
		this.stopVoice(this.currentBgm, fadeSec);
		this.currentBgm = null;
	}

	async playLoop<P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		opts?: PlaySfxOptions
	): Promise<void> {
		const expectedEpoch = this.getPackEpoch(packId);
		const id = `${packId}/${cue}`;
		const reqGen = (this.loopRequests.get(id) ?? 0) + 1;
		this.loopRequests.set(id, reqGen);

		if (!(await this.initPack(packId))) return;
		if (this.getPackEpoch(packId) !== expectedEpoch || this.loopRequests.get(id) !== reqGen) {
			return;
		}
		const ctx = this.ensureContext();
		const entry = this.getEntry(packId, cue);
		if (!ctx || !entry || !this.sfxGain) return;
		if (this.activeLoops.has(id)) return;

		const buf = await this.loadCue(packId, cue, expectedEpoch);
		if (!buf || !this.sfxGain || this.activeLoops.has(id)) return;
		if (this.getPackEpoch(packId) !== expectedEpoch || this.loopRequests.get(id) !== reqGen) {
			return;
		}
		if (ctx.state !== 'running') {
			this.pendingLoops.set(id, { packId, cue, opts });
			return;
		}

		this.pendingLoops.delete(id);
		const src = ctx.createBufferSource();
		src.buffer = buf;
		src.loop = true;
		src.playbackRate.value = Math.max(0.4, opts?.rate ?? 1);

		const voiceGain = ctx.createGain();
		voiceGain.gain.value = opts?.volume ?? entry.volume;

		src.connect(voiceGain);
		voiceGain.connect(this.sfxGain);
		src.start(0);
		this.activeLoops.set(id, { id, packId, source: src, gain: voiceGain });
	}

	stopLoop<P extends AudioPackId>(packId: P, cue: AudioCueKey<P>, fadeSec = 0.2): void {
		const id = `${packId}/${cue}`;
		this.loopRequests.set(id, (this.loopRequests.get(id) ?? 0) + 1);
		this.pendingLoops.delete(id);
		const voice = this.activeLoops.get(id);
		if (!voice) return;
		this.activeLoops.delete(id);
		this.stopVoice(voice, fadeSec);
	}

	stopLoopsForPack(packId: AudioPackId, fadeSec = 0.2): void {
		const prefix = `${packId}/`;
		for (const key of this.pendingLoops.keys()) {
			if (key.startsWith(prefix)) {
				this.pendingLoops.delete(key);
			}
		}
		for (const key of this.loopRequests.keys()) {
			if (key.startsWith(prefix)) {
				this.loopRequests.set(key, (this.loopRequests.get(key) ?? 0) + 1);
			}
		}
		for (const [id, voice] of this.activeLoops.entries()) {
			if (voice.packId === packId) {
				this.activeLoops.delete(id);
				this.stopVoice(voice, fadeSec);
			}
		}
	}

	setSlowMo(active: boolean): void {
		if (!this.bgmFilter || !this.bgmGain || !this.ctx) return;
		const now = this.ctx.currentTime;
		this.bgmFilter.frequency.setTargetAtTime(active ? 650 : 20_000, now, 0.08);
		this.bgmGain.gain.setTargetAtTime(active ? 0.55 * this.bgmVolume : this.bgmVolume, now, 0.08);
	}

	private applyEffectiveMasterGain(immediate = false): void {
		if (!this.masterGain || !this.ctx) return;
		const target = this.muted || this.hiddenSilenced ? 0 : this.masterVolume;
		const now = this.ctx.currentTime;
		if (immediate) {
			this.masterGain.gain.cancelScheduledValues?.(now);
			this.masterGain.gain.setValueAtTime?.(target, now);
			this.masterGain.gain.value = target;
		} else {
			this.masterGain.gain.setTargetAtTime(target, now, 0.02);
		}
	}

	setHiddenSilenced(hidden: boolean): void {
		this.hiddenSilenced = hidden;
		this.applyEffectiveMasterGain(hidden);
	}

	isHiddenSilenced(): boolean {
		return this.hiddenSilenced;
	}

	setMuted(muted: boolean): void {
		this.muted = muted;
		this.persistPrefs();
		this.applyEffectiveMasterGain();
		this.emitPrefs();
	}

	toggleMute(): boolean {
		this.setMuted(!this.muted);
		return this.muted;
	}

	setChannelVolumes(partial: Partial<Omit<AudioPrefs, 'muted'>>): void {
		if (partial.masterVolume !== undefined) {
			this.masterVolume = clamp(partial.masterVolume, 0, 1);
			this.applyEffectiveMasterGain();
		}
		if (partial.bgmVolume !== undefined) {
			this.bgmVolume = clamp(partial.bgmVolume, 0, 1);
			if (this.bgmGain && this.ctx) {
				this.bgmGain.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.02);
			}
		}
		if (partial.sfxVolume !== undefined) {
			this.sfxVolume = clamp(partial.sfxVolume, 0, 1);
			if (this.sfxGain && this.ctx) {
				this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.02);
			}
		}
		this.persistPrefs();
		this.emitPrefs();
	}

	getSfxOutputNode(): SfxOutputConnection | null {
		const ctx = this.ensureContext();
		if (!ctx || !this.sfxGain) return null;
		return { context: ctx, node: this.sfxGain };
	}

	connectSynthBus(gain = 1): SynthBusConnection | null {
		const output = this.getSfxOutputNode();
		if (!output) return null;
		const bus = output.context.createGain();
		bus.gain.value = clamp(gain, 0, 1);
		bus.connect(output.node);
		let disposed = false;
		return {
			context: output.context,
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

	isBgmActive(): boolean {
		return this.currentBgm !== null;
	}

	subscribe(listener: (prefs: AudioPrefs) => void): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	releasePack(packId: AudioPackId): void {
		this.packEpochs.set(packId, this.getPackEpoch(packId) + 1);
		if (this.pendingBgm?.packId === packId) {
			this.pendingBgm = null;
		}
		const controller = this.packControllers.get(packId);
		if (controller) {
			controller.abort();
			this.packControllers.delete(packId);
		}
		if (this.currentBgm?.packId === packId) {
			this.stopBgm(0.15);
		} else if (!this.currentBgm) {
			this.setSlowMo(false);
		}
		this.stopLoopsForPack(packId, 0.15);
		const prefix = `${packId}/`;
		for (const key of this.loading.keys()) {
			if (key.startsWith(prefix)) {
				this.loading.delete(key);
			}
		}
		if (packId === 'shared') return;
		for (const key of this.buffers.keys()) {
			if (key.startsWith(prefix)) {
				this.buffers.delete(key);
			}
		}
	}

	releaseGame(slug: string): void {
		const pack = resolveAudioPack(slug);
		if (pack) {
			this.releasePack(pack);
		}
	}

	getCachedBufferCount(): number {
		return this.buffers.size;
	}
}

export const platformAudio = new SideQuestAudioEngine();
