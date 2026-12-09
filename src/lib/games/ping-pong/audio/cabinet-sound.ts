import { platformAudio } from '#lib/platform/audio/audio-engine.js';

export class CabinetSound {
	private context: AudioContext | undefined;
	private hitToggle = false;
	private muted = false;

	setMuted(muted: boolean): void {
		this.muted = muted;
	}

	enable(): void {
		platformAudio.unlock();
		if (typeof AudioContext === 'undefined') return;
		this.context ??= new AudioContext();
		if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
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
		const context = this.context;
		if (this.muted || context?.state !== 'running') return;
		const oscillator = context.createOscillator();
		const gain = context.createGain();
		const now = context.currentTime;
		oscillator.type = type;
		oscillator.frequency.setValueAtTime(from, now);
		oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
		gain.gain.setValueAtTime(0.065, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
		oscillator.connect(gain).connect(context.destination);
		oscillator.start();
		oscillator.stop(now + duration);
		oscillator.onended = () => {
			oscillator.disconnect();
			gain.disconnect();
		};
	}

	dispose(): void {
		if (this.context) void this.context.close().catch(() => undefined);
	}
}
