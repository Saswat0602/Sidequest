import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';

const PACK_ID = 'stack-tower' as const;
type StackCue = AudioCueKey<typeof PACK_ID>;

const PERFECT_CUES: readonly StackCue[] = [
	'perfect_01',
	'perfect_02',
	'perfect_03',
	'perfect_04',
	'perfect_05',
	'perfect_06',
	'perfect_07',
	'perfect_08'
];

/**
 * Stack Tower 3D audio adapter routed exclusively through `platformAudio`.
 * Plays real decoded `.ogg`/`.mp3` assets with lightweight procedural synth fallbacks.
 */
export class StackTowerAudio {
	private activeBgm: StackCue | null = null;
	private destroyed = false;

	private playCue(cue: StackCue, volume?: number): boolean {
		if (this.destroyed) return true;
		return platformAudio.play(PACK_ID, cue, volume !== undefined ? { volume } : undefined);
	}

	public unlock(): void {
		if (!this.destroyed) platformAudio.unlock();
	}

	public playMenuBgm(): void {
		this.switchBgm('bgm_menu', 0.45);
	}

	public syncGameplayBgm(height: number, feverActive: boolean): void {
		const target: StackCue =
			height >= 20 || feverActive ? 'bgm_gameplay_high' : 'bgm_gameplay_chill';
		this.switchBgm(target, 0.55);
	}

	private switchBgm(cue: StackCue, fadeSec: number): void {
		if (this.destroyed || platformAudio.muted) return;
		if (this.activeBgm === cue && platformAudio.isBgmActive()) return;
		this.activeBgm = cue;
		void platformAudio.playBgm(PACK_ID, cue, fadeSec);
	}

	public stopBgm(fadeSec = 0.25): void {
		this.activeBgm = null;
		platformAudio.stopBgm(fadeSec);
	}

	public setPaused(paused: boolean): void {
		if (!this.destroyed) platformAudio.setSlowMo(paused);
	}

	public playStart(): void {
		if (!this.playCue('ui_start')) {
			platformAudio.playSynthTone({
				fromFreq: 330,
				toFreq: 660,
				durationSec: 0.14,
				volume: 0.1,
				type: 'triangle'
			});
		}
	}

	public playDrop(): void {
		if (!this.playCue('drop_place')) {
			platformAudio.playSynthTone({
				fromFreq: 210,
				toFreq: 130,
				durationSec: 0.08,
				volume: 0.1,
				type: 'sine'
			});
		}
	}

	public playSlice(): void {
		this.playCue('slice_trim', 0.72);
	}

	public playPerfect(combo: number): void {
		const idx = Math.max(0, Math.min(PERFECT_CUES.length - 1, combo - 1));
		const cue = PERFECT_CUES[idx];
		if (!this.playCue(cue)) {
			const freq = 440 * Math.pow(1.09, Math.min(combo, 10));
			platformAudio.playSynthTone({
				fromFreq: freq,
				toFreq: freq * 1.12,
				durationSec: 0.16,
				volume: 0.12,
				type: 'triangle'
			});
		}
	}

	public playFever(): void {
		this.playCue('perfect_max_fever', 0.92);
	}

	public playExpand(): void {
		this.playCue('block_expand', 0.84);
	}

	public playMilestone(): void {
		this.playCue('milestone_10', 0.85);
	}

	public playDangerThin(): void {
		this.playCue('danger_thin', 0.72);
	}

	public playNewRecord(): void {
		this.playCue('new_record', 0.88);
	}

	public playGameOver(): void {
		this.stopBgm(0.18);
		if (!this.playCue('miss_fail')) {
			platformAudio.playSynthTone({
				fromFreq: 220,
				toFreq: 65,
				durationSec: 0.28,
				volume: 0.16,
				type: 'sawtooth'
			});
		}
		this.playCue('bgm_gameover_stinger', 0.68);
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.activeBgm = null;
		platformAudio.releasePack(PACK_ID);
	}
}
