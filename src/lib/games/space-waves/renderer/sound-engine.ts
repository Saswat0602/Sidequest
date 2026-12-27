import { platformAudio } from '#lib/platform/audio/audio-engine.js';

/**
 * Lightweight zero-asset micro-SFX engine routed through Side Quest's shared
 * `platformAudio` synth bus (zero Howler.js, respects platform mute/volume/hidden state).
 */
export class SpaceWavesSoundEngine {
	private lastSlideAt = 0;
	private diamondStreak = 0;
	private lastDiamondAt = 0;
	private readonly unlockHandler = (): void => {
		platformAudio.unlock();
	};
	private attached = false;
	private destroyed = false;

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
		if (this.destroyed) return;
		platformAudio.playSynthTone({
			fromFreq: climbing ? 340 : 230,
			toFreq: climbing ? 490 : 180,
			durationSec: 0.045,
			volume: 0.08,
			type: 'triangle'
		});
	}

	public playSlideTick(): void {
		if (this.destroyed) return;
		const now = performance.now();
		if (now - this.lastSlideAt < 75) return;
		this.lastSlideAt = now;
		platformAudio.playSynthTone({
			fromFreq: 190,
			toFreq: 155,
			durationSec: 0.032,
			volume: 0.035,
			type: 'sawtooth'
		});
	}

	public playDiamond(): void {
		if (this.destroyed) return;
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
			volume: 0.12,
			type: 'sine'
		});
	}

	public playCheckpoint(): void {
		if (this.destroyed) return;
		platformAudio.playSynthTone({
			fromFreq: 440,
			toFreq: 740,
			durationSec: 0.16,
			volume: 0.11,
			type: 'triangle'
		});
	}

	public playCrash(): void {
		if (this.destroyed) return;
		platformAudio.playSynthTone({
			fromFreq: 185,
			toFreq: 46,
			durationSec: 0.24,
			volume: 0.2,
			type: 'sawtooth'
		});
	}

	public playWin(): void {
		if (this.destroyed) return;
		platformAudio.playSynthTone({
			fromFreq: 523.25,
			toFreq: 1046.5,
			durationSec: 0.34,
			volume: 0.16,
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
