import { hasLineOfSight, resolveCircleArenaCollision } from '#lib/games/shooter/game/collision.js';
import {
	fireHitscanBeam,
	spawnProjectileInPool,
	type CombatCallbacks
} from '#lib/games/shooter/game/combat.js';
import type { ShooterPools } from '#lib/games/shooter/game/pools.js';
import type {
	PlayerSnapshot,
	ShooterArenaDef,
	ShooterInputFrame,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import {
	DODGE_COOLDOWN_SEC,
	DODGE_DURATION_SEC,
	DODGE_IFRAMES_SEC,
	DODGE_SPEED_MULTIPLIER,
	MAX_ENEMIES,
	PLAYER_RADIUS,
	PLAYER_SPEED,
	WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';

export const ACTIVE_RELOAD_MIN = 0.45;
export const ACTIVE_RELOAD_MAX = 0.65;
export const ACTIVE_RELOAD_BONUS_MULT = 1.2;

export interface PlayerStepRuntime {
	fireCooldown: number;
	reloadTimer: number;
	reloadTotal: number;
	activeReloadAttempted: boolean;
	empoweredMag: boolean;
	rollTimer: number;
	rollCooldown: number;
	rollDirX: number;
	rollDirY: number;
	iframesTimer: number;
	shotsFired: number;
}

const posScratch = { x: 0, y: 0 };

/** Finds the closest live, non-spawning enemy with clear line-of-sight inside weapon range. */
export function findAutoFireTarget(
	player: PlayerSnapshot,
	arena: ShooterArenaDef,
	pools: ShooterPools,
	out: { x: number; y: number }
): boolean {
	const range = WEAPON_SPECS[player.activeWeapon].range * 1.05;
	let bestDistSq = range * range;
	let found = false;
	for (let i = 0; i < MAX_ENEMIES; i++) {
		const e = pools.enemies[i];
		if (!e.active || e.spawnTimer > 0) continue;
		const dx = e.x - player.x;
		const dy = e.y - player.y;
		const distSq = dx * dx + dy * dy;
		if (distSq >= bestDistSq) continue;
		if (!hasLineOfSight(player.x, player.y, e.x, e.y, arena)) continue;
		bestDistSq = distSq;
		out.x = e.x;
		out.y = e.y;
		found = true;
	}
	return found;
}

export function tryStartReloadForPlayer(
	player: PlayerSnapshot,
	pools: ShooterPools,
	rt: PlayerStepRuntime,
	reloadScale = 1
): void {
	if (player.reloading) return;
	const spec = WEAPON_SPECS[player.activeWeapon];
	const state = pools.weaponMags[player.activeWeapon];
	if (state.mag >= pools.perks.capacity(spec.magSize)) return;
	if (!spec.infiniteReserve && state.reserve <= 0) return;

	rt.reloadTotal = spec.reloadDurationSec * pools.perks.reloadScale * reloadScale;
	rt.reloadTimer = rt.reloadTotal;
	rt.activeReloadAttempted = false;
	rt.empoweredMag = false;
	player.reloading = true;
	player.reloadProgress = 0;
	player.activeReloadLocked = false;
	player.empoweredMag = false;
	pools.events.reloaded = true;
}

function finishReload(player: PlayerSnapshot, pools: ShooterPools, rt: PlayerStepRuntime): void {
	const spec = WEAPON_SPECS[player.activeWeapon];
	const state = pools.weaponMags[player.activeWeapon];
	const needed = pools.perks.capacity(spec.magSize) - state.mag;
	if (spec.infiniteReserve) {
		state.mag = pools.perks.capacity(spec.magSize);
	} else {
		const take = Math.min(needed, state.reserve);
		state.mag += take;
		state.reserve -= take;
	}
	player.reloading = false;
	player.reloadProgress = 0;
	player.activeReloadLocked = false;
	rt.reloadTimer = 0;
	rt.activeReloadAttempted = false;
}

function tryActiveReload(player: PlayerSnapshot, pools: ShooterPools, rt: PlayerStepRuntime): void {
	if (rt.activeReloadAttempted || player.reloadProgress < 0.12) return;
	rt.activeReloadAttempted = true;
	if (player.reloadProgress >= ACTIVE_RELOAD_MIN && player.reloadProgress <= ACTIVE_RELOAD_MAX) {
		finishReload(player, pools, rt);
		rt.empoweredMag = true;
		player.empoweredMag = true;
		pools.events.activeReloadSuccess = true;
		return;
	}
	player.activeReloadLocked = true;
	rt.reloadTimer += 0.18;
	rt.reloadTotal += 0.18;
	pools.events.activeReloadFailed = true;
}

export function stepWeaponAndReload(
	dt: number,
	input: ShooterInputFrame,
	player: PlayerSnapshot,
	pools: ShooterPools,
	rt: PlayerStepRuntime,
	loadout: readonly WeaponId[] = WEAPON_ORDER,
	reloadScale = 1
): void {
	let nextWeapon: WeaponId | null = input.switchWeapon;
	if (!nextWeapon && input.cycleWeaponDelta !== 0) {
		const cycle = loadout.length > 0 ? loadout : WEAPON_ORDER;
		const idx = cycle.indexOf(player.activeWeapon);
		const safeIdx = idx >= 0 ? idx : 0;
		const nextIdx = (safeIdx + input.cycleWeaponDelta + cycle.length) % cycle.length;
		nextWeapon = cycle[nextIdx];
	}

	if (nextWeapon && nextWeapon !== player.activeWeapon) {
		player.activeWeapon = nextWeapon;
		rt.reloadTimer = 0;
		rt.activeReloadAttempted = false;
		rt.empoweredMag = false;
		player.reloading = false;
		player.reloadProgress = 0;
		player.activeReloadLocked = false;
		player.empoweredMag = false;
		rt.fireCooldown = Math.min(rt.fireCooldown, 0.04);
	}

	if (input.reloadPressed) {
		if (player.reloading) tryActiveReload(player, pools, rt);
		else tryStartReloadForPlayer(player, pools, rt, reloadScale);
	}

	if (!player.reloading) return;
	rt.reloadTimer -= dt;
	player.reloadProgress = Math.min(1, 1 - Math.max(0, rt.reloadTimer) / rt.reloadTotal);
	if (rt.reloadTimer > 0) return;

	finishReload(player, pools, rt);
}

export function stepPlayerMovement(
	dt: number,
	input: ShooterInputFrame,
	player: PlayerSnapshot,
	arena: ShooterArenaDef,
	pools: ShooterPools,
	rt: PlayerStepRuntime,
	speedMult = 1,
	dashCooldownScale = 1
): void {
	player.prevX = player.x;
	player.prevY = player.y;

	let moveX = input.moveX;
	let moveY = input.moveY;
	const moveLen = Math.hypot(moveX, moveY);
	if (moveLen > 1) {
		moveX /= moveLen;
		moveY /= moveLen;
	}

	const aimDx = input.aimX - player.x;
	const aimDy = input.aimY - player.y;
	if (aimDx * aimDx + aimDy * aimDy > 4) {
		player.aimAngle = Math.atan2(aimDy, aimDx);
		player.aimX = input.aimX;
		player.aimY = input.aimY;
	}

	const rollCd = DODGE_COOLDOWN_SEC * pools.perks.dashScale * dashCooldownScale;
	if (input.dodgePressed && !player.rolling && rt.rollCooldown <= 0) {
		rt.rollTimer = DODGE_DURATION_SEC;
		rt.rollCooldown = rollCd;
		rt.iframesTimer = DODGE_IFRAMES_SEC;
		player.rolling = true;
		rt.rollDirX = moveLen > 0.15 ? moveX / moveLen : Math.cos(player.aimAngle);
		rt.rollDirY = moveLen > 0.15 ? moveY / moveLen : Math.sin(player.aimAngle);
		pools.events.dodged = true;
	}

	posScratch.x = player.x;
	posScratch.y = player.y;
	if (rt.rollTimer > 0) {
		rt.rollTimer = Math.max(0, rt.rollTimer - dt);
		const stepSpeed = PLAYER_SPEED * speedMult * DODGE_SPEED_MULTIPLIER;
		posScratch.x += rt.rollDirX * stepSpeed * dt;
		posScratch.y += rt.rollDirY * stepSpeed * dt;
		if (rt.rollTimer === 0) player.rolling = false;
	} else {
		posScratch.x += moveX * PLAYER_SPEED * speedMult * dt;
		posScratch.y += moveY * PLAYER_SPEED * speedMult * dt;
	}

	resolveCircleArenaCollision(posScratch, PLAYER_RADIUS, arena);
	player.x = posScratch.x;
	player.y = posScratch.y;
	player.invulnerable = rt.iframesTimer > 0;
	player.rollCooldownRatio = Math.max(0, 1 - rt.rollCooldown / rollCd);
}

export function stepPlayerFire(
	input: ShooterInputFrame,
	player: PlayerSnapshot,
	arena: ShooterArenaDef,
	pools: ShooterPools,
	rt: PlayerStepRuntime,
	rng: () => number,
	combatCb: CombatCallbacks,
	damageMult = 1,
	reloadScale = 1
): void {
	if (player.rolling || player.reloading) return;
	if (!input.firing && !input.firePressed) return;

	const weaponId = player.activeWeapon;
	const spec = WEAPON_SPECS[weaponId];
	const state = pools.weaponMags[weaponId];

	if (state.mag <= 0) {
		if (input.firePressed) {
			pools.events.dryClicked = true;
			tryStartReloadForPlayer(player, pools, rt, reloadScale);
			rt.fireCooldown = 0.22;
		} else if (rt.fireCooldown <= 0 && (spec.infiniteReserve || state.reserve > 0)) {
			tryStartReloadForPlayer(player, pools, rt, reloadScale);
			rt.fireCooldown = 0.22;
		}
		return;
	}

	if (rt.fireCooldown > 0) return;

	state.mag -= 1;
	rt.fireCooldown = spec.fireCooldownSec;
	pools.events.firedWeapon = weaponId;
	pools.events.firedX = player.x;
	rt.shotsFired += 1;

	const muzzleDist = PLAYER_RADIUS + 8;
	const originX = player.x + Math.cos(player.aimAngle) * muzzleDist;
	const originY = player.y + Math.sin(player.aimAngle) * muzzleDist;
	const dmgMult = (rt.empoweredMag ? ACTIVE_RELOAD_BONUS_MULT : 1) * damageMult;
	const baseDamage = Math.round(spec.damage * dmgMult);
	if (state.mag === 0) {
		rt.empoweredMag = false;
		player.empoweredMag = false;
	}

	if (spec.hitscan) {
		fireHitscanBeam(
			pools,
			arena,
			originX,
			originY,
			player.aimAngle,
			spec.range,
			baseDamage,
			spec.critMultiplier + pools.perks.critBonus,
			spec.knockback,
			rt.shotsFired,
			combatCb
		);
		return;
	}

	const colorHex =
		weaponId === 'shotgun'
			? 0xe05a55
			: weaponId === 'smg'
				? 0x94adc2
				: weaponId === 'rifle'
					? 0x63b3ed
					: weaponId === 'flamer'
						? 0xf97316
						: weaponId === 'minigun'
							? 0xeab308
							: weaponId === 'plasma'
								? 0xc084fc
								: 0xf5c948;
	const boltRadius =
		weaponId === 'shotgun' ? 3.8 : weaponId === 'flamer' ? 4.8 : weaponId === 'plasma' ? 6.2 : 4.2;
	for (let i = 0; i < spec.pellets; i++) {
		const offset =
			spec.pellets > 1
				? (i / (spec.pellets - 1) - 0.5) * spec.spreadRad + (rng() - 0.5) * 0.05
				: (rng() - 0.5) * spec.spreadRad;
		const angle = player.aimAngle + offset;
		spawnProjectileInPool(
			pools,
			true,
			originX,
			originY,
			Math.cos(angle) * spec.projectileSpeed,
			Math.sin(angle) * spec.projectileSpeed,
			boltRadius,
			colorHex,
			baseDamage,
			spec.critMultiplier + pools.perks.critBonus,
			spec.knockback,
			spec.range,
			rt.shotsFired,
			weaponId === 'shotgun' || weaponId === 'plasma',
			pools.perks.hasRicochet ? 1 : 0
		);
	}
}
