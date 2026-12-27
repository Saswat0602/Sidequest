import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';

const PACK_ID = 'ricochet-breaker' as const;
type RicochetCue = AudioCueKey<typeof PACK_ID>;

const HIT_CUES: readonly RicochetCue[] = [
	'brick_hit_01',
	'brick_hit_02',
	'brick_hit_03',
	'brick_hit_04',
	'brick_hit_05',
	'brick_hit_06',
	'brick_hit_07',
	'brick_hit_08'
];

/**
 * Ricochet Breaker audio adapter routed exclusively through `platformAudio`.
 * Strictly rate-limits high-frequency impact cues so 100-ball volleys stay crisp.
 */
export class RicochetAudio {
	private activeBgm: RicochetCue | null = null;
	private lastBrickHitMs = -1000;
	private lastWallMs = -1000;
	private lastEmitMs = -1000;
	private lastAimMs = -1000;
	private destroyed = false;

	private playCue(cue: RicochetCue, volume?: number): boolean {
		if (this.destroyed) return true;
		return platformAudio.play(PACK_ID, cue, volume !== undefined ? { volume } : undefined);
	}

	public unlock(): void {
		if (!this.destroyed) platformAudio.unlock();
	}

	public playMenuBgm(): void {
		this.switchBgm('bgm_menu', 0.45);
	}

	public syncGameplayBgm(dangerActive: boolean): void {
		this.switchBgm(dangerActive ? 'bgm_danger_low' : 'bgm_gameplay', 0.55);
	}

	private switchBgm(cue: RicochetCue, fadeSec: number): void {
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

	public playAimTick(nowMs = performance.now()): void {
		if (nowMs - this.lastAimMs < 75) return;
		this.lastAimMs = nowMs;
		this.playCue('aim_tick', 0.28);
	}

	public playLaunchVolley(): void {
		if (!this.playCue('launch_volley')) {
			platformAudio.playSynthTone({
				fromFreq: 380,
				toFreq: 680,
				durationSec: 0.1,
				volume: 0.08,
				type: 'sine'
			});
		}
	}

	public playBallEmit(nowMs = performance.now()): void {
		if (nowMs - this.lastEmitMs < 55) return;
		this.lastEmitMs = nowMs;
		this.playCue('launch_ball_tick', 0.26);
	}

	public playWallBounce(nowMs = performance.now()): void {
		if (nowMs - this.lastWallMs < 90) return;
		this.lastWallMs = nowMs;
		this.playCue('wall_bounce', 0.34);
	}

	public playBrickHit(combo: number, nowMs = performance.now()): void {
		if (nowMs - this.lastBrickHitMs < 65) return;
		this.lastBrickHitMs = nowMs;
		const idx = Math.max(0, Math.min(HIT_CUES.length - 1, Math.floor(combo / 3)));
		if (!this.playCue(HIT_CUES[idx])) {
			platformAudio.playSynthTone({
				fromFreq: 340 + idx * 45,
				toFreq: 380 + idx * 45,
				durationSec: 0.04,
				volume: 0.04,
				type: 'triangle'
			});
		}
	}

	public playArmorHit(nowMs = performance.now()): void {
		if (nowMs - this.lastBrickHitMs < 65) return;
		this.lastBrickHitMs = nowMs;
		this.playCue('brick_armor_hit', 0.62);
	}

	public playBrickBreak(): void {
		this.playCue('brick_break', 0.78);
	}

	public playPlusBall(): void {
		if (!this.playCue('plus_ball_pickup')) {
			platformAudio.playSynthTone({
				fromFreq: 760,
				toFreq: 1120,
				durationSec: 0.1,
				volume: 0.09,
				type: 'sine'
			});
		}
	}

	public playLaser(): void {
		this.playCue('powerup_laser_row', 0.84);
	}

	public playBomb(): void {
		this.playCue('powerup_bomb_blast', 0.88);
	}

	public playScatter(): void {
		this.playCue('powerup_scatter', 0.78);
	}

	public playComboSurge(): void {
		this.playCue('combo_surge', 0.85);
	}

	public playFastForward(): void {
		this.playCue('fast_forward', 0.72);
	}

	public playRecall(): void {
		this.playCue('balls_recall', 0.74);
	}

	public playRowDescend(): void {
		this.playCue('row_descend', 0.58);
	}

	public playDangerAlert(): void {
		this.playCue('danger_alert', 0.68);
	}

	public playAllClear(): void {
		this.playCue('stage_clear', 0.9);
	}

	public playGameOver(): void {
		this.stopBgm(0.18);
		this.playCue('bgm_gameover_stinger', 0.72);
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.activeBgm = null;
		platformAudio.releasePack(PACK_ID);
	}
}
