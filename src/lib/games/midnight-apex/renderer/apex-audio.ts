import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';
import type {
	DistrictLevelDef,
	EngineProfile,
	MidnightApexSim
} from '#lib/games/midnight-apex/game/types.js';

const PACK_ID = 'midnight-apex' as const;
type ApexCue = AudioCueKey<typeof PACK_ID>;

export class ApexAudio {
	private activeBgm: ApexCue | null = null;
	private activeProfile: EngineProfile | null = null;
	private loopsRunning = false;
	private destroyed = false;
	private lastScrapeMs = -1000;
	private lastWhooshMs = -1000;

	private play(cue: ApexCue, volume?: number, combo?: number): void {
		if (this.destroyed) return;
		platformAudio.play(PACK_ID, cue, { volume, combo });
	}

	private switchBgm(cue: ApexCue, fadeSec = 0.7): void {
		if (this.destroyed || platformAudio.muted) return;
		if (this.activeBgm === cue && platformAudio.isBgmActive()) return;
		this.activeBgm = cue;
		void platformAudio.playBgm(PACK_ID, cue, fadeSec);
	}

	public unlock(): void {
		if (!this.destroyed) platformAudio.unlock();
	}

	public playShowroomBgm(): void {
		this.stopDriveLoops();
		this.switchBgm('bgm_garage_showroom', 0.6);
	}

	public playDistrictBgm(district: DistrictLevelDef, highHeat: boolean): void {
		const target: ApexCue = highHeat ? 'bgm_police_pursuit_heat' : district.bgmCue;
		this.switchBgm(target, 0.85);
	}

	public stopBgm(fadeSec = 0.3): void {
		this.activeBgm = null;
		platformAudio.stopBgm(fadeSec);
	}

	public setPaused(paused: boolean): void {
		if (this.destroyed) return;
		if (paused) this.stopDriveLoops();
		platformAudio.setSlowMo(paused);
	}

	public playUiClick(): void {
		if (!this.destroyed) platformAudio.play('midnight-apex', 'ui_select', { volume: 0.45 });
	}

	public playUiUpgrade(): void {
		this.play('ui_upgrade_install', 0.72);
	}

	public playUiUnlock(): void {
		this.play('ui_car_unlock', 0.78);
	}

	public startDriveLoops(profile: EngineProfile, wetRoad: boolean): void {
		if (this.destroyed || platformAudio.muted) return;
		if (this.loopsRunning && this.activeProfile === profile) return;
		this.stopDriveLoops();
		this.loopsRunning = true;
		this.activeProfile = profile;

		if (profile === 'ev') {
			void platformAudio.playLoop(PACK_ID, 'engine_ev_whine_loop', { volume: 0.22, rate: 0.75 });
		} else {
			const idleCue: ApexCue = profile === 'v12' ? 'engine_v12_idle_loop' : 'engine_v6_idle_loop';
			const revCue: ApexCue = profile === 'v12' ? 'engine_v12_rev_loop' : 'engine_v6_rev_loop';
			void platformAudio.playLoop(PACK_ID, idleCue, { volume: 0.32, rate: 0.9 });
			void platformAudio.playLoop(PACK_ID, revCue, { volume: 0.05, rate: 0.8 });
		}
		void platformAudio.playLoop(PACK_ID, 'nitro_burn_loop', { volume: 0.0001 });
		void platformAudio.playLoop(PACK_ID, 'wind_rush_loop', { volume: 0.0001 });
		void platformAudio.playLoop(PACK_ID, 'tire_drift_loop', { volume: 0.0001 });
		void platformAudio.playLoop(PACK_ID, 'police_siren_loop', { volume: 0.0001 });
		void platformAudio.playLoop(PACK_ID, 'chopper_rotor_loop', { volume: 0.0001 });
		if (wetRoad) {
			void platformAudio.playLoop(PACK_ID, 'rain_ambient_loop', { volume: 0.24 });
		}
	}

	public stopDriveLoops(): void {
		if (!this.loopsRunning) return;
		this.loopsRunning = false;
		this.activeProfile = null;
		platformAudio.stopLoopsForPack(PACK_ID, 0.2);
	}

