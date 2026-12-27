import { platformAudio } from '#lib/platform/audio/audio-engine.js';

/**
 * Lightweight zero-asset micro-SFX engine routed through Side Quest's shared
 * `platformAudio` synth bus (zero Howler.js, respects platform mute/volume/hidden state).
 */
export class SpaceWavesSoundEngine {
	private lastSlideAt = 0;
	private diamondStreak = 0;
	private lastDiamondAt = 0;
	private sfxVol = 0.8;
	private musicVol = 0.55;
	private lastBeatIndex = -1;
	private lastHalfBeatIndex = -1;
	private readonly unlockHandler = (): void => {
		platformAudio.unlock();
	};
	private attached = false;
	private destroyed = false;

	public setVolume(vol: number): void {
		this.sfxVol = Math.max(0, Math.min(1, vol));
	}

	public setMusicVolume(vol: number): void {
		this.musicVol = Math.max(0, Math.min(1, vol));
	}

	public resetBgmClock(): void {
		this.lastBeatIndex = -1;
		this.lastHalfBeatIndex = -1;
	}

	/**
	 * Zero-timer BPM-synced procedural synthwave pulse driven strictly by `elapsedLevelTime`.
	 * Automatically pauses when the simulation stops and leaks zero audio nodes.
	 */
	public tickBgm(elapsedLevelTime: number, bpm: number, worldId: string): void {
		if (this.destroyed || this.musicVol <= 0.01 || platformAudio.muted) return;
		const safeBpm = Math.max(90, Math.min(180, bpm));
		const beats = elapsedLevelTime * (safeBpm / 60);
		const beatIdx = Math.floor(beats);
		const halfIdx = Math.floor(beats * 2);

		const rootHz =
			worldId === 'special'
				? 69.3 // C#2
				: worldId === 'world3'
					? 73.42 // D2
					: worldId === 'world2'
						? 92.5 // F#2
						: 110.0; // A2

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
		if (!this.destroyed) platformAudio.unlock();
	}

	public playTap(climbing: boolean): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
		platformAudio.playSynthTone({
			fromFreq: climbing ? 340 : 230,
			toFreq: climbing ? 490 : 180,
			durationSec: 0.045,
			volume: 0.08 * this.sfxVol,
			type: 'triangle'
		});
	}

	public playSlideTick(): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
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
		const mult = 1 + this.diamondStreak * 0.08;
		platformAudio.playSynthTone({
			fromFreq: 660 * mult,
			toFreq: 1120 * mult,
			durationSec: 0.14,
			volume: 0.12 * this.sfxVol,
			type: 'sine'
		});
	}

	public playCheckpoint(): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
		platformAudio.playSynthTone({
			fromFreq: 440,
			toFreq: 740,
			durationSec: 0.16,
			volume: 0.11 * this.sfxVol,
			type: 'triangle'
		});
	}

	public playCrash(): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
		platformAudio.playSynthTone({
			fromFreq: 185,
			toFreq: 46,
			durationSec: 0.24,
			volume: 0.2 * this.sfxVol,
			type: 'sawtooth'
		});
	}

	public playWin(): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
		platformAudio.playSynthTone({
			fromFreq: 523.25,
			toFreq: 1046.5,
			durationSec: 0.34,
			volume: 0.16 * this.sfxVol,
			type: 'triangle'
		});
	}

	public playLevelUp(): void {
		if (this.destroyed || this.sfxVol <= 0.01) return;
		platformAudio.playSynthTone({
			fromFreq: 440,
			toFreq: 880,
			durationSec: 0.24,
			volume: 0.14 * this.sfxVol,
			type: 'triangle'
		});
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		if (this.attached && typeof document !== 'undefined') {
			document.removeEventListener('touchend', this.unlockHandler);
			document.removeEventListener('click', this.unlockHandler);
		}
		this.attached = false;
	}
}
