export class CabinetSound {
	private context: AudioContext | undefined;

	enable(): void {
		if (typeof AudioContext === 'undefined') return;
		this.context ??= new AudioContext();
		if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
	}

	tone(from: number, to: number, duration: number, type: OscillatorType = 'triangle'): void {
		const context = this.context;
		if (context?.state !== 'running') return;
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
