import {
	type AudioCueKey,
	type AudioPackId,
	resolveAudioPack
} from '#lib/platform/audio/manifest.js';
import {
	AudioManifestBank,
	clampAudio,
	loadAudioPrefs,
	saveAudioPrefs
} from '#lib/platform/audio/manifest-loader.js';
import type {
	AudioPrefs,
	LoopModulationOptions,
	PlatformAudioHandle,
	PlaySfxOptions,
	SfxOutputConnection,
	SynthBusConnection,
	SynthToneOptions
} from '#lib/platform/audio/types.js';
import {
	type ActiveLoopVoice,
	applyMasterGainNodeValue,
	clearPackBuffersFromMap,
	createAudioBusGraph,
	createSynthBusHandle,
	type DeferredBgmRequest,
	type DeferredLoopRequest,
	fadeOutVoice,
	playSynthToneOnBus,
	scheduleSfxVoice,
	startBgmVoice,
	startLoopVoice,
	stopPackVoicesInMaps
} from '#lib/platform/audio/voice-utils.js';

export class SideQuestAudioEngine implements PlatformAudioHandle {
	private ctx: AudioContext | null = null;
	private masterGain: GainNode | null = null;
	private bgmGain: GainNode | null = null;
	private bgmFilter: BiquadFilterNode | null = null;
	private sfxGain: GainNode | null = null;

