import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';

export type SpaceWavesMusicContext =
	'menu' | 'world1' | 'world2' | 'world3' | 'special' | 'race' | 'endless';

const PACK_ID = 'space-waves' as const;

type SpaceWavesCue = AudioCueKey<typeof PACK_ID>;

const MUSIC_BY_CONTEXT: Readonly<Record<SpaceWavesMusicContext, SpaceWavesCue>> = {
	menu: 'bgm_menu_horizon',
	world1: 'bgm_w1_neon_pulse',
	world2: 'bgm_w2_cyber_grid',
	world3: 'bgm_w3_lava_core',
	special: 'bgm_sp_singularity',
	race: 'bgm_race_overdrive',
	endless: 'bgm_race_overdrive'
};

/**
 * Space Waves audio facade backed by Side Quest's shared `platformAudio` bus.
 * Uses decoded `.ogg`/`.mp3` assets from `static/audio/space-waves/` when cached
 * and falls back cleanly to lightweight procedural synth tones when uncached.
 */
export class SpaceWavesSoundEngine {
	private lastSlideAt = 0;
	private diamondStreak = 0;
	private lastDiamondAt = 0;
	private sfxVol = 0.8;
	private musicVol = 0.55;
	private lastBeatIndex = -1;
	private lastHalfBeatIndex = -1;
	private activeMusicCue: SpaceWavesCue | null = null;
	private requestedMusicCue: SpaceWavesCue | null = null;
	private sliding = false;
	private paused = false;
	private attached = false;
	private destroyed = false;

	private readonly unlockHandler = (): void => {
		platformAudio.unlock();
		if (this.requestedMusicCue && this.musicVol > 0.01 && !platformAudio.isBgmActive()) {
			void platformAudio.playBgm(PACK_ID, this.requestedMusicCue, 0.35);
		}
	};

	public setVolume(vol: number): void {
		this.sfxVol = Math.max(0, Math.min(1, vol));
		if (this.sfxVol <= 0.01 && this.sliding) {
			this.setSliding(false);
		}
	}

	public setMusicVolume(vol: number): void {
		const next = Math.max(0, Math.min(1, vol));
		this.musicVol = next;
		if (this.destroyed) return;
		if (next <= 0.01) {
			this.activeMusicCue = null;
			platformAudio.stopBgm(0.2);
		} else if (this.requestedMusicCue && this.activeMusicCue !== this.requestedMusicCue) {
			this.activeMusicCue = this.requestedMusicCue;
			void platformAudio.playBgm(PACK_ID, this.requestedMusicCue, 0.35);
		}
	}

	public playMusicForContext(context: SpaceWavesMusicContext): void {
		if (this.destroyed) return;
		const cue = MUSIC_BY_CONTEXT[context];
		this.requestedMusicCue = cue;
		if (this.musicVol <= 0.01 || platformAudio.muted) return;
		if (this.activeMusicCue === cue && platformAudio.isBgmActive()) return;
		this.activeMusicCue = cue;
		void platformAudio.playBgm(PACK_ID, cue, 0.4);
	}

	public stopMusic(fadeSec = 0.3): void {
		this.activeMusicCue = null;
		this.requestedMusicCue = null;
		platformAudio.stopBgm(fadeSec);
	}

	public setPaused(paused: boolean): void {
		if (this.destroyed || this.paused === paused) return;
		this.paused = paused;
		platformAudio.setSlowMo(paused);
		if (paused) this.setSliding(false);
	}

	public resetBgmClock(): void {
		this.lastBeatIndex = -1;
		this.lastHalfBeatIndex = -1;
	}

