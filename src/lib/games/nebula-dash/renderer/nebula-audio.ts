import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPhase } from '#lib/games/nebula-dash/game/types.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';

type NebulaCue = AudioCueKey<'nebula-dash'>;

export class NebulaAudioDirector {
	private currentBgm: NebulaCue | null = null;
	private thrusterOn = false;
	private bossRumbleOn = false;
	private humOn = false;
	private chronoActive = false;
	private pickupStreak = 0;
	private lastPickupMs = 0;
	private milestoneStreak = 0;
	private lastMilestoneMs = 0;

	private pickBgm(sim: NebulaSimulation): NebulaCue {
		const phase: NebulaPhase = sim.phase;
		if (phase === 'menu' || phase === 'hangar') return 'menu_hangar_loop';
		if (sim.bossSlot && sim.bossSlot.active && !sim.bossSlot.pendingKill) {
			return sim.bossSlot.bossId === 'omega' ? 'final_boss_omega_loop' : 'boss_dreadnought_loop';
		}
		if (sim.sectorIndex >= 3 || sim.endlessMode) return 'combat_intense_loop';
		return 'combat_sector_loop';
	}

	syncMusicAndAmbience(sim: NebulaSimulation, muted: boolean): void {
		if (muted || platformAudio.muted) {
			this.stopAllLoops();
			return;
		}
		const targetBgm = this.pickBgm(sim);
		if (targetBgm !== this.currentBgm) {
			this.currentBgm = targetBgm;
			void platformAudio.playBgm('nebula-dash', targetBgm, 0.5);
		}
		if (!this.humOn) {
			this.humOn = true;
			void platformAudio.playLoop('nebula-dash', 'deep_space_hum_loop');
		}
		const wantThruster = sim.phase === 'playing' || sim.phase === 'warping';
		if (wantThruster !== this.thrusterOn) {
			this.thrusterOn = wantThruster;
			if (wantThruster) void platformAudio.playLoop('nebula-dash', 'thruster_engine_loop');
			else platformAudio.stopLoop('nebula-dash', 'thruster_engine_loop', 0.25);
		}
		const wantBossRumble =
			(sim.phase === 'playing' || sim.phase === 'warping') &&
			Boolean(sim.bossSlot && sim.bossSlot.active && !sim.bossSlot.pendingKill);
		if (wantBossRumble !== this.bossRumbleOn) {
			this.bossRumbleOn = wantBossRumble;
			if (wantBossRumble) void platformAudio.playLoop('nebula-dash', 'boss_arena_rumble_loop');
			else platformAudio.stopLoop('nebula-dash', 'boss_arena_rumble_loop', 0.3);
		}
		const wantChrono = sim.player.powerups.chrono > 0;
		if (wantChrono !== this.chronoActive) {
			this.chronoActive = wantChrono;
			platformAudio.setSlowMo(wantChrono);
			if (wantChrono) platformAudio.play('nebula-dash', 'powerup_chrono_start');
			else platformAudio.play('nebula-dash', 'powerup_chrono_end');
		}
	}