	private readonly bank = new AudioManifestBank();
	private readonly loopRequests = new Map<string, number>();
	private readonly activeLoops = new Map<string, ActiveLoopVoice>();
	private currentBgm: ActiveLoopVoice | null = null;
	private bgmSequence = 0;
	private hiddenSilenced = false;
	private visibilitySuspended = false;
	private outputSuspensions = 0;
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
			const prefs = loadAudioPrefs();
			this.muted = prefs.muted;
			this.masterVolume = prefs.masterVolume;
			this.bgmVolume = prefs.bgmVolume;
			this.sfxVolume = prefs.sfxVolume;
		}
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
			this.ctx = new Ctor();
			const g = createAudioBusGraph(this.ctx, {
				effectiveMaster: this.getEffectiveMasterVolume(),
				bgmVolume: this.bgmVolume,
				sfxVolume: this.sfxVolume
			});
			this.masterGain = g.masterGain;
			this.bgmFilter = g.bgmFilter;
			this.bgmGain = g.bgmGain;
			this.sfxGain = g.sfxGain;
			if (this.hiddenSilenced) this.suspendForVisibility(this.ctx);
		}
		if (this.boundStateCtx !== this.ctx) {
			const targetCtx = this.ctx;
			this.boundStateCtx = targetCtx;
			targetCtx.addEventListener?.('statechange', () => {
				if (this.ctx !== targetCtx || targetCtx.state !== 'running') return;
				if (this.hiddenSilenced) this.suspendForVisibility(targetCtx);
				else this.flushDeferredAudio();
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
			for (const l of loops) {
				void this.playLoop(l.packId, l.cue as AudioCueKey<typeof l.packId>, l.opts);
			}
		}
	}

	unlock(): void {
		if (this.hiddenSilenced) return;
		const ctx = this.ensureContext();
		if (!ctx) return;
		if (ctx.state === 'running') {
			this.flushDeferredAudio();
			return;
		}
		if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
			void ctx
				.resume()
				.then(() => {
					if (this.ctx === ctx && ctx.state === 'running') this.flushDeferredAudio();
				})
				.catch(() => undefined);
		}
	}

	init(manifestUrl = '/audio/audio_manifest.json'): Promise<boolean> {
		return this.bank.init(manifestUrl);
	}

	async preloadPack(
		packId: AudioPackId,
		expectedEpoch: number = this.bank.getPackEpoch(packId)
	): Promise<void> {
		await this.bank.preloadPack(() => this.ensureContext(), packId, expectedEpoch);
	}

	async preloadForGame(slug: string): Promise<void> {
		const pack = resolveAudioPack(slug);
		await Promise.all([this.preloadPack('shared'), pack && this.preloadPack(pack)]);
	}

	preloadLaterSfx(packId: AudioPackId): Promise<void> {
		return this.bank.preloadPack(
			() => this.ensureContext(),
			packId,
			this.bank.getPackEpoch(packId),
			'later-sfx'
		);
	}

	play<P extends AudioPackId>(packId: P, cue: AudioCueKey<P>, opts?: PlaySfxOptions): boolean {
		const ctx = this.ensureContext();
		const entry = this.bank.getEntry(packId, cue);
		if (!ctx || !this.sfxGain) return false;
		if (!entry) {
			const expectedEpoch = this.bank.getPackEpoch(packId);
			void this.bank.initPack(packId).then((ok) => {
				if (ok) void this.bank.loadCue(() => this.ensureContext(), packId, cue, expectedEpoch);
			});
			return false;
		}
		const buf = this.bank.getBufferedCue(packId, cue);
		if (!buf || this.muted || this.hiddenSilenced || ctx.state !== 'running') {
			void this.bank.loadCue(() => this.ensureContext(), packId, cue);
			return false;
		}
		scheduleSfxVoice(ctx, this.sfxGain, buf, entry, opts);
		return true;
	}

	/** Plays a lightweight Web Audio oscillator fallback through the shared SFX bus. */
	playSynthTone(opts: SynthToneOptions): boolean {
		const ctx = this.ensureContext();
		if (!ctx || !this.sfxGain || this.muted || this.hiddenSilenced || ctx.state !== 'running') {
			return false;
		}
		playSynthToneOnBus(ctx, this.sfxGain, opts);
		return true;
	}

	async playBgm<P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		fadeSec = 0.5
	): Promise<boolean> {
		const expectedEpoch = this.bank.getPackEpoch(packId);
		const bgmGen = ++this.bgmSequence;
		if (!(await this.bank.initPack(packId))) return false;
		if (this.bank.getPackEpoch(packId) !== expectedEpoch || this.bgmSequence !== bgmGen)
			return false;
		const ctx = this.ensureContext();
		const entry = this.bank.getEntry(packId, cue);
		if (!ctx || !entry || !this.bgmGain) return false;

		const id = `${packId}/${cue}`;
		if (this.currentBgm?.id === id) return true;

		const buf = await this.bank.loadCue(() => this.ensureContext(), packId, cue, expectedEpoch);
		if (!buf || !this.bgmGain) return false;
		if (this.bank.getPackEpoch(packId) !== expectedEpoch || this.bgmSequence !== bgmGen)
			return false;
		if (this.currentBgm?.id === id) return true;
		if (ctx.state !== 'running') {
			this.pendingBgm = { packId, cue, fadeSec };
			return false;
		}

		this.pendingBgm = null;
		if (this.currentBgm) {
			fadeOutVoice(this.ctx, this.currentBgm, fadeSec);
			this.currentBgm = null;
		}
		this.setSlowMo(false);
		this.currentBgm = startBgmVoice(ctx, this.bgmGain, buf, id, packId, entry.volume, fadeSec);
		return true;
	}

	stopBgm(fadeSec = 0.35): void {
		this.bgmSequence += 1;
		this.pendingBgm = null;
		this.setSlowMo(false);
		if (!this.currentBgm) return;
		fadeOutVoice(this.ctx, this.currentBgm, fadeSec);
		this.currentBgm = null;
	}

	async playLoop<P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		opts?: PlaySfxOptions
	): Promise<void> {
		const expectedEpoch = this.bank.getPackEpoch(packId);
		const id = `${packId}/${cue}`;
		const reqGen = (this.loopRequests.get(id) ?? 0) + 1;
		this.loopRequests.set(id, reqGen);

		if (!(await this.bank.initPack(packId))) return;
		if (this.bank.getPackEpoch(packId) !== expectedEpoch || this.loopRequests.get(id) !== reqGen) {
			return;
		}
		const ctx = this.ensureContext();
		const entry = this.bank.getEntry(packId, cue);
		if (!ctx || !entry || !this.sfxGain || this.activeLoops.has(id)) return;

		const buf = await this.bank.loadCue(() => this.ensureContext(), packId, cue, expectedEpoch);
		if (!buf || !this.sfxGain || this.activeLoops.has(id)) return;
		if (this.bank.getPackEpoch(packId) !== expectedEpoch || this.loopRequests.get(id) !== reqGen) {
			return;
		}
		if (ctx.state !== 'running') {
			this.pendingLoops.set(id, { packId, cue, opts });
			return;
		}

		this.pendingLoops.delete(id);
		this.activeLoops.set(
			id,
			startLoopVoice(ctx, this.sfxGain, buf, id, packId, entry.volume, opts)
		);
	}

	stopLoop<P extends AudioPackId>(packId: P, cue: AudioCueKey<P>, fadeSec = 0.2): void {
		const id = `${packId}/${cue}`;
		this.loopRequests.set(id, (this.loopRequests.get(id) ?? 0) + 1);
		this.pendingLoops.delete(id);
		const voice = this.activeLoops.get(id);
		if (!voice) return;
		this.activeLoops.delete(id);
		fadeOutVoice(this.ctx, voice, fadeSec);
	}

	updateLoopParams<P extends AudioPackId>(
		packId: P,
		cue: AudioCueKey<P>,
		opts: LoopModulationOptions
	): void {
		const ctx = this.ctx;
		if (!ctx || this.muted || this.hiddenSilenced || ctx.state !== 'running') return;
		const voice = this.activeLoops.get(`${packId}/${cue}`);
		if (!voice) return;
		const now = ctx.currentTime;
		const tc = Math.max(0.01, opts.timeConstantSec ?? 0.05);
		if (opts.volume !== undefined) {
			const nextVol = clampAudio(opts.volume, 0.0001, 1);
			if (typeof voice.gain.gain.setTargetAtTime === 'function') {
				voice.gain.gain.setTargetAtTime(nextVol, now, tc);
			} else {
				voice.gain.gain.value = nextVol;
			}
		}
		if (opts.rate !== undefined) {
			const nextRate = clampAudio(opts.rate, 0.4, 3);
			if (typeof voice.source.playbackRate.setTargetAtTime === 'function') {
				voice.source.playbackRate.setTargetAtTime(nextRate, now, tc);
			} else {
				voice.source.playbackRate.value = nextRate;
			}
		}
	}

	stopLoopsForPack(packId: AudioPackId, fadeSec = 0.2): void {
		stopPackVoicesInMaps({
			ctx: this.ctx,
			packId,
			fadeSec,
			pendingLoops: this.pendingLoops,
			loopRequests: this.loopRequests,
			activeLoops: this.activeLoops
		});
	}

	setSlowMo(active: boolean): void {
		if (!this.bgmFilter || !this.bgmGain || !this.ctx) return;
		const now = this.ctx.currentTime;
		this.bgmFilter.frequency.setTargetAtTime(active ? 650 : 20_000, now, 0.08);
		this.bgmGain.gain.setTargetAtTime(active ? 0.55 * this.bgmVolume : this.bgmVolume, now, 0.08);
	}

	private applyEffectiveMasterGain(immediate = false): void {
		applyMasterGainNodeValue(this.ctx, this.masterGain, this.getEffectiveMasterVolume(), immediate);
	}

	private getEffectiveMasterVolume(): number {
		return this.muted || this.hiddenSilenced || this.outputSuspensions > 0 ? 0 : this.masterVolume;
	}

	suspendOutput(): () => void {
		this.outputSuspensions += 1;
		this.applyEffectiveMasterGain(true);
		let released = false;
		return () => {
			if (released) return;
			released = true;
			this.outputSuspensions -= 1;
			this.applyEffectiveMasterGain();
		};
	}

	private suspendForVisibility(ctx: AudioContext): void {
		if (this.visibilitySuspended || ctx.state !== 'running') return;
		this.visibilitySuspended = true;
		void ctx.suspend().catch(() => {
			this.visibilitySuspended = false;
		});
	}

	setHiddenSilenced(hidden: boolean): void {
		this.hiddenSilenced = hidden;
		this.applyEffectiveMasterGain(hidden);
		const ctx = this.ctx;
		if (!ctx) return;
		if (hidden) this.suspendForVisibility(ctx);
		else if (this.visibilitySuspended) {
			this.visibilitySuspended = false;
			// Queue resume even if suspend has not yet changed the reported state.
			void ctx.resume().catch(() => undefined);
		}
	}

	isHiddenSilenced(): boolean {
		return this.hiddenSilenced;
	}

	setMuted(muted: boolean): void {
		this.muted = muted;
		saveAudioPrefs(this.getPrefsSnapshot());
		this.applyEffectiveMasterGain();
		this.emitPrefs();
	}

	toggleMute(): boolean {
		this.setMuted(!this.muted);
		return this.muted;
	}

	setChannelVolumes(partial: Partial<Omit<AudioPrefs, 'muted'>>): void {
		if (partial.masterVolume !== undefined) {
			this.masterVolume = clampAudio(partial.masterVolume, 0, 1);
			this.applyEffectiveMasterGain();
		}
		if (partial.bgmVolume !== undefined) {
			this.bgmVolume = clampAudio(partial.bgmVolume, 0, 1);
			if (this.bgmGain && this.ctx) {
				this.bgmGain.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.02);
			}
		}
		if (partial.sfxVolume !== undefined) {
			this.sfxVolume = clampAudio(partial.sfxVolume, 0, 1);
			if (this.sfxGain && this.ctx) {
				this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.02);
			}
		}
		saveAudioPrefs(this.getPrefsSnapshot());
		this.emitPrefs();
	}

	getSfxOutputNode(): SfxOutputConnection | null {
		const ctx = this.ensureContext();
		if (!ctx || !this.sfxGain) return null;
		return { context: ctx, node: this.sfxGain };
	}

	connectSynthBus(gain = 1): SynthBusConnection | null {
		const output = this.getSfxOutputNode();
		return output ? createSynthBusHandle(output.context, output.node, gain) : null;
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
		this.bank.bumpPackEpoch(packId);
		if (this.pendingBgm?.packId === packId) this.pendingBgm = null;
		if (this.currentBgm?.packId === packId) this.stopBgm(0.15);
		else if (!this.currentBgm) this.setSlowMo(false);
		this.stopLoopsForPack(packId, 0.15);
		clearPackBuffersFromMap(packId, this.bank.loading, this.bank.buffers);
	}

	releaseGame(slug: string): void {
		const pack = resolveAudioPack(slug);
		if (pack) this.releasePack(pack);
	}

	getCachedBufferCount(): number {
		return this.bank.buffers.size;
	}
}

export const platformAudio = new SideQuestAudioEngine();