	/**
	 * Procedural BPM-synced synthwave fallback used only when decoded BGM is not active.
	 * Skips synth output whenever real `.ogg`/`.mp3` BGM is playing to prevent clashes.
	 */
	public tickBgm(elapsedLevelTime: number, bpm: number, worldId: string): void {
		if (
			this.destroyed ||
			this.paused ||
			this.musicVol <= 0.01 ||
			platformAudio.muted ||
			platformAudio.isBgmActive()
		) {
			return;
		}
		const safeBpm = Math.max(90, Math.min(180, bpm));
		const beats = elapsedLevelTime * (safeBpm / 60);
		const beatIdx = Math.floor(beats);
		const halfIdx = Math.floor(beats * 2);

		const rootHz =
			worldId === 'special'
				? 69.3
				: worldId === 'world3'
					? 73.42
					: worldId === 'world2'
						? 92.5
						: 110.0;

		if (beatIdx !== this.lastBeatIndex && beatIdx >= 0) {
			this.lastBeatIndex = beatIdx;
			const barStep = beatIdx % 4;
			const mult = barStep === 3 ? 1.1892 : barStep === 2 ? 0.8909 : 1.0;
			platformAudio.playSynthTone({
				fromFreq: rootHz * mult * 1.45,
				toFreq: rootHz * mult * 0.55,
				durationSec: 0.14,
				volume: 0.055 * this.musicVol,
				type: 'sine'
			});
		}

		if (halfIdx !== this.lastHalfBeatIndex && halfIdx >= 0) {
			this.lastHalfBeatIndex = halfIdx;
			const arp = [2, 2.378, 3, 2.67, 2, 3.56, 3, 2.378];
			const freq = rootHz * arp[halfIdx % arp.length];
			platformAudio.playSynthTone({
				fromFreq: freq,
				toFreq: freq * 1.01,
				durationSec: 0.085,
				volume: 0.022 * this.musicVol,
				type: 'triangle'
			});
		}
	}

	public attach(): void {
		if (this.attached || this.destroyed || typeof document === 'undefined') return;
		this.attached = true;
		document.addEventListener('touchend', this.unlockHandler, { passive: true });
		document.addEventListener('click', this.unlockHandler, { passive: true });
	}

	public unlock(): void {
		if (this.destroyed) return;
		platformAudio.unlock();
		if (this.requestedMusicCue && this.musicVol > 0.01 && !platformAudio.isBgmActive()) {
			void platformAudio.playBgm(PACK_ID, this.requestedMusicCue, 0.35);
		}
	}

	private playCue(cue: SpaceWavesCue, combo?: number, volumeScale = 1): boolean {
		if (this.destroyed || this.sfxVol <= 0.01) return true;
		const volume = Math.max(0, Math.min(1, this.sfxVol * volumeScale));
		return platformAudio.play(PACK_ID, cue, combo !== undefined ? { volume, combo } : { volume });
	}

	public playTap(climbing: boolean): void {
		const played = this.playCue(climbing ? 'tap_up' : 'tap_down');
		if (!played) {
			platformAudio.playSynthTone({
				fromFreq: climbing ? 340 : 230,
				toFreq: climbing ? 490 : 180,
				durationSec: 0.045,
				volume: 0.08 * this.sfxVol,
				type: 'triangle'
			});
		}
	}

	public setSliding(active: boolean): void {
		const next = active && !this.destroyed && !this.paused && this.sfxVol > 0.01;
		if (this.sliding === next) return;
		this.sliding = next;
		if (next) {
			void platformAudio.playLoop(PACK_ID, 'slide_loop', { volume: this.sfxVol * 0.8 });
		} else {
			platformAudio.stopLoop(PACK_ID, 'slide_loop', 0.08);
		}
	}

	public playSlideTick(): void {
		if (this.destroyed || this.sfxVol <= 0.01 || this.sliding) return;
		const now = performance.now();
		if (now - this.lastSlideAt < 75) return;
		this.lastSlideAt = now;
		platformAudio.playSynthTone({
			fromFreq: 190,
			toFreq: 155,
			durationSec: 0.032,
			volume: 0.035 * this.sfxVol,
			type: 'sawtooth'
		});
	}

