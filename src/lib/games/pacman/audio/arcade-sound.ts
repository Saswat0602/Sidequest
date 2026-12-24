import type { SirenTier } from '#lib/games/pacman/game/types.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';

type PacmanSirenCue = 'siren_tier1' | 'siren_tier2' | 'siren_fright' | 'siren_eyes';

const SIREN_CUE_MAP: Readonly<Record<Exclude<SirenTier, 'none'>, PacmanSirenCue>> = {
	tier1: 'siren_tier1',
	tier2: 'siren_tier2',
	fright: 'siren_fright',
	eyes: 'siren_eyes'
};

export class PacmanAudio {
	private activeSiren: SirenTier = 'none';
	private paused = false;

	unlock(): void {
		platformAudio.unlock();
	}

	setMuted(muted: boolean): void {
		platformAudio.setMuted(muted);
		if (muted) this.stopSiren();
	}

	setPaused(paused: boolean): void {
		this.paused = paused;
		platformAudio.setSlowMo(paused);
		if (paused) this.stopSiren();
	}

	stopSiren(): void {
		if (this.activeSiren === 'none') return;
		const cue = SIREN_CUE_MAP[this.activeSiren];
		this.activeSiren = 'none';
		platformAudio.stopLoop('pacman', cue, 0.08);
	}

	syncSiren(tier: SirenTier): void {
		const effective: SirenTier = this.paused || platformAudio.muted ? 'none' : tier;
		if (effective === this.activeSiren) return;
		if (this.activeSiren !== 'none') {
			platformAudio.stopLoop('pacman', SIREN_CUE_MAP[this.activeSiren], 0.08);
		}
		this.activeSiren = effective;
		if (effective !== 'none') {
			void platformAudio.playLoop('pacman', SIREN_CUE_MAP[effective]);
		}
	}

	playIntro(): void {
		platformAudio.unlock();
		void platformAudio.preloadLaterSfx('pacman');
		if (!platformAudio.play('pacman', 'intro_jingle')) {
			this.tone(494, 622, 0.14, 0.055, 'square');
		}
	}

	playWaka(flip: boolean): void {
		const cue = flip ? 'waka_1' : 'waka_2';
		if (!platformAudio.play('pacman', cue)) {
			this.tone(flip ? 240 : 420, flip ? 420 : 240, 0.065, 0.06, 'triangle');
		}
	}

	playPowerPellet(): void {
		if (!platformAudio.play('pacman', 'power_pellet')) {
			this.tone(240, 620, 0.16, 0.07, 'triangle');
		}
	}

	playGhostEaten(): void {
		if (!platformAudio.play('pacman', 'ghost_eaten')) {
			this.tone(300, 1180, 0.18, 0.075, 'square');
		}
	}

	playFruit(): void {
		if (!platformAudio.play('pacman', 'fruit_bonus')) {
			this.tone(587, 880, 0.14, 0.07, 'triangle');
		}
	}

	playExtraLife(): void {
		if (!platformAudio.play('pacman', 'extra_life')) {
			this.tone(659, 1318, 0.24, 0.07, 'square');
		}
	}

	playDeath(): void {
		this.stopSiren();
		if (!platformAudio.play('pacman', 'death')) {
			this.tone(520, 110, 0.45, 0.075, 'sawtooth');
		}
	}

	private tone(
		fromFreq: number,
		toFreq: number,
		durationSec: number,
		volume: number,
		type: OscillatorType
	): void {
		platformAudio.playSynthTone({ fromFreq, toFreq, durationSec, volume, type });
	}

	dispose(): void {
		this.activeSiren = 'none';
		platformAudio.stopLoopsForPack('pacman', 0.1);
		platformAudio.setSlowMo(false);
	}
}
