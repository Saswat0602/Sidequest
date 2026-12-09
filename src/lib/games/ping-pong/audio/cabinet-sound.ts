import { platformAudio } from '#lib/platform/audio/audio-engine.js';

export class CabinetSound {
	private hitToggle = false;

	enable(): void {
		platformAudio.unlock();
	}

	setMuted(muted: boolean): void {
		platformAudio.setMuted(muted);
	}

	hitPaddle(rally: number): void {
		this.hitToggle = !this.hitToggle;
		const cue = this.hitToggle ? 'paddle_hit_1' : 'paddle_hit_2';
		if (!platformAudio.play('pingpong', cue, { combo: Math.min(8, Math.floor(rally / 3)) })) {
			this.tone(440 + Math.min(rally, 18) * 28, 280, 0.08);
		}
	}

	smash(): void {
		if (!platformAudio.play('pingpong', 'power_smash')) {
			this.tone(230, 100, 0.16, 'sawtooth');
		}
	}

	shieldSave(): void {
		if (!platformAudio.play('pingpong', 'net_cord')) {
			this.tone(650, 340, 0.15);
		}
	}

	powerPickup(): void {
		if (!platformAudio.play('pingpong', 'table_bounce')) {
			this.tone(310, 920, 0.19);
		}
	}

	scorePoint(playerScored: boolean): void {
		const cue = playerScored ? 'point_win' : 'point_lose';
		if (!platformAudio.play('pingpong', cue)) {
			this.tone(380, 170, 0.24);
		}
	}

	tone(from: number, to: number, duration: number, type: OscillatorType = 'triangle'): void {
		platformAudio.playSynthTone({
			fromFreq: from,
			toFreq: to,
			durationSec: duration,
			volume: 0.065,
			type
		});
	}

	dispose(): void {
		// Lifecycle cleanup and BGM release are owned centrally by GameShell + platformAudio
	}
}