	public syncTelemetry(sim: MidnightApexSim, profile: EngineProfile): void {
		if (this.destroyed || platformAudio.muted || sim.screen !== 'racing') {
			this.stopDriveLoops();
			return;
		}
		const speedNorm = Math.min(1, sim.speedKmh / Math.max(200, sim.stats.boostSpeed));
		const gearMin = (sim.gear - 1) / sim.stats.maxGear;
		const gearMax = sim.gear / sim.stats.maxGear;
		const gearRpm = Math.max(
			0,
			Math.min(1, (speedNorm - gearMin * 0.72) / Math.max(0.15, gearMax - gearMin * 0.72))
		);
		const boostAdd = sim.nitroActive ? 0.16 : 0;
		const update = platformAudio.updateLoopParams?.bind(platformAudio);
		if (!update) return;

		if (profile === 'ev') {
			update(PACK_ID, 'engine_ev_whine_loop', {
				rate: 0.65 + speedNorm * 1.45 + boostAdd,
				volume: 0.18 + speedNorm * 0.3
			});
		} else {
			const idleCue: ApexCue = profile === 'v12' ? 'engine_v12_idle_loop' : 'engine_v6_idle_loop';
			const revCue: ApexCue = profile === 'v12' ? 'engine_v12_rev_loop' : 'engine_v6_rev_loop';
			update(PACK_ID, idleCue, {
				rate: 0.85 + gearRpm * 0.6 + boostAdd,
				volume: Math.max(0.04, 0.38 * (1 - gearRpm * 0.68))
			});
			update(PACK_ID, revCue, {
				rate: 0.72 + gearRpm * 0.92 + boostAdd,
				volume: 0.06 + gearRpm * 0.4
			});
		}

		update(PACK_ID, 'nitro_burn_loop', { volume: sim.nitroActive ? 0.42 : 0.0001 });
		update(PACK_ID, 'wind_rush_loop', {
			volume: sim.speedKmh > 260 ? Math.min(0.36, ((sim.speedKmh - 260) / 220) * 0.36) : 0.0001
		});
		const drifting = Math.abs(sim.vx) > 9.5 && sim.speedKmh > 180;
		update(PACK_ID, 'tire_drift_loop', { volume: drifting ? 0.24 : 0.0001 });

		let nearestCopDist = 999;
		for (let i = 0; i < sim.cops.length; i += 1) {
			const c = sim.cops[i];
			if (!c.active || c.wrecked) continue;
			const d = Math.hypot(c.roadX - sim.roadX, c.z);
			if (d < nearestCopDist) nearestCopDist = d;
		}
		update(PACK_ID, 'police_siren_loop', {
			volume: nearestCopDist < 36 ? Math.max(0.03, (1 - nearestCopDist / 36) * 0.34) : 0.0001
		});
		update(PACK_ID, 'chopper_rotor_loop', {
			volume: sim.chopper.active ? 0.26 : 0.0001
		});
	}

	public processFrameEvents(sim: MidnightApexSim, nowMs = performance.now()): void {
		if (this.destroyed) return;
		const ev = sim.events;
		if (ev.nearMissStep > 0) {
			const cue: ApexCue =
				ev.nearMissStep >= 5
					? 'nearmiss_05'
					: ev.nearMissStep === 4
						? 'nearmiss_04'
						: ev.nearMissStep === 3
							? 'nearmiss_03'
							: ev.nearMissStep === 2
								? 'nearmiss_02'
								: 'nearmiss_01';
			this.play(cue, 0.78);
		}
		if (ev.trafficWhoosh > 0 && nowMs - this.lastWhooshMs > 160) {
			this.lastWhooshMs = nowMs;
			this.play(ev.trafficWhoosh === 2 ? 'traffic_whoosh_02' : 'traffic_whoosh_01', 0.56);
		}
		if (ev.nitroIgnite) this.play('nitro_ignite', 0.74);
		if (ev.nitroEmpty) this.play('nitro_empty', 0.5);
		if (ev.gearShiftUp) this.play('gear_shift_upshift', 0.38);
		if (ev.gearShiftBackfire) this.play('gear_shift_backfire', 0.45);
		if (ev.scrape && nowMs - this.lastScrapeMs > 190) {
			this.lastScrapeMs = nowMs;
			this.play('collision_scrape', 0.52);
		}
		if (ev.heavyCrash) this.play('collision_heavy_crash', 0.8);
		if (ev.spikeHit) this.play('spike_strip_puncture', 0.78);
		if (ev.empBlast) this.play('emp_pulse_blast', 0.82);
		if (ev.phaseCloak) this.play('phase_cloak_activate', 0.68);
		if (ev.takedown) this.play('takedown_slam', 0.86);
		if (ev.heatUp) this.play('heat_level_up', 0.76);
		if (ev.bossWarning) this.play('boss_rival_warning', 0.84);
		if (ev.checkpoint) this.play('checkpoint_pass', 0.6);
		if (ev.turboPad) this.play('turbo_pad_boost', 0.76);
		if (ev.pickupCash) this.play('pickup_cash', 0.65);
		if (ev.pickupNitro) this.play('pickup_nitro_cell', 0.66);
		if (ev.pickupRepair) this.play('pickup_repair', 0.66);
		if (ev.pickupShield) this.play('pickup_shield', 0.7);
		if (ev.pickupFrenzy) this.play('pickup_frenzy_x2', 0.72);
		if (ev.stageCleared) {
			this.stopDriveLoops();
			this.stopBgm(0.25);
			this.play('bgm_stage_clear_stinger', 0.76);
		}
		if (ev.gameOver) {
			this.stopDriveLoops();
			this.stopBgm(0.15);
			this.play('bgm_busted_wrecked_stinger', 0.74);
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
