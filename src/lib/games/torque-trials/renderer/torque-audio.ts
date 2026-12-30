import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';
import type { TorqueFrameEvents, TorqueStageDef } from '#lib/games/torque-trials/game/types.js';

const PACK_ID = 'torque-trials' as const;
type TorqueCue = AudioCueKey<typeof PACK_ID>;

export class TorqueAudio {
	private activeBgm: TorqueCue | null = null;
	private engineRunning = false;
	private skidding = false;
	private lastCompressMs = -1000;
	private destroyed = false;

	private play(cue: TorqueCue, volume?: number): void {
		if (this.destroyed) return;
		platformAudio.play(PACK_ID, cue, volume !== undefined ? { volume } : undefined);
	}

	private switchBgm(cue: TorqueCue, fadeSec: number): void {
		if (this.destroyed || platformAudio.muted) return;
		if (this.activeBgm === cue && platformAudio.isBgmActive()) return;
		this.activeBgm = cue;
		void platformAudio.playBgm(PACK_ID, cue, fadeSec);
	}

	public unlock(): void {
		if (!this.destroyed) platformAudio.unlock();
	}

	public preload(): void {
		if (this.destroyed) return;
		void platformAudio.preloadPack(PACK_ID);
	}

	public playMenuBgm(): void {
		this.stopDriveLoops();
		this.switchBgm('bgm_menu', 0.45);
	}

	public playStageBgm(bgmKey: TorqueStageDef['bgmKey']): void {
		this.switchBgm(bgmKey, 0.5);
	}

	public stopBgm(fadeSec = 0.25): void {
		this.activeBgm = null;
		platformAudio.stopBgm(fadeSec);
	}

	public setPaused(paused: boolean): void {
		if (this.destroyed) return;
		if (paused) this.stopDriveLoops();
		platformAudio.setSlowMo(paused);
	}

	public syncDriveLoops(active: boolean, rpmRatio: number, skidding: boolean): void {
		if (this.destroyed || platformAudio.muted || !active) {
			this.stopDriveLoops();
			return;
		}
		if (!this.engineRunning) {
			this.engineRunning = true;
			void platformAudio.playLoop(PACK_ID, 'engine_idle_loop', { volume: 0.22 });
			void platformAudio.playLoop(PACK_ID, 'engine_rev_loop', { volume: 0.12 + rpmRatio * 0.22 });
		}
		if (skidding && !this.skidding) {
			this.skidding = true;
			void platformAudio.playLoop(PACK_ID, 'tire_skid_loop', { volume: 0.22 });
		} else if (!skidding && this.skidding) {
			this.skidding = false;
			platformAudio.stopLoop(PACK_ID, 'tire_skid_loop', 0.15);
		}
	}

	public stopDriveLoops(): void {
		if (this.engineRunning || this.skidding) {
			this.engineRunning = false;
			this.skidding = false;
			platformAudio.stopLoopsForPack(PACK_ID, 0.18);
		}
	}

	public playUiClick(): void {
		if (!this.destroyed) platformAudio.play('shared', 'ui_click', { volume: 0.5 });
	}

	public processFrameEvents(ev: TorqueFrameEvents, nowMs = performance.now()): void {
		if (this.destroyed) return;
		if (ev.compress && nowMs - this.lastCompressMs > 180) {
			this.lastCompressMs = nowMs;
			this.play('suspension_compress', 0.45);
		}
		if (ev.bottomOut) this.play('suspension_bottom_out', 0.72);
		if (ev.scrape) this.play('chassis_scrape', 0.56);
		if (ev.bridgeCreak) this.play('bridge_creak', 0.64);
		if (ev.bridgeSnap) this.play('bridge_snap', 0.8);
		if (ev.seesawClank) this.play('seesaw_clank', 0.66);
		if (ev.crateSmash) this.play('crate_smash', 0.74);
		if (ev.barrelExplode) this.play('barrel_explode', 0.85);
		if (ev.boostPad) this.play('turbo_boost', 0.82);
		if (ev.checkpoint) this.play('checkpoint', 0.76);
		if (ev.flipComplete) this.play('flip_complete', 0.82);
		if (ev.airtimeWhoosh) this.play('airtime_whoosh', 0.52);
		if (ev.crashed) {
			this.stopDriveLoops();
			this.stopBgm(0.15);
			this.play('crash_wreck', 0.82);
			this.play('bgm_crash_stinger', 0.65);
		}
		if (ev.finished) {
			this.stopDriveLoops();
			this.stopBgm(0.3);
			this.play('finish_fanfare', 0.88);
			this.play('star_award', 0.72);
		}
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.stopDriveLoops();
		this.activeBgm = null;
		platformAudio.releasePack(PACK_ID);
	}
}