	dispatchFrameEvents(ev: NebulaFrameEvents, muted: boolean): void {
		if (muted || platformAudio.muted) return;
		const play = (cue: NebulaCue, velocity = 1): void => {
			platformAudio.play('nebula-dash', cue, { velocity });
		};

		if (ev.shotHyper) play('shoot_spread_hyper', 0.65);
		else if (ev.shotShip === 'valkyrie') play('shoot_valkyrie_twin', 0.45);
		else if (ev.shotShip === 'titan') play('shoot_titan_plasma', 0.55);
		else if (ev.shotShip === 'spectre') play('shoot_spectre_rail', 0.6);

		if (ev.shotWingman) play('shoot_wingman_laser', 0.35);
		if (ev.missileLaunched) play('shoot_missile_launch', 0.55);
		if (ev.missileImpact) play('missile_impact_explosion', 0.6);
		if (ev.arcLightning) play('shoot_arc_lightning', 0.5);
		if (ev.cryoShot) play('shoot_cryo_round', 0.45);
		if (ev.shipSwapped) play('ship_switch', 0.75);
		if (ev.overdriveActivated) play('overdrive_activate', 0.85);
		if (ev.phaseDash) play('phase_dash', 0.8);
		if (ev.phaseShockwave) play('phase_shockwave', 0.7);
		if (ev.empNova) play('emp_nova', 0.95);
		if (ev.empReady) play('emp_ready_chime', 0.75);
		if (ev.shieldRechargeStart) play('shield_recharge_start', 0.55);
		if (ev.shieldFull) play('shield_full_ready', 0.65);
		if (ev.powerupPicked === 'shield') play('powerup_aegis_surge', 0.8);
		else if (ev.powerupPicked === 'repair') play('powerup_nanite_heal', 0.8);
		else if (ev.powerupPicked === 'wingmen') play('powerup_wingman_callin', 0.8);
		else if (ev.powerupPicked) play('powerup_pickup_generic', 0.8);

		if (ev.hitCrit) play('hit_crit_weakpoint', 0.6);
		else if (ev.hitShield) play('hit_enemy_shield', 0.4);
		else if (ev.hitArmor) play('hit_enemy_armor', 0.35);

		if (ev.enemySpreadShot) play('enemy_spread_shot', 0.42);
		else if (ev.enemyShot) play('enemy_plasma_shot', 0.32);
		if (ev.sniperLock) play('enemy_sniper_lock', 0.6);
		if (ev.sniperFire) play('enemy_sniper_fire', 0.7);
		if (ev.mineDeploy) play('enemy_mine_deploy', 0.5);
		if (ev.mineDetonate) play('enemy_mine_detonate', 0.75);
		if (ev.explosionElite) play('explosion_elite', 0.85);
		else if (ev.explosionMedium) play('explosion_medium', 0.65);
		else if (ev.explosionSmall) play('explosion_small', 0.45);

		if (ev.playerHullHit) play('player_hull_hit', 0.85);
		else if (ev.shieldBreak) play('player_shield_hit', 0.98);
		else if (ev.playerShieldHit) play('player_shield_hit', 0.65);
		if (ev.lowHullAlarm) play('player_low_hull_alarm', 0.7);
		if (ev.bossWarning) play('boss_warning_siren', 0.9);
		if (ev.bossSpawn) play('boss_spawn_roar', 0.9);
		if (ev.bossPhaseShift) play('boss_phase_shift', 0.85);
		if (ev.bossTurretDestroy) play('boss_turret_destroy', 0.9);
		if (ev.bossLaserCharge) play('boss_laser_charge', 0.8);
		if (ev.bossLaserBeam) play('boss_laser_beam', 0.85);
		if (ev.bossDefeat) play('boss_defeat_massive', 0.95);
		if (ev.scrapPickup) {
			const now = performance.now();
			this.pickupStreak = now - this.lastPickupMs <= 1600 ? Math.min(12, this.pickupStreak + 1) : 0;
			this.lastPickupMs = now;
			platformAudio.play('nebula-dash', 'scrap_pickup', {
				velocity: 0.4,
				combo: this.pickupStreak
			});
		}
		if (ev.comboMilestone) {
			const now = performance.now();
			this.milestoneStreak =
				now - this.lastMilestoneMs <= 8000 ? Math.min(8, this.milestoneStreak + 1) : 0;
			this.lastMilestoneMs = now;
			platformAudio.play('nebula-dash', 'combo_milestone', {
				velocity: 0.75,
				combo: this.milestoneStreak * 2
			});
		}
		if (ev.sectorClear) play('sector_clear_fanfare', 0.85);
		if (ev.warpJump) play('warp_sector_jump', 0.85);
		if (ev.victory) play('victory_campaign', 0.95);
		if (ev.gameOver) play('game_over', 0.9);
	}

	playUi(cue: NebulaCue, muted: boolean): void {
		if (!muted && !platformAudio.muted) platformAudio.play('nebula-dash', cue, { velocity: 0.7 });
	}

	stopAllLoops(): void {
		this.currentBgm = null;
		this.thrusterOn = false;
		this.bossRumbleOn = false;
		this.humOn = false;
		this.chronoActive = false;
		this.pickupStreak = 0;
		this.milestoneStreak = 0;
		platformAudio.stopBgm(0.2);
		platformAudio.stopLoopsForPack('nebula-dash', 0.2);
		platformAudio.setSlowMo(false);
	}

	destroy(): void {
		this.stopAllLoops();
		platformAudio.releasePack('nebula-dash');
	}
}
