import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import {
	computeShooterEconomyModifiers,
	createZeroShooterUpgrades,
	type ShooterEconomyModifiers
} from '#lib/games/shooter/game/armory-catalog.js';
import {
	refillAmmoInPool,
	spawnPickupInPool,
	stepBarrelsInPool,
	stepPickupsInPool
} from '#lib/games/shooter/game/barrels.js';
import {
	applyDamageToEnemyAt,
	spawnProjectileInPool,
	stepEnemiesCombat,
	stepProjectilesCombat,
	type CombatCallbacks
} from '#lib/games/shooter/game/combat.js';
import { hasLineOfSight } from '#lib/games/shooter/game/collision.js';
import {
	createGrenadeState,
	resetGrenadeState,
	stepGrenade,
	tryThrowGrenade
} from '#lib/games/shooter/game/gadgets.js';
import { ArenaNavigationGrid } from '#lib/games/shooter/game/navigation.js';
import {
	findAutoFireTarget,
	stepPlayerFire,
	stepPlayerMovement,
	stepWeaponAndReload,
	type PlayerStepRuntime
} from '#lib/games/shooter/game/player-step.js';
import {
	clearEventsInPlace,
	createInitialPlayerSnapshot,
	createShooterPools,
	resetBarrelsInPool,
	resetPoolsForArena,
	type ShooterPools
} from '#lib/games/shooter/game/pools.js';
import {
	BOSS_MINIONS_PER_WAVE,
	computeComboMultiplier,
	computeWaveClearBonus,
	computeWaveRoster,
	remainingEnemies,
	createMulberry32,
	streakLabelForCount
} from '#lib/games/shooter/game/rules.js';
import type {
	EnemyKind,
	PlayerSnapshot,
	ShooterArenaDef,
	ShooterArenaId,
	ShooterFireMode,
	ShooterHudSummary,
	ShooterInputFrame,
	ShooterPhase,
	ShooterRunEconomyConfig,
	ShooterSnapshot,
	ShooterStepEvents,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import {
	countActiveEnemiesInPool,
	spawnBossMinionsInPool,
	spawnWaveEnemyInPool
} from '#lib/games/shooter/game/waves.js';
import {
	COMBO_WINDOW_SEC,
	ENEMY_SPECS,
	GRENADE_COOLDOWN_SEC,
	MAX_BEAMS,
	MAX_ENEMIES,
	MAX_EXPLOSIONS,
	PLAYER_MAX_HP,
	STARTER_WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';

export class ShooterSimulation {
	private arena: ShooterArenaDef;
	private startingWeaponId: WeaponId = 'pistol';
	private fireMode: ShooterFireMode = 'auto';
	private loadout: readonly WeaponId[] = STARTER_WEAPON_ORDER;
	private econMods: ShooterEconomyModifiers = computeShooterEconomyModifiers(
		createZeroShooterUpgrades()
	);
	private phase: ShooterPhase = 'menu';
	private readonly autoTargetScratch = { x: 0, y: 0 };
	private readonly effectiveInputScratch: ShooterInputFrame = {
		moveX: 0,
		moveY: 0,
		aimX: 0,
		aimY: 0,
		firing: false,
		firePressed: false,
		reloadPressed: false,
		dodgePressed: false,
		grenadePressed: false,
		switchWeapon: null,
		cycleWeaponDelta: 0
	};
	private rng: () => number = createMulberry32(0x51de9e57);
	private rngSeed = 0x51de9e57;
	private readonly player: PlayerSnapshot;
	private readonly pools: ShooterPools;
	private readonly grenade = createGrenadeState();
	private readonly nav = new ArenaNavigationGrid();
	private readonly playerRt: PlayerStepRuntime = {
		fireCooldown: 0,
		reloadTimer: 0,
		reloadTotal: 1,
		activeReloadAttempted: false,
		empoweredMag: false,
		rollTimer: 0,
		rollCooldown: 0,
		rollDirX: 1,
		rollDirY: 0,
		iframesTimer: 0,
		shotsFired: 0
	};

	private score = 0;
	private wave = 1;
	private wavesCleared = 0;
	private kills = 0;
	private critKills = 0;
	private barrelKills = 0;
	private shotsHit = 0;
	private lastCountedHitSeq = -1;
	private elapsedMs = 0;
	private comboCount = 0;
	private peakCombo = 0;
	private comboTimer = 0;
	private streakCount = 0;
	private streakTimer = 0;
	private streakLabel = '';
	private streakId = 0;
	private droneOrbitAngle = 0;
	private droneFireTimer = 0;

	private spawnIntervalTimer = 0;
	private spawnGateCursor = 0;
	private readonly waveRemaining = computeWaveRoster(1);

	private readonly combatCallbacks: CombatCallbacks;
	private readonly summary: ShooterHudSummary;
	private readonly snapshot: ShooterSnapshot & { arena: ShooterArenaDef };

	constructor(arenaId: ShooterArenaId = 'warehouse') {
		this.arena = getShooterArena(arenaId);
		this.player = createInitialPlayerSnapshot(this.arena);
		this.pools = createShooterPools();
		this.combatCallbacks = {
			onShotLanded: (shotSeq) => {
				if (shotSeq > 0 && shotSeq !== this.lastCountedHitSeq) {
					this.lastCountedHitSeq = shotSeq;
					this.shotsHit += 1;
				}
			},
			onEnemyKilled: (kind, x, y, isCrit, fromBarrel) =>
				this.handleEnemyKilled(kind, x, y, isCrit, fromBarrel),
			onPlayerHit: (amount) => this.damagePlayer(amount),
			onBossEnraged: () =>
				spawnBossMinionsInPool(
					this.pools,
					this.arena,
					this.wave,
					BOSS_MINIONS_PER_WAVE,
					this.player.x,
					this.player.y
				)
		};
		this.summary = this.createSummaryStruct();
		this.snapshot = {
			arena: this.arena,
			player: this.player,
			enemies: this.pools.enemies,
			projectiles: this.pools.projectiles,
			barrels: this.pools.barrels,
			pickups: this.pools.pickups,
			beams: this.pools.beams,
			explosions: this.pools.explosions,
			grenade: this.grenade,
			summary: this.summary
		};
		this.resetArenaState(true);
	}

	getArenaId(): ShooterArenaId {
		return this.arena.id;
	}

	getPhase(): ShooterPhase {
		return this.phase;
	}

	getFireMode(): ShooterFireMode {
		return this.fireMode;
	}

	setFireMode(mode: ShooterFireMode): void {
		this.fireMode = mode;
		this.syncSummary();
	}

	getSummary(): ShooterHudSummary {
		this.syncSummary();
		return this.summary;
	}

	getSnapshot(): ShooterSnapshot {
		this.syncSummary();
		return this.snapshot;
	}

	selectArena(arenaId: ShooterArenaId): void {
		this.arena = getShooterArena(arenaId);
		this.resetArenaState(true);
		this.syncSummary();
	}

	selectWeapon(weaponId: WeaponId): void {
		this.startingWeaponId = weaponId;
		this.player.activeWeapon = weaponId;
		this.syncSummary();
	}

	setPaused(paused: boolean): void {
		if (paused && (this.phase === 'playing' || this.phase === 'wave-clear')) {
			this.phase = 'paused';
		} else if (!paused && this.phase === 'paused') {
			this.phase = this.pools.perks.pending ? 'wave-clear' : 'playing';
		}
		this.syncSummary();
	}

	startRun(
		arenaId: ShooterArenaId = this.arena.id,
		seed: number = this.rngSeed,
		startingWeaponId: WeaponId = this.startingWeaponId,
		economyConfig?: ShooterRunEconomyConfig
	): void {
		this.arena = getShooterArena(arenaId);
		this.startingWeaponId = startingWeaponId;
		this.econMods = computeShooterEconomyModifiers(
			economyConfig?.upgrades ?? createZeroShooterUpgrades()
		);
		this.loadout =
			economyConfig?.loadout && economyConfig.loadout.length > 0
				? economyConfig.loadout
				: STARTER_WEAPON_ORDER;
		this.rngSeed = seed >>> 0 || 0x51de9e57;
		this.rng = createMulberry32(this.rngSeed);
		this.phase = 'playing';
		this.score = 0;
		this.wave = 1;
		this.wavesCleared = 0;
		this.kills = 0;
		this.critKills = 0;
		this.barrelKills = 0;
		this.shotsHit = 0;
		this.lastCountedHitSeq = -1;
		this.elapsedMs = 0;
		this.comboCount = 0;
		this.peakCombo = 0;
		this.comboTimer = 0;
		this.streakCount = 0;
		this.streakTimer = 0;
		this.streakLabel = '';
		this.streakId = 0;
		this.droneOrbitAngle = 0;
		this.droneFireTimer = 0;

		this.spawnGateCursor = 0;
		this.resetArenaState(false);
		this.beginWave(1);
		this.syncSummary();
	}

	choosePerk(slot: number): boolean {
		if (this.phase !== 'wave-clear' || !this.pools.perks.choose(slot, this.player)) return false;
		this.phase = 'playing';
		if (this.wave % 2 === 1) resetBarrelsInPool(this.pools.barrels, this.arena);
		this.beginWave(this.wave + 1);
		this.syncSummary();
		return true;
	}

	stepFixed(dt: number, input: ShooterInputFrame): ShooterStepEvents {
		clearEventsInPlace(this.pools.events);
		if (this.phase !== 'playing') return this.pools.events;

		this.elapsedMs += Math.round(dt * 1000);
		this.decayTimers(dt);
		const stepInput = this.resolveStepInput(input);
		stepWeaponAndReload(
			dt,
			stepInput,
			this.player,
			this.pools,
			this.playerRt,
			this.loadout,
			this.econMods.reloadScale
		);
		stepPlayerMovement(
			dt,
			stepInput,
			this.player,
			this.arena,
			this.pools,
			this.playerRt,
			this.econMods.speedMult,
			this.econMods.dashCooldownScale
		);
		stepPlayerFire(
			stepInput,
			this.player,
			this.arena,
			this.pools,
			this.playerRt,
			this.rng,
			this.combatCallbacks,
			this.econMods.damageMult,
			this.econMods.reloadScale
		);
		if (stepInput.grenadePressed) {
			tryThrowGrenade(
				this.grenade,
				this.player.x,
				this.player.y,
				this.player.aimX,
				this.player.aimY,
				this.pools,
				this.econMods.grenadeCooldownScale
			);
		}
		stepGrenade(
			this.grenade,
			this.arena,
			this.pools,
			dt,
			(idx, dmg, dx, dy, kb, crit, barrel) => {
				applyDamageToEnemyAt(this.pools, idx, dmg, dx, dy, kb, crit, barrel, this.combatCallbacks);
			},
			this.econMods.grenadeDamageMult
		);
		this.player.grenadeCooldownRatio = Math.max(
			0,
			1 - this.grenade.cooldownTimer / (GRENADE_COOLDOWN_SEC * this.econMods.grenadeCooldownScale)
		);
		stepBarrelsInPool(this.pools, dt, (idx, dmg, dx, dy, kb, crit, barrel) => {
			applyDamageToEnemyAt(this.pools, idx, dmg, dx, dy, kb, crit, barrel, this.combatCallbacks);
		});
		stepProjectilesCombat(this.pools, this.arena, this.player, dt, this.combatCallbacks);
		stepEnemiesCombat(this.pools, this.arena, this.player, dt, this.combatCallbacks, this.nav);
		this.stepTacticalDrone(dt);
		stepPickupsInPool(this.pools, this.player, dt, this.econMods.pickupRadiusMult);
		this.updateWaveProgression(dt);
		this.syncSummary();
		return this.pools.events;
	}

	private resolveStepInput(input: ShooterInputFrame): ShooterInputFrame {
		if (this.fireMode !== 'auto' || input.firing || input.firePressed) return input;
		const dst = this.effectiveInputScratch;
		dst.moveX = input.moveX;
		dst.moveY = input.moveY;
		dst.reloadPressed = input.reloadPressed;
		dst.dodgePressed = input.dodgePressed;
		dst.grenadePressed = input.grenadePressed;
		dst.switchWeapon = input.switchWeapon;
		dst.cycleWeaponDelta = input.cycleWeaponDelta;
		dst.firePressed = false;
		if (findAutoFireTarget(this.player, this.arena, this.pools, this.autoTargetScratch)) {
			dst.aimX = this.autoTargetScratch.x;
			dst.aimY = this.autoTargetScratch.y;
			dst.firing = true;
		} else {
			if (input.moveX * input.moveX + input.moveY * input.moveY > 0.04) {
				dst.aimX = this.player.x + input.moveX * 140;
				dst.aimY = this.player.y + input.moveY * 140;
			} else {
				dst.aimX = this.player.aimX;
				dst.aimY = this.player.aimY;
			}
			dst.firing = false;
		}
		return dst;
	}

	private createSummaryStruct(): ShooterHudSummary {
		return {
			phase: 'menu',
			fireMode: this.fireMode,
			arenaId: this.arena.id,
			score: 0,
			wave: 1,
			wavesCleared: 0,
			remainingEnemies: 0,
			kills: 0,
			critKills: 0,
			barrelKills: 0,
			shotsFired: 0,
			shotsHit: 0,
			elapsedMs: 0,
			hp: PLAYER_MAX_HP,
			maxHp: PLAYER_MAX_HP,
			activeWeapon: 'pistol',
			mag: WEAPON_SPECS.pistol.magSize,
			magSize: WEAPON_SPECS.pistol.magSize,
			reserve: 0,
			infiniteReserve: true,
			reloading: false,
			reloadProgress: 0,
			activeReloadLocked: false,
			empoweredMag: false,
			cooldown: 0,
			rollReadyRatio: 1,
			grenadeReadyRatio: 1,
			perks: this.pools.perks,
			comboCount: 0,
			peakCombo: 0,
			streakLabel: '',
			streakId: 0,
			bossActive: false,
			bossHpRatio: 0,
			bossEnraged: false,
			loadout: this.loadout,
			weaponMags: this.pools.weaponMags
		};
	}

	private resetArenaState(previewOnly: boolean): void {
		this.snapshot.arena = this.arena;
		const initial = createInitialPlayerSnapshot(this.arena);
		Object.assign(this.player, initial);
		const boostedMaxHp = PLAYER_MAX_HP + (previewOnly ? 0 : this.econMods.maxHpBonus);
		this.player.maxHp = boostedMaxHp;
		this.player.hp = boostedMaxHp;
		this.player.activeWeapon = this.startingWeaponId;
		this.playerRt.fireCooldown = 0;
		this.playerRt.reloadTimer = 0;
		this.playerRt.reloadTotal = 1;
		this.playerRt.activeReloadAttempted = false;
		this.playerRt.empoweredMag = false;
		this.playerRt.rollTimer = 0;
		this.playerRt.rollCooldown = 0;
		this.playerRt.iframesTimer = 0;
		this.playerRt.shotsFired = 0;
		resetPoolsForArena(this.pools, this.arena);
		resetGrenadeState(this.grenade);
		this.nav.configure(this.arena);
		this.nav.updateTarget(this.player.x, this.player.y, true);
		if (previewOnly) this.phase = 'menu';
	}

	private beginWave(wave: number): void {
		this.wave = wave;
		const roster = computeWaveRoster(wave, this.waveRemaining);
		this.spawnIntervalTimer = 0.05;
		const initialBurst = Math.min(4, remainingEnemies(roster));
		for (let i = 0; i < initialBurst; i++) this.spawnNextEnemy();
	}

	private spawnNextEnemy(): void {
		if (
			spawnWaveEnemyInPool(
				this.pools,
				this.arena,
				this.wave,
				this.spawnGateCursor,
				this.waveRemaining,
				this.rng
			)
		) {
			this.spawnGateCursor += 1;
		}
	}

	private decayTimers(dt: number): void {
		if (this.playerRt.fireCooldown > 0) {
			this.playerRt.fireCooldown = Math.max(0, this.playerRt.fireCooldown - dt);
		}
		if (this.playerRt.rollCooldown > 0) {
			this.playerRt.rollCooldown = Math.max(0, this.playerRt.rollCooldown - dt);
		}
		if (this.playerRt.iframesTimer > 0) {
			this.playerRt.iframesTimer = Math.max(0, this.playerRt.iframesTimer - dt);
		}
		if (this.player.hurtFlash > 0)
			this.player.hurtFlash = Math.max(0, this.player.hurtFlash - dt * 4.5);
		if (this.comboTimer > 0) {
			this.comboTimer = Math.max(0, this.comboTimer - dt);
			if (this.comboTimer === 0) this.comboCount = 0;
		}
		if (this.streakTimer > 0) {
			this.streakTimer = Math.max(0, this.streakTimer - dt);
			if (this.streakTimer === 0) {
				this.streakCount = 0;
				this.streakLabel = '';
			}
		}
		for (let i = 0; i < MAX_BEAMS; i++) {
			const beam = this.pools.beams[i];
			if (!beam.active) continue;
			beam.ttl -= dt;
			beam.lifeRatio = Math.max(0, beam.ttl / beam.maxTtl);
			if (beam.ttl <= 0) beam.active = false;
		}
		for (let i = 0; i < MAX_EXPLOSIONS; i++) {
			const exp = this.pools.explosions[i];
			if (!exp.active) continue;
			exp.ttl -= dt;
			exp.lifeRatio = Math.max(0, exp.ttl / exp.maxTtl);
			if (exp.ttl <= 0) exp.active = false;
		}
	}

	private handleEnemyKilled(
		kind: EnemyKind,
		x: number,
		y: number,
		isCrit: boolean,
		fromBarrel: boolean
	): void {
		this.kills += 1;
		if (isCrit) this.critKills += 1;
		if (fromBarrel) this.barrelKills += 1;
		const vampHeal = this.pools.perks.vampiricHealAmount;
		if (vampHeal > 0 && this.kills % 6 === 0) {
			this.player.hp = Math.min(this.player.maxHp, this.player.hp + vampHeal);
		}
		this.comboCount = Math.min(20, this.comboCount + 1);
		if (this.comboCount > this.peakCombo) this.peakCombo = this.comboCount;
		this.comboTimer = COMBO_WINDOW_SEC;
		this.streakCount += 1;
		this.streakTimer = 2.6;
		const nextStreak = streakLabelForCount(this.streakCount);
		if (nextStreak) {
			this.streakLabel = nextStreak;
			this.streakId += 1;
		}
		const bonus = (isCrit ? 90 : 0) + (fromBarrel ? 110 : 0);
		this.score +=
			Math.round(ENEMY_SPECS[kind].scoreValue * computeComboMultiplier(this.comboCount)) + bonus;
		if (kind === 'bruiser' || this.rng() < 0.24) {
			spawnPickupInPool(
				this.pools,
				x,
				y,
				this.player.hp < 55 && this.rng() < 0.45 ? 'medkit' : 'ammo'
			);
		}
	}

	private stepTacticalDrone(dt: number): void {
		const cd = this.pools.perks.droneCooldownSec;
		this.player.droneActive = cd > 0;
		if (cd <= 0) return;

		this.droneOrbitAngle += dt * 2.2;
		const dx = this.player.x + Math.cos(this.droneOrbitAngle) * 38;
		const dy = this.player.y + Math.sin(this.droneOrbitAngle) * 38;
		this.player.droneX = dx;
		this.player.droneY = dy;
		this.droneFireTimer = Math.max(0, this.droneFireTimer - dt);

		let bestIdx = -1;
		let bestDistSq = 460 * 460;
		for (let i = 0; i < MAX_ENEMIES; i++) {
			const e = this.pools.enemies[i];
			if (!e.active || e.spawnTimer > 0) continue;
			const distSq = (e.x - dx) ** 2 + (e.y - dy) ** 2;
			if (distSq >= bestDistSq) continue;
			if (!hasLineOfSight(dx, dy, e.x, e.y, this.arena)) continue;
			bestDistSq = distSq;
			bestIdx = i;
		}
		if (bestIdx < 0) {
			this.player.droneAngle = this.droneOrbitAngle + Math.PI * 0.5;
			return;
		}
		const target = this.pools.enemies[bestIdx];
		const angle = Math.atan2(target.y - dy, target.x - dx);
		this.player.droneAngle = angle;
		if (this.droneFireTimer > 0) return;
		this.droneFireTimer = cd;
		spawnProjectileInPool(
			this.pools,
			true,
			dx + Math.cos(angle) * 10,
			dy + Math.sin(angle) * 10,
			Math.cos(angle) * 860,
			Math.sin(angle) * 860,
			3.2,
			0x94adc2,
			16 + (this.pools.perks.levels.drone - 1) * 5,
			1.25,
			35,
			520,
			0
		);
	}

	private damagePlayer(amount: number): void {
		if (this.player.invulnerable || this.phase === 'gameover') return;
		this.player.hp = Math.max(0, this.player.hp - amount);
		this.player.hurtFlash = 1;
		this.playerRt.iframesTimer = 0.42;
		this.pools.events.playerHurt = true;
		if (this.player.hp <= 0) {
			this.phase = 'gameover';
			this.pools.events.gameOver = true;
		}
	}

	private updateWaveProgression(dt: number): void {
		if (this.phase === 'gameover') return;
		const queued = remainingEnemies(this.waveRemaining);
		if (queued > 0) {
			this.spawnIntervalTimer -= dt;
			if (this.spawnIntervalTimer <= 0) {
				this.spawnIntervalTimer = Math.max(0.45, 1.15 - this.wave * 0.06);
				this.spawnNextEnemy();
			}
			return;
		}

		if (countActiveEnemiesInPool(this.pools) === 0) {
			this.wavesCleared += 1;
			this.score += computeWaveClearBonus(this.wave);
			refillAmmoInPool(this.pools, 0.35);
			this.pools.events.waveCleared = true;
			this.pools.perks.offer(this.rng);
			for (const bolt of this.pools.projectiles) bolt.active = false;
			this.phase = 'wave-clear';
		}
	}

	private syncSummary(): void {
		const weaponId = this.player.activeWeapon;
		const spec = WEAPON_SPECS[weaponId];
		const state = this.pools.weaponMags[weaponId];
		const queued = remainingEnemies(this.waveRemaining);

		this.summary.phase = this.phase;
		this.summary.fireMode = this.fireMode;
		this.summary.arenaId = this.arena.id;
		this.summary.score = this.score;
		this.summary.wave = this.wave;
		this.summary.wavesCleared = this.wavesCleared;
		this.summary.remainingEnemies = countActiveEnemiesInPool(this.pools) + queued;
		this.summary.kills = this.kills;
		this.summary.critKills = this.critKills;
		this.summary.barrelKills = this.barrelKills;
		this.summary.shotsFired = this.playerRt.shotsFired;
		this.summary.shotsHit = this.shotsHit;
		this.summary.elapsedMs = this.elapsedMs;
		this.summary.hp = this.player.hp;
		this.summary.maxHp = this.player.maxHp;
		this.summary.activeWeapon = weaponId;
		this.summary.mag = state.mag;
		this.summary.magSize = this.pools.perks.capacity(spec.magSize);
		this.summary.reserve = state.reserve;
		this.summary.infiniteReserve = spec.infiniteReserve;
		this.summary.reloading = this.player.reloading;
		this.summary.reloadProgress = this.player.reloadProgress;
		this.summary.activeReloadLocked = this.player.activeReloadLocked;
		this.summary.empoweredMag = this.player.empoweredMag;
		this.summary.cooldown = this.playerRt.fireCooldown;
		this.summary.rollReadyRatio = this.player.rollCooldownRatio;
		this.summary.grenadeReadyRatio = this.player.grenadeCooldownRatio;

		this.summary.comboCount = this.comboCount;
		this.summary.peakCombo = this.peakCombo;
		this.summary.streakLabel = this.streakLabel;
		this.summary.streakId = this.streakId;
		let bossActive = false;
		let bossHpRatio = 0;
		let bossEnraged = false;
		for (let i = 0; i < MAX_ENEMIES; i++) {
			const e = this.pools.enemies[i];
			if (!e.active || e.kind !== 'juggernaut') continue;
			bossActive = true;
			bossHpRatio = e.hpRatio;
			bossEnraged = e.bossPhase === 2;
			break;
		}
		this.summary.bossActive = bossActive;
		this.summary.bossHpRatio = bossHpRatio;
		this.summary.bossEnraged = bossEnraged;
		this.summary.loadout = this.loadout;
	}
}
