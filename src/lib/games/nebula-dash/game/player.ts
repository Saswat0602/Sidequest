import { SHIP_CLASSES, SHIP_ORDER } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import {
	spawnBurst,
	spawnFloatingText,
	spawnShockwave
} from '#lib/games/nebula-dash/game/abilities.js';
import { createZeroModules, createZeroShopLevels } from '#lib/games/nebula-dash/game/hangar.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_PLAYER_MAX_X,
	NEBULA_PLAYER_MAX_Y,
	NEBULA_PLAYER_MIN_X,
	NEBULA_PLAYER_MIN_Y,
	NEBULA_WORLD_H,
	NEBULA_WORLD_W,
	type ComputedPlayerStats,
	type DifficultySpec,
	type NebulaInputFrame,
	type PlayerState,
	type ShipClassId
} from '#lib/games/nebula-dash/game/types.js';

const MAX_POINTER_PURSUIT_SPEED = 2100;
const DASH_SPEED = 1120;

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

function expLerp(current: number, target: number, rate: number, dt: number): number {
	return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function createFreshPlayer(shipId: ShipClassId): PlayerState {
	const spec = SHIP_CLASSES[shipId];
	const x = NEBULA_WORLD_W * 0.5;
	const y = NEBULA_WORLD_H * 0.82;
	return {
		shipId,
		x,
		y,
		prevX: x,
		prevY: y,
		vx: 0,
		vy: 0,
		tilt: 0,
		prevTilt: 0,
		radius: 15,
		hull: spec.hullBase,
		maxHull: spec.hullBase,
		shield: spec.shieldBase,
		maxShield: spec.shieldBase,
		shieldRegenDelay: 0,
		shieldWasFull: true,
		shieldRecharging: false,
		fireCooldown: 0,
		missileCooldown: 1.0,
		droneAngle: 0,
		prevDroneAngle: 0,
		droneFireCooldown: 0.4,
		wingmanFireCooldown: 0.22,
		dashCooldown: 0,
		dashActiveTimer: 0,
		dashDirX: 0,
		dashDirY: -1,
		invulnTimer: 0,
		swapCooldown: 0,
		empCharge: 100,
		empWasReady: true,
		lowHullAlarmTimer: 0,
		scrapHealCounter: 0,
		grazeFlashTimer: 0,
		modules: createZeroModules(),
		shopLevels: createZeroShopLevels(),
		powerups: { overdrive: 0, beam: 0, shield: 0, wingmen: 0, chrono: 0 }
	};
}

export function createStatsScratch(): ComputedPlayerStats {
	return {
		damage: 14,
		fireInterval: 0.16,
		bulletSpeed: 760,
		pierce: 0,
		moveSpeed: 470,
		dashCooldownMax: 2.4,
		magnetRadius: 125,
		scrapMultiplier: 1,
		shieldRegenRate: 12,
		empChargeMultiplier: 1
	};
}

export function computePlayerStats(
	player: PlayerState,
	difficulty: DifficultySpec,
	out: ComputedPlayerStats
): void {
	const spec = SHIP_CLASSES[player.shipId];
	const dmgLvl = player.shopLevels.damage;
	const rateLvl = player.shopLevels.firerate;
	const spdLvl = player.shopLevels.speed;
	const magLvl = player.shopLevels.magnet;
	const shdLvl = player.shopLevels.shield;
	const modMag = player.modules.magnet;
	const modPierce = player.modules.pierce + spec.innatePierce;
	const modOverclock = player.modules.overclock;
	const overdriveActive = player.powerups.overdrive > 0;
	const overdriveBoost = overdriveActive ? 1.62 : 1.0;

	out.damage = 14 * spec.damageMult * (1 + dmgLvl * 0.18) * (overdriveActive ? 1.18 : 1.0);
	out.fireInterval = Math.max(
		0.048,
		0.165 / (spec.fireRateMult * (1 + rateLvl * 0.14)) / overdriveBoost
	);
	out.bulletSpeed = 760 * (1 + modPierce * 0.16);
	out.pierce = modPierce;
	out.moveSpeed = 470 * spec.speedMult * (1 + spdLvl * 0.1);
	out.dashCooldownMax = Math.max(1.0, 2.4 * spec.dashMult * Math.pow(0.92, spdLvl));
	out.magnetRadius = 125 * (1 + magLvl * 0.35 + modMag * 0.45);
	out.scrapMultiplier = (1 + modMag * 0.22) * difficulty.rewardMult;
	out.shieldRegenRate = 12 * (1 + shdLvl * 0.25);
	out.empChargeMultiplier = (1 + modOverclock * 0.35) * spec.innateEmpMult;
}

export function swapPlayerFighter(
	player: PlayerState,
	nextShipId: ShipClassId,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): boolean {
	if (player.shipId === nextShipId || player.swapCooldown > 0) return false;
	const nextSpec = SHIP_CLASSES[nextShipId];
	const hullRatio = player.hull / Math.max(1, player.maxHull);
	const shieldRatio = player.shield / Math.max(1, player.maxShield);
	const bonusHull = player.shopLevels.maxhull * 35;
	const bonusShield = player.shopLevels.shield * 25;

	player.shipId = nextShipId;
	player.maxHull = nextSpec.hullBase + bonusHull;
	player.maxShield = nextSpec.shieldBase + bonusShield;
	player.hull = Math.max(1, Math.round(player.maxHull * hullRatio));
	player.shield = Math.round(player.maxShield * shieldRatio);
	player.swapCooldown = 3.5;
	player.invulnTimer = Math.max(player.invulnTimer, 0.35);

	ev.shipSwapped = true;
	spawnShockwave(pools, player.x, player.y, 70, nextSpec.accent, 0.3, 3.5);
	spawnBurst(pools, rng, player.x, player.y, nextSpec.accent, 14, 170);
	spawnFloatingText(pools, player.x, player.y - 28, nextSpec.name.toUpperCase(), nextSpec.accent);
	return true;
}

export function resolveCycleShip(current: ShipClassId, delta: number): ShipClassId {
	const idx = SHIP_ORDER.indexOf(current);
	const step = delta >= 0 ? 1 : -1;
	return SHIP_ORDER[(idx + step + SHIP_ORDER.length) % SHIP_ORDER.length];
}

export function stepPlayerKinematics(
	player: PlayerState,
	input: NebulaInputFrame,
	stats: ComputedPlayerStats,
	dt: number,
	rng: () => number,
	pools: NebulaPools,
	ev: NebulaFrameEvents
): void {
	player.prevX = player.x;
	player.prevY = player.y;
	player.prevTilt = player.tilt;
	player.prevDroneAngle = player.droneAngle;

	if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
	if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
	if (player.swapCooldown > 0) player.swapCooldown = Math.max(0, player.swapCooldown - dt);
	if (player.grazeFlashTimer > 0) player.grazeFlashTimer = Math.max(0, player.grazeFlashTimer - dt);
	if (player.lowHullAlarmTimer > 0) {
		player.lowHullAlarmTimer = Math.max(0, player.lowHullAlarmTimer - dt);
	}

	if (player.powerups.overdrive > 0)
		player.powerups.overdrive = Math.max(0, player.powerups.overdrive - dt);
	if (player.powerups.beam > 0) player.powerups.beam = Math.max(0, player.powerups.beam - dt);
	if (player.powerups.shield > 0) player.powerups.shield = Math.max(0, player.powerups.shield - dt);
	if (player.powerups.wingmen > 0)
		player.powerups.wingmen = Math.max(0, player.powerups.wingmen - dt);
	if (player.powerups.chrono > 0) player.powerups.chrono = Math.max(0, player.powerups.chrono - dt);

	stepShieldAndAlarms(player, stats, dt, ev);

	if (player.dashActiveTimer > 0) {
		player.dashActiveTimer = Math.max(0, player.dashActiveTimer - dt);
		player.x = clamp(
			player.x + player.dashDirX * DASH_SPEED * dt,
			NEBULA_PLAYER_MIN_X,
			NEBULA_PLAYER_MAX_X
		);
		player.y = clamp(
			player.y + player.dashDirY * DASH_SPEED * dt,
			NEBULA_PLAYER_MIN_Y,
			NEBULA_PLAYER_MAX_Y
		);
		const ghost = pools.acquire(pools.afterimages);
		if (ghost) {
			ghost.x = player.x;
			ghost.y = player.y;
			ghost.sprite = SHIP_CLASSES[player.shipId].sprite;
			ghost.alpha = 0.65;
			ghost.tilt = player.tilt;
		}
	} else if (input.pointerActive) {
		const targetX = clamp(input.pointerTargetX, NEBULA_PLAYER_MIN_X, NEBULA_PLAYER_MAX_X);
		const targetY = clamp(input.pointerTargetY, NEBULA_PLAYER_MIN_Y, NEBULA_PLAYER_MAX_Y);
		const dx = targetX - player.x;
		const dy = targetY - player.y;
		const dist = Math.hypot(dx, dy);
		const maxStep = MAX_POINTER_PURSUIT_SPEED * dt;
		const moveScale = dist > maxStep && dist > 0 ? maxStep / dist : 1;
		const stepX = dx * moveScale;
		const stepY = dy * moveScale;
		player.x = clamp(player.x + stepX, NEBULA_PLAYER_MIN_X, NEBULA_PLAYER_MAX_X);
		player.y = clamp(player.y + stepY, NEBULA_PLAYER_MIN_Y, NEBULA_PLAYER_MAX_Y);
		player.vx = dt > 0 ? stepX / dt : 0;
		player.vy = dt > 0 ? stepY / dt : 0;
		player.tilt = expLerp(player.tilt, clamp(player.vx / 460, -1, 1) * 0.24, 20, dt);
	} else {
		let ix = input.moveX;
		let iy = input.moveY;
		if (ix !== 0 || iy !== 0) {
			const len = Math.hypot(ix, iy);
			ix /= len;
			iy /= len;
		}
		const accelRate = ix !== 0 || iy !== 0 ? 34 : 40;
		player.vx = expLerp(player.vx, ix * stats.moveSpeed, accelRate, dt);
		player.vy = expLerp(player.vy, iy * stats.moveSpeed, accelRate, dt);
		player.tilt = expLerp(player.tilt, clamp(player.vx / 420, -1, 1) * 0.24, 18, dt);
		player.x = clamp(player.x + player.vx * dt, NEBULA_PLAYER_MIN_X, NEBULA_PLAYER_MAX_X);
		player.y = clamp(player.y + player.vy * dt, NEBULA_PLAYER_MIN_Y, NEBULA_PLAYER_MAX_Y);
	}

	if (rng() < 0.85) {
		const plume = pools.acquire(pools.particles);
		if (plume) {
			plume.x = player.x + (rng() * 10 - 5);
			plume.y = player.y + 24;
			plume.prevX = plume.x;
			plume.prevY = plume.y;
			plume.vx = rng() * 36 - 18;
			plume.vy = 140 + rng() * 90;
			plume.size = 2.2 + rng() * 2;
			plume.color = player.powerups.overdrive > 0 ? '#d49a4c' : SHIP_CLASSES[player.shipId].accent;
			plume.life = 0.2;
			plume.maxLife = 0.2;
			plume.dragRate = 4.5;
		}
	}
}

function stepShieldAndAlarms(
	player: PlayerState,
	stats: ComputedPlayerStats,
	dt: number,
	ev: NebulaFrameEvents
): void {
	if (player.empCharge >= 100 && !player.empWasReady) {
		player.empWasReady = true;
		ev.empReady = true;
	}
	if (player.shieldRegenDelay > 0) {
		player.shieldRegenDelay = Math.max(0, player.shieldRegenDelay - dt);
		player.shieldRecharging = false;
	} else if (player.shield < player.maxShield) {
		if (!player.shieldRecharging) {
			player.shieldRecharging = true;
			ev.shieldRechargeStart = true;
		}
		player.shield = Math.min(player.maxShield, player.shield + stats.shieldRegenRate * dt);
		if (player.shield >= player.maxShield && !player.shieldWasFull) {
			player.shieldWasFull = true;
			ev.shieldFull = true;
		}
	}
	if (player.shield < player.maxShield) {
		player.shieldWasFull = false;
	}
	if (player.hull > 0 && player.hull / Math.max(1, player.maxHull) <= 0.25) {
		if (player.lowHullAlarmTimer <= 0) {
			player.lowHullAlarmTimer = 3.2;
			ev.lowHullAlarm = true;
		}
	}
}
