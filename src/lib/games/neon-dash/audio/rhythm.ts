import { platformAudio } from '#lib/platform/audio/audio-engine.js';

const patterns = [
	[110, 110, 130.81, 146.83, 110, 164.81, 146.83, 130.81],
	[130.81, 155.56, 130.81, 196, 174.61, 155.56, 146.83, 155.56]
];

export class RhythmAudio {
	private context: AudioContext | undefined;
	private output: GainNode | undefined;
	private lastBeat = -1;
	private muted = false;
	private bgmStarted = false;

	enable(): void {
		platformAudio.unlock();
		void platformAudio.playBgm('neon-dash', 'bgm_dash', 0.4).then((started) => {
			this.bgmStarted = started;
		});
		if (typeof AudioContext === 'undefined') return;
		if (!this.context) {
			this.context = new AudioContext();
			this.output = this.context.createGain();
			this.output.connect(this.context.destination);
			this.setMuted(this.muted);
		}
		if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
	}

	setMuted(muted: boolean): void {
		this.muted = muted;
		platformAudio.setMuted(muted);
		if (this.output) this.output.gain.value = muted ? 0 : 1;
	}

	setPaused(paused: boolean): void {
		platformAudio.setSlowMo(paused);
	}

	stopBgm(): void {
		this.bgmStarted = false;
		platformAudio.stopBgm(0.3);
	}

	beat(elapsed: number, bpm: number, advanced: boolean): void {
		const beat = Math.floor((elapsed * bpm) / 60);
		if (beat === this.lastBeat) return;
		this.lastBeat = beat;
		if (this.bgmStarted) return;
		const pattern = patterns[Number(advanced)];
		this.tone(beat % 2 === 0 ? 105 : 77, 42, 0.11, 0.14);
		this.tone(pattern[beat % pattern.length], pattern[beat % pattern.length], 0.22, 0.09);
	}

	effect(kind: 'jump' | 'bounce' | 'flip' | 'crash' | 'clear'): void {
		switch (kind) {
			case 'jump':
				if (!platformAudio.play('neon-dash', 'jump')) this.tone(280, 540, 0.08, 0.06);
				break;
			case 'bounce':
				if (!platformAudio.play('neon-dash', 'speed_pad')) this.tone(390, 870, 0.15, 0.09);
				break;
			case 'flip':
				if (!platformAudio.play('neon-dash', 'gravity_flip')) this.tone(620, 180, 0.2, 0.1);
				break;
			case 'crash':
				if (!platformAudio.play('neon-dash', 'crash_shatter')) this.tone(125, 35, 0.2, 0.12);
				break;
			case 'clear':
				if (!platformAudio.play('shared', 'star_3')) this.tone(440, 880, 0.38, 0.1);
				break;
		}
	}

	private tone(from: number, to: number, duration: number, volume: number): void {
		const context = this.context;
		if (this.muted || context?.state !== 'running' || !this.output) return;
		const oscillator = context.createOscillator();
		const envelope = context.createGain();
		const time = context.currentTime;
		oscillator.type = 'triangle';
		oscillator.frequency.setValueAtTime(from, time);
		oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
		envelope.gain.setValueAtTime(volume, time);
		envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
		oscillator.connect(envelope).connect(this.output);
		oscillator.onended = () => {
			oscillator.disconnect();
			envelope.disconnect();
		};
		oscillator.start(time);
		oscillator.stop(time + duration);
	}

	dispose(): void {
		this.stopBgm();
		if (this.context) void this.context.close().catch(() => undefined);
	}
}