	public playDiamond(): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
		const now = performance.now();
		if (now - this.lastDiamondAt < 1800) {
			this.diamondStreak = Math.min(8, this.diamondStreak + 1);
		} else {
			this.diamondStreak = 0;
		}
		this.lastDiamondAt = now;
		if (!this.playCue('diamond_pickup', this.diamondStreak)) {
			const mult = 1 + this.diamondStreak * 0.08;
			platformAudio.playSynthTone({
				fromFreq: 660 * mult,
				toFreq: 1120 * mult,
				durationSec: 0.14,
				volume: 0.12 * this.sfxVol,
				type: 'sine'
			});
		}
	}

	public playStarCoin(): void {
		if (!this.playCue('star_coin')) {
			platformAudio.playSynthTone({
				fromFreq: 784,
				toFreq: 1318,
				durationSec: 0.24,
				volume: 0.14 * this.sfxVol,
				type: 'sine'
			});
		}
	}

	public playCheckpoint(): void {
		if (!this.playCue('checkpoint_place')) {
			platformAudio.playSynthTone({
				fromFreq: 440,
				toFreq: 740,
				durationSec: 0.16,
				volume: 0.11 * this.sfxVol,
				type: 'triangle'
			});
		}
	}

	public playCheckpointUndo(): void {
		if (!this.playCue('checkpoint_undo')) {
			platformAudio.playSynthTone({
				fromFreq: 520,
				toFreq: 320,
				durationSec: 0.12,
				volume: 0.09 * this.sfxVol,
				type: 'triangle'
			});
		}
	}

	public playPortalSpeedUp(): void {
		if (!this.playCue('portal_speed_up')) {
			platformAudio.playSynthTone({
				fromFreq: 320,
				toFreq: 880,
				durationSec: 0.2,
				volume: 0.1 * this.sfxVol,
				type: 'sawtooth'
			});
		}
	}

	public playRaceRivalCrash(): void {
		this.playCue('race_rival_crash', undefined, 0.7);
	}

	public playRaceFinish(): void {
		this.setSliding(false);
		if (!this.playCue('race_finish_1st')) {
			this.playWin();
		}
	}

	public playShopUnlock(): void {
		if (!this.playCue('shop_unlock')) {
			platformAudio.playSynthTone({
				fromFreq: 480,
				toFreq: 960,
				durationSec: 0.26,
				volume: 0.13 * this.sfxVol,
				type: 'triangle'
			});
		}
	}

	public playWheelTick(): void {
		this.playCue('wheel_tick', undefined, 0.75);
	}

	public playCrash(): void {
		this.setSliding(false);
		if (!this.playCue('crash_shatter')) {
			platformAudio.playSynthTone({
				fromFreq: 185,
				toFreq: 46,
				durationSec: 0.24,
				volume: 0.2 * this.sfxVol,
				type: 'sawtooth'
			});
		}
	}

	public playWin(): void {
		this.setSliding(false);
		if (!this.playCue('level_win')) {
			platformAudio.playSynthTone({
				fromFreq: 523.25,
				toFreq: 1046.5,
				durationSec: 0.34,
				volume: 0.16 * this.sfxVol,
				type: 'triangle'
			});
		}
	}

	public playLevelUp(): void {
		if (!this.playCue('shop_unlock', undefined, 0.9)) {
			platformAudio.playSynthTone({
				fromFreq: 440,
				toFreq: 880,
				durationSec: 0.24,
				volume: 0.14 * this.sfxVol,
				type: 'triangle'
			});
		}
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.sliding = false;
		this.activeMusicCue = null;
		this.requestedMusicCue = null;
		if (this.attached && typeof document !== 'undefined') {
			document.removeEventListener('touchend', this.unlockHandler);
			document.removeEventListener('click', this.unlockHandler);
		}
		this.attached = false;
		platformAudio.releasePack(PACK_ID);
	}
}
