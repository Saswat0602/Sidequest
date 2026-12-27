import type { InternalBarrel, ShooterPools } from '#lib/games/shooter/game/pools.js';
import type { PickupKind, PlayerSnapshot } from '#lib/games/shooter/game/types.js';
import {
	BARREL_BLAST_DAMAGE,
	BARREL_BLAST_RADIUS,
	BARREL_CHAIN_DELAY_SEC,
	BARREL_HP,
	CRYO_BLAST_DAMAGE,
	CRYO_BLAST_RADIUS,
	CRYO_CHILL_SEC,
	MAX_BARRELS,
	MAX_BEAMS,
	MAX_ENEMIES,
	MAX_EXPLOSIONS,
	MAX_PICKUPS,
	PICKUP_LIFETIME_SEC,
	PICKUP_MEDKIT_HEAL,
	PICKUP_RADIUS,
	PLAYER_MAX_HP,
	PLAYER_RADIUS,
	SHOCK_ARC_DAMAGE,
	SHOCK_ARC_RADIUS,
	SHOCK_MAX_TARGETS,
	WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';

export type EnemyDamageHandler = (
	enemyIndex: number,
	damage: number,
	dirX: number,
	dirY: number,
	knockback: number,
	isCrit: boolean,
	fromBarrel: boolean
) => void;

export function damageBarrelInPool(pools: ShooterPools, b: InternalBarrel, damage: number): void {
	if (!b.active || b.detonating) return;
	b.hp -= damage;
	b.hpRatio = Math.max(0, b.hp / BARREL_HP);
	b.fuseFlash = 1;
	pools.events.hitEnemy = true;
	pools.events.hitX = b.x;
	if (b.hp <= 0) {
		b.detonating = true;
		b.chainTimer = 0;
	}
}

export function stepBarrelsInPool(
	pools: ShooterPools,
	dt: number,
	damageEnemy: EnemyDamageHandler
): void {
	for (let i = 0; i < MAX_BARRELS; i++) {
		const b = pools.barrels[i];
		if (!b.active) continue;
		if (b.fuseFlash > 0) b.fuseFlash = Math.max(0, b.fuseFlash - dt * 4);
		if (!b.detonating) continue;
		b.chainTimer -= dt;
		if (b.chainTimer <= 0) {
			detonateBarrelInPool(pools, b, damageEnemy);
		}
	}
}

function detonateBarrelInPool(
	pools: ShooterPools,
	b: InternalBarrel,
	damageEnemy: EnemyDamageHandler
): void {
	b.active = false;
	b.detonating = false;
	pools.events.barrelExploded = true;
	pools.events.barrelKind = b.kind;
	pools.events.barrelX = b.x;
	pools.events.barrelY = b.y;

	if (b.kind === 'cryo') {
		detonateCryoCanister(pools, b, damageEnemy);
	} else if (b.kind === 'shock') {
		detonateShockNode(pools, b, damageEnemy);
	} else {
		spawnExplosionInPool(pools, b.x, b.y, BARREL_BLAST_RADIUS);
		const blastSq = BARREL_BLAST_RADIUS * BARREL_BLAST_RADIUS;
		for (let i = 0; i < MAX_ENEMIES; i++) {
			const e = pools.enemies[i];
			if (!e.active || e.spawnTimer > 0) continue;
			const dx = e.x - b.x;
			const dy = e.y - b.y;
			const dSq = dx * dx + dy * dy;
			if (dSq > blastSq) continue;
			const d = Math.sqrt(dSq) || 1;
			const falloff = 1 - (d / BARREL_BLAST_RADIUS) * 0.45;
			const dmg = Math.round(BARREL_BLAST_DAMAGE * falloff);
			damageEnemy(i, dmg, dx / d, dy / d, 320, false, true);
		}
	}

	const chainSq = BARREL_BLAST_RADIUS * BARREL_BLAST_RADIUS;
	for (let i = 0; i < MAX_BARRELS; i++) {
		const other = pools.barrels[i];
		if (!other.active || other.detonating || other === b) continue;
		const dx = other.x - b.x;
		const dy = other.y - b.y;
		if (dx * dx + dy * dy <= chainSq) {
			other.detonating = true;
			other.chainTimer = BARREL_CHAIN_DELAY_SEC;
		}
	}
}

function detonateCryoCanister(
	pools: ShooterPools,
	b: InternalBarrel,
	damageEnemy: EnemyDamageHandler
): void {
	spawnExplosionInPool(pools, b.x, b.y, CRYO_BLAST_RADIUS);
	const blastSq = CRYO_BLAST_RADIUS * CRYO_BLAST_RADIUS;
	for (let i = 0; i < MAX_ENEMIES; i++) {
		const e = pools.enemies[i];
		if (!e.active || e.spawnTimer > 0) continue;
		const dx = e.x - b.x;
		const dy = e.y - b.y;
		const dSq = dx * dx + dy * dy;
		if (dSq > blastSq) continue;
		e.chillTimer = CRYO_CHILL_SEC;
		e.chillRatio = 1;
		const d = Math.sqrt(dSq) || 1;
		damageEnemy(i, CRYO_BLAST_DAMAGE, dx / d, dy / d, 120, false, true);
	}
}

function detonateShockNode(
	pools: ShooterPools,
	b: InternalBarrel,
	damageEnemy: EnemyDamageHandler
): void {
	spawnExplosionInPool(pools, b.x, b.y, 124);
	const arcSq = SHOCK_ARC_RADIUS * SHOCK_ARC_RADIUS;
	let hits = 0;
	let prevX = b.x;
	let prevY = b.y;
	for (let i = 0; i < MAX_ENEMIES && hits < SHOCK_MAX_TARGETS; i++) {
		const e = pools.enemies[i];
		if (!e.active || e.spawnTimer > 0) continue;
		const dx = e.x - b.x;
		const dy = e.y - b.y;
		const dSq = dx * dx + dy * dy;
		if (dSq > arcSq) continue;
		spawnBeamInPool(pools, prevX, prevY, e.x, e.y, 0x7dd3fc);
		prevX = e.x;
		prevY = e.y;
		const d = Math.sqrt(dSq) || 1;
		damageEnemy(i, SHOCK_ARC_DAMAGE, dx / d, dy / d, 200, false, true);
		hits += 1;
	}
}

export function spawnPickupInPool(
	pools: ShooterPools,
	x: number,
	y: number,
	kind: PickupKind
): void {
	for (let i = 0; i < MAX_PICKUPS; i++) {
		const pk = pools.pickups[i];
		if (pk.active) continue;
		pk.active = true;
		pk.kind = kind;
		pk.x = x;
		pk.y = y;
		pk.pulsePhase = 0;
		pk.ttl = PICKUP_LIFETIME_SEC;
		return;
	}
}

export function stepPickupsInPool(
	pools: ShooterPools,
	player: PlayerSnapshot,
	dt: number,
	pickupRadiusMult = 1
): void {
	for (let i = 0; i < MAX_PICKUPS; i++) {
		const pk = pools.pickups[i];
		if (!pk.active) continue;
		pk.ttl -= dt;
		pk.pulsePhase += dt * 4;
		if (pk.ttl <= 0) {
			pk.active = false;
			continue;
		}
		const dx = pk.x - player.x;
		const dy = pk.y - player.y;
		const pickR = PLAYER_RADIUS + PICKUP_RADIUS * pickupRadiusMult;
		if (dx * dx + dy * dy <= pickR * pickR) {
			pk.active = false;
			pools.events.pickedUp = pk.kind;
			if (pk.kind === 'medkit') {
				player.hp = Math.min(player.maxHp || PLAYER_MAX_HP, player.hp + PICKUP_MEDKIT_HEAL);
			} else {
				refillAmmoInPool(pools, 0.45);
			}
		}
	}
}

export function refillAmmoInPool(pools: ShooterPools, fraction: number): void {
	for (const id of WEAPON_ORDER) {
		const spec = WEAPON_SPECS[id];
		if (spec.infiniteReserve) continue;
		const add = Math.max(1, Math.round(spec.maxReserve * fraction));
		pools.weaponMags[id].reserve = Math.min(spec.maxReserve, pools.weaponMags[id].reserve + add);
	}
}

export function spawnBeamInPool(
	pools: ShooterPools,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	colorHex: number
): void {
	for (let i = 0; i < MAX_BEAMS; i++) {
		const b = pools.beams[i];
		if (b.active) continue;
		b.active = true;
		b.x1 = x1;
		b.y1 = y1;
		b.x2 = x2;
		b.y2 = y2;
		b.maxTtl = 0.22;
		b.ttl = 0.22;
		b.lifeRatio = 1;
		b.colorHex = colorHex;
		return;
	}
}

export function spawnExplosionInPool(
	pools: ShooterPools,
	x: number,
	y: number,
	maxRadius: number
): void {
	for (let i = 0; i < MAX_EXPLOSIONS; i++) {
		const r = pools.explosions[i];
		if (r.active) continue;
		r.active = true;
		r.x = x;
		r.y = y;
		r.maxRadius = maxRadius;
		r.maxTtl = 0.34;
		r.ttl = 0.34;
		r.lifeRatio = 1;
		return;
	}
}
