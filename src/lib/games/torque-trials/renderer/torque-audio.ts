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
	private lastCoinMs = -1000;
	private lastLowFuelBeepMs = -1000;
	private lastCountdownSec = -1;
	private sfxVolume = 1.0;
	private musicVolume = 1.0;
	private hapticsEnabled = true;
	private coinStreak = 0;
	private prevRpmBand = 0;
	private destroyed = false;

	private vibrate(pattern: number | number[]): void {
		if (
			!this.hapticsEnabled ||
			this.destroyed ||
			platformAudio.muted ||
			typeof navigator === 'undefined' ||
			typeof navigator.vibrate !== 'function'
		) {
			return;
		}
		try {
			navigator.vibrate(pattern);
		} catch {
			// Ignore blocked vibration calls
		}
	}

	public setSfxVolume(vol: number): void {
		this.sfxVolume = Math.max(0, Math.min(1, vol));
	}

	public setMusicVolume(vol: number): void {
		this.musicVolume = Math.max(0, Math.min(1, vol));
	}

	public setHapticsEnabled(enabled: boolean): void {
		this.hapticsEnabled = enabled;
	}

	public playCountdownTick(secRemaining: number): void {
		const whole = Math.ceil(secRemaining);
		if (whole <= 0 || whole === this.lastCountdownSec) return;
		this.lastCountdownSec = whole;
		this.play('countdown_beep', 0.55);
	}

	public playCountdownGo(): void {
		this.lastCountdownSec = -1;
		this.play('countdown_go', 0.72);
	}

	public resetCountdown(): void {
		this.lastCountdownSec = -1;
	}

	private play(cue: TorqueCue, volume = 1): void {
		if (this.destroyed || this.sfxVolume <= 0.001) return;
		platformAudio.play(PACK_ID, cue, { volume: volume * this.sfxVolume });
	}

	private tone(
		freq: number,
		endFreq: number,
		duration: number,
		volume: number,
		type: OscillatorType = 'triangle'
	): void {
		if (this.destroyed || platformAudio.muted || this.sfxVolume <= 0.001) return;
		platformAudio.playSynthTone({
			fromFreq: freq,
			toFreq: endFreq,
			durationSec: duration,
			volume: volume * this.sfxVolume,
			type
		});
	}

	private switchBgm(cue: TorqueCue, fadeSec: number): void {
		if (this.destroyed || platformAudio.muted || this.musicVolume <= 0.001) return;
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

	public syncDriveLoops(
		active: boolean,
		rpmRatio: number,
		skidding: boolean,
		gasActive = false,
		turboActive = false,
		lowFuel = false,
		nowMs = performance.now()
	): void {
		if (this.destroyed || platformAudio.muted || !active) {
			this.stopDriveLoops();
			return;
		}
		const r = Math.max(0, Math.min(1.25, rpmRatio + (turboActive ? 0.2 : 0)));
		if (!this.engineRunning) {
			this.engineRunning = true;
			void platformAudio.playLoop(PACK_ID, 'engine_idle_loop', { volume: 0.2 });
			void platformAudio.playLoop(PACK_ID, 'engine_rev_loop', { volume: 0.1 + r * 0.24 });
		} else {
			const idleVol = Math.max(0.04, 0.22 - r * 0.14);
			const revVol = 0.08 + r * 0.28 + (gasActive ? 0.06 : 0);
			platformAudio.updateLoopParams(PACK_ID, 'engine_idle_loop', {
				volume: idleVol,
				rate: 0.88 + r * 0.35,
				timeConstantSec: 0.06
			});
			platformAudio.updateLoopParams(PACK_ID, 'engine_rev_loop', {
				volume: Math.min(0.42, revVol),
				rate: 0.72 + r * 0.92,
				timeConstantSec: 0.05
			});
		}

		// Subtle shift pop at high RPM band transitions
		const band = r > 0.78 ? 2 : r > 0.45 ? 1 : 0;
		if (band > this.prevRpmBand && gasActive) {
			this.tone(110 + band * 35, 72, 0.06, 0.06, 'sawtooth');
		}
		this.prevRpmBand = band;

		if (skidding && !this.skidding) {
			this.skidding = true;
			void platformAudio.playLoop(PACK_ID, 'tire_skid_loop', { volume: 0.2 });
		} else if (!skidding && this.skidding) {
			this.skidding = false;
			platformAudio.stopLoop(PACK_ID, 'tire_skid_loop', 0.14);
		}

		if (lowFuel && nowMs - this.lastLowFuelBeepMs > 1_350) {
			this.lastLowFuelBeepMs = nowMs;
			this.tone(680, 620, 0.11, 0.14, 'square');
		}
	}

	public stopDriveLoops(): void {
		this.lastCountdownSec = -1;
		if (this.engineRunning || this.skidding) {
			this.engineRunning = false;
			this.skidding = false;
			this.prevRpmBand = 0;
			platformAudio.stopLoopsForPack(PACK_ID, 0.18);
		}
	}

	public playUiClick(): void {
		if (!this.destroyed) platformAudio.play('shared', 'ui_click', { volume: 0.5 });
	}

	public playUpgradeBuy(): void {
		this.tone(520, 880, 0.14, 0.18, 'triangle');
	}

	public processFrameEvents(ev: TorqueFrameEvents, nowMs = performance.now()): void {
		if (this.destroyed) return;
		if (ev.compress && nowMs - this.lastCompressMs > 180) {
			this.lastCompressMs = nowMs;
			this.play('suspension_compress', 0.45);
		}
		if (ev.coinCollected) {
			this.coinStreak = nowMs - this.lastCoinMs < 650 ? Math.min(8, this.coinStreak + 1) : 0;
			this.lastCoinMs = nowMs;
			const baseF = 760 + this.coinStreak * 62;
			this.tone(baseF, baseF * 1.32, 0.085, 0.13, 'triangle');
			if (this.coinStreak >= 4) this.vibrate(14);
		}
		if (ev.chestOpened) {
			this.tone(523, 1046, 0.28, 0.22, 'triangle');
			this.vibrate([25, 30, 40]);
		}
		if (ev.rollcageShattered) {
			this.tone(620, 140, 0.26, 0.22, 'sawtooth');
			this.vibrate([40, 25, 55]);
		}
		if (ev.fuelRefilled) {
			this.tone(360, 740, 0.22, 0.2, 'sine');
		}
		if (ev.powerupCollected) {
			if (ev.powerupCollected === 'turbo') this.tone(240, 920, 0.26, 0.22, 'sawtooth');
			else if (ev.powerupCollected === 'magnet') this.tone(420, 680, 0.2, 0.16, 'sine');
			else if (ev.powerupCollected === 'shield') this.tone(300, 560, 0.22, 0.2, 'triangle');
			else this.tone(480, 820, 0.22, 0.18, 'sine');
		}
		if (ev.shieldSaved) this.tone(880, 240, 0.28, 0.24, 'square');
		if (ev.milestone || ev.bestDistanceCrossed) this.tone(587, 988, 0.28, 0.18, 'triangle');
		if (ev.bottomOut) {
			this.play('suspension_bottom_out', 0.72);
			this.vibrate(18);
		}
		if (ev.scrape) this.play('chassis_scrape', 0.56);
		if (ev.bridgeCreak) this.play('bridge_creak', 0.64);
		if (ev.bridgeSnap) this.play('bridge_snap', 0.8);
		if (ev.seesawClank) this.play('seesaw_clank', 0.66);
		if (ev.crateSmash) this.play('crate_smash', 0.74);
		if (ev.barrelExplode) {
			this.play('barrel_explode', 0.85);
			this.vibrate([45, 30, 60]);
		}
		if (ev.boostPad) this.play('turbo_boost', 0.82);
		if (ev.checkpoint) this.play('checkpoint', 0.76);
		if (ev.flipComplete) this.play('flip_complete', 0.82);
		if (ev.airtimeWhoosh) this.play('airtime_whoosh', 0.52);
		if (ev.outOfFuel) {
			this.stopDriveLoops();
			this.stopBgm(0.25);
			this.tone(240, 68, 0.55, 0.2, 'sawtooth');
		}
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
