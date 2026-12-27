import {
	damageBarrelInPool,
	spawnBeamInPool,
	spawnExplosionInPool
} from '#lib/games/shooter/game/barrels.js';
import {
	clipRayToArenaAndCovers,
	hasLineOfSight,
	pointInsideCover,
	pointToSegmentDistSq,
	resolveCircleArenaCollision
} from '#lib/games/shooter/game/collision.js';
import type { ArenaNavigationGrid } from '#lib/games/shooter/game/navigation.js';
import type {
	InternalEnemy,
	InternalProjectile,
	ShooterPools
} from '#lib/games/shooter/game/pools.js';
import type { EnemyKind, PlayerSnapshot, ShooterArenaDef } from '#lib/games/shooter/game/types.js';
import {
	BARREL_RADIUS,
	BOSS_ENRAGED_STAGGER_SEC,
	ENEMY_SPAWN_DELAY_SEC,
	ENEMY_SPECS,
	BOMBER_RADIUS,
	CHARGE_DISTANCE,
	CRYO_CHILL_SEC,
	CRYO_SLOW_MULT,
	MAX_BARRELS,
	MAX_ENEMIES,
	MAX_PROJECTILES,
	PLAYER_RADIUS,
	SNIPER_LOCK_SEC
} from '#lib/games/shooter/game/weapons.js';

export interface CombatCallbacks {
	readonly onShotLanded: (shotSeq: number) => void;
	readonly onEnemyKilled: (
		kind: EnemyKind,
		x: number,
		y: number,
		isCrit: boolean,
		fromBarrel: boolean
	) => void;
	readonly onPlayerHit: (amount: number) => void;
	readonly onBossEnraged?: (x: number, y: number) => void;
}

const rayEndScratch = { x: 0, y: 0 };
const enemyPosScratch = { x: 0, y: 0 };
const flowDirScratch = { x: 0, y: 0 };
const sepScratch = { x: 0, y: 0 };
const SEPARATION_SPEED = 115;

export function spawnProjectileInPool(
	pools: ShooterPools,
	fromPlayer: boolean,
	x: number,
	y: number,
	vx: number,
	vy: number,
	radius: number,
	colorHex: number,
	damage: number,
	critMultiplier: number,
	knockback: number,
	range: number,
	shotSeq: number,
	heavy = false,
	bouncesLeft = 0
): void {
	for (let i = 0; i < MAX_PROJECTILES; i++) {
		const p = pools.projectiles[i];
		if (p.active) continue;
		p.active = true;
		p.fromPlayer = fromPlayer;
		p.prevX = x;
		p.prevY = y;
		p.x = x;
		p.y = y;
		p.vx = vx;
		p.vy = vy;
		p.radius = radius;
		p.colorHex = colorHex;
		p.damage = damage;
		p.critMultiplier = critMultiplier;
		p.knockback = knockback;
		p.distanceRemaining = range;
		p.shotSeq = shotSeq;
		p.heavy = heavy;
		p.bouncesLeft = bouncesLeft;
		return;
	}
}

export function applyDamageToEnemyAt(
	pools: ShooterPools,
	enemyIndex: number,
	damage: number,
	dirX: number,
	dirY: number,
	knockback: number,
	isCrit: boolean,
	fromBarrel: boolean,
	cb: CombatCallbacks,
	heavy = false,
	allowPerkProcs = true
): void {
	const e = pools.enemies[enemyIndex];
	if (!e || !e.active || e.spawnTimer > 0) return;
	const hit = pools.events.hits[enemyIndex];
	hit.damage += damage;
	hit.critical ||= isCrit;
	hit.x = e.x;
	hit.y = e.y;
	e.hp -= damage;
	e.hpRatio = Math.max(0, e.hp / e.maxHp);
	e.hitFlash = 1;
	e.knockVx += dirX * knockback;
	e.knockVy += dirY * knockback;
	if (allowPerkProcs && !fromBarrel && pools.perks.cryoDurationSec > 0) {
		e.chillTimer = Math.max(e.chillTimer, pools.perks.cryoDurationSec);
		e.chillRatio = Math.min(1, e.chillTimer / CRYO_CHILL_SEC);
	}
	pools.events.hitEnemy = true;
	pools.events.hitX = e.x;
	if (e.kind === 'juggernaut' && e.bossPhase <= 1 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
		e.bossPhase = 2;
		e.staggerTimer = BOSS_ENRAGED_STAGGER_SEC;
		e.windup = 0;
		e.charge = 0;
		e.telegraphRatio = 0;
		e.shootTimer = 0.7;
		pools.events.bossEnraged = true;
		pools.events.bossX = e.x;
		pools.events.bossY = e.y;
		if (!e.bossSummoned) {
			e.bossSummoned = true;
			cb.onBossEnraged?.(e.x, e.y);
		}
	}
	// Flat single-pass Chain Lightning on crit (strictly capped at 2 jumps, zero recursion)
	if (allowPerkProcs && isCrit && pools.perks.chainDamageScale > 0) {
		applyChainLightning(pools, enemyIndex, e.x, e.y, damage, cb);
	}
	if (e.hp > 0) return;

	e.active = false;
	recordKillBurst(pools, e.kind, e.x, e.y, dirX, dirY);
	if (e.kind === 'juggernaut') {
		spawnExplosionInPool(pools, e.x, e.y, 136);
		spawnExplosionInPool(pools, e.x - 24, e.y + 18, 92);
		spawnExplosionInPool(pools, e.x + 26, e.y - 16, 92);
		pools.events.bossDefeated = true;
		pools.events.bossX = e.x;
		pools.events.bossY = e.y;
	}
	if (heavy || e.kind === 'juggernaut') pools.events.heavyKill = true;
	if (isCrit) {
		pools.events.critKill = true;
		pools.events.critKillX = e.x;
	}
	cb.onEnemyKilled(e.kind, e.x, e.y, isCrit, fromBarrel);

	// Flat single-pass Explosive Rounds AoE pop on kill (allowPerkProcs = false prevents chains)
	if (allowPerkProcs && !fromBarrel && pools.perks.explosiveKillDamage > 0) {
		applyExplosiveKillPop(pools, enemyIndex, e.x, e.y, cb);
	}
}

function applyChainLightning(
	pools: ShooterPools,
	sourceIdx: number,
	srcX: number,
	srcY: number,
	baseDamage: number,
	cb: CombatCallbacks
): void {
	const arcDamage = Math.max(1, Math.round(baseDamage * pools.perks.chainDamageScale));
	const rangeSq = 185 * 185;
	let jumps = 0;
	let prevX = srcX;
	let prevY = srcY;
	for (let i = 0; i < MAX_ENEMIES && jumps < 2; i++) {
		if (i === sourceIdx) continue;
		const target = pools.enemies[i];
		if (!target.active || target.spawnTimer > 0) continue;
		const dx = target.x - prevX;
		const dy = target.y - prevY;
		if (dx * dx + dy * dy > rangeSq) continue;
		spawnBeamInPool(pools, prevX, prevY, target.x, target.y, 0x7dd3fc);
		prevX = target.x;
		prevY = target.y;
		applyDamageToEnemyAt(pools, i, arcDamage, 0, 0, 40, false, false, cb, false, false);
		jumps += 1;
	}
}

function applyExplosiveKillPop(
	pools: ShooterPools,
	sourceIdx: number,
	ox: number,
	oy: number,
	cb: CombatCallbacks
): void {
	const popRadius = 92;
	const popSq = popRadius * popRadius;
	const popDmg = pools.perks.explosiveKillDamage;
	spawnExplosionInPool(pools, ox, oy, popRadius);
	for (let i = 0; i < MAX_ENEMIES; i++) {
		if (i === sourceIdx) continue;
		const target = pools.enemies[i];
		if (!target.active || target.spawnTimer > 0) continue;
		const dx = target.x - ox;
		const dy = target.y - oy;
		const dSq = dx * dx + dy * dy;
		if (dSq > popSq) continue;
		const d = Math.sqrt(dSq) || 1;
		applyDamageToEnemyAt(pools, i, popDmg, dx / d, dy / d, 140, false, false, cb, false, false);
	}
}

export function fireHitscanBeam(
	pools: ShooterPools,
	arena: ShooterArenaDef,
	originX: number,
	originY: number,
	angle: number,
	range: number,
	damage: number,
	critMult: number,
	knockback: number,
	shotSeq: number,
	cb: CombatCallbacks
): void {
	const dirX = Math.cos(angle);
	const dirY = Math.sin(angle);
	clipRayToArenaAndCovers(originX, originY, dirX, dirY, range, arena, rayEndScratch);
	const endX = rayEndScratch.x;
	const endY = rayEndScratch.y;
	spawnBeamInPool(pools, originX, originY, endX, endY, 0xdb8c5a);

	let landed = false;
	for (let i = 0; i < MAX_BARRELS; i++) {
		const b = pools.barrels[i];
		if (!b.active) continue;
		const distSq = pointToSegmentDistSq(b.x, b.y, originX, originY, endX, endY);
		if (distSq <= (BARREL_RADIUS + 6) * (BARREL_RADIUS + 6)) {
			damageBarrelInPool(pools, b, damage);
			landed = true;
		}
	}

	for (let i = 0; i < MAX_ENEMIES; i++) {
		const e = pools.enemies[i];
		if (!e.active || e.spawnTimer > 0) continue;
		const hitR = e.radius + 5;
		const distSq = pointToSegmentDistSq(e.x, e.y, originX, originY, endX, endY);
		if (distSq <= hitR * hitR) {
			const isCrit = distSq <= e.radius * 0.55 * (e.radius * 0.55);
			const dmg = isCrit ? Math.round(damage * critMult) : damage;
			applyDamageToEnemyAt(pools, i, dmg, dirX, dirY, knockback, isCrit, false, cb, true);
			landed = true;
		}
	}

	if (landed) cb.onShotLanded(shotSeq);
}

export function stepProjectilesCombat(
	pools: ShooterPools,
	arena: ShooterArenaDef,
	player: PlayerSnapshot,
	dt: number,
	cb: CombatCallbacks
): void {
	for (let i = 0; i < MAX_PROJECTILES; i++) {
		const p = pools.projectiles[i];
		if (!p.active) continue;

		p.prevX = p.x;
		p.prevY = p.y;
		const stepX = p.vx * dt;
		const stepY = p.vy * dt;
		const nextX = p.x + stepX;
		const nextY = p.y + stepY;
		p.distanceRemaining -= Math.hypot(stepX, stepY);

		if (p.distanceRemaining <= 0) {
			p.active = false;
			continue;
		}
		if (pointInsideCover(nextX, nextY, arena, 1)) {
			if (p.bouncesLeft > 0) {
				const hitX = pointInsideCover(nextX, p.prevY, arena, 1);
				const hitY = pointInsideCover(p.prevX, nextY, arena, 1);
				if (hitX) p.vx = -p.vx;
				if (hitY || !hitX) p.vy = -p.vy;
				p.x = p.prevX + p.vx * dt;
				p.y = p.prevY + p.vy * dt;
				p.bouncesLeft -= 1;
				if (pointInsideCover(p.x, p.y, arena, 1)) {
					p.active = false;
					continue;
				}
			} else {
				p.active = false;
				continue;
			}
		} else {
			p.x = nextX;
			p.y = nextY;
		}

		if (p.fromPlayer) {
			checkPlayerProjectileHits(pools, p, cb);
		} else {
			const hitR = PLAYER_RADIUS + p.radius;
			const distSq = pointToSegmentDistSq(player.x, player.y, p.prevX, p.prevY, p.x, p.y);
			if (distSq <= hitR * hitR) {
				p.active = false;
				cb.onPlayerHit(p.damage);
			}
		}
	}
}

function checkPlayerProjectileHits(
	pools: ShooterPools,
	p: InternalProjectile,
	cb: CombatCallbacks
): void {
	for (let j = 0; j < MAX_BARRELS; j++) {
		const b = pools.barrels[j];
		if (!b.active) continue;
		const hitR = BARREL_RADIUS + p.radius;
		if (pointToSegmentDistSq(b.x, b.y, p.prevX, p.prevY, p.x, p.y) <= hitR * hitR) {
			p.active = false;
			cb.onShotLanded(p.shotSeq);
			damageBarrelInPool(pools, b, p.damage);
			return;
		}
	}

	for (let j = 0; j < MAX_ENEMIES; j++) {
		const e = pools.enemies[j];
		if (!e.active || e.spawnTimer > 0) continue;
		const hitR = e.radius + p.radius;
		const distSq = pointToSegmentDistSq(e.x, e.y, p.prevX, p.prevY, p.x, p.y);
		if (distSq <= hitR * hitR) {
			p.active = false;
			cb.onShotLanded(p.shotSeq);
			const speed = Math.hypot(p.vx, p.vy) || 1;
			if (
				e.kind === 'shielder' &&
				p.vx * Math.cos(e.aimAngle) + p.vy * Math.sin(e.aimAngle) <= -0.5 * speed
			)
				return;
			const isCrit = distSq <= e.radius * 0.42 * (e.radius * 0.42);
			const dmg = isCrit ? Math.round(p.damage * p.critMultiplier) : p.damage;
			applyDamageToEnemyAt(
				pools,
				j,
				dmg,
				p.vx / speed,
				p.vy / speed,
				p.knockback,
				isCrit,
				false,
				cb,
				p.heavy
			);
			return;
		}
	}
}

export function stepEnemiesCombat(
	pools: ShooterPools,
	arena: ShooterArenaDef,
	player: PlayerSnapshot,
	dt: number,
	cb: CombatCallbacks,
	nav?: ArenaNavigationGrid
): void {
	if (nav) {
		nav.updateTarget(player.x, player.y);
		nav.rebuildSeparationBuckets(pools.enemies);
	}
	for (let i = 0; i < MAX_ENEMIES; i++) {
		const e = pools.enemies[i];
		if (!e.active) continue;

		e.prevX = e.x;
		e.prevY = e.y;
		if (e.spawnTimer > 0) {
			e.spawnTimer = Math.max(0, e.spawnTimer - dt);
			e.spawnRatio = e.spawnTimer / ENEMY_SPAWN_DELAY_SEC;
			continue;
		}
		e.spawnRatio = 0;
		if (e.chillTimer > 0) {
			e.chillTimer = Math.max(0, e.chillTimer - dt);
			e.chillRatio = e.chillTimer / CRYO_CHILL_SEC;
		} else {
			e.chillRatio = 0;
		}
		if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
		if (e.staggerTimer > 0) {
			e.staggerTimer = Math.max(0, e.staggerTimer - dt);
			e.hitFlash = Math.max(e.hitFlash, 0.55);
			continue;
		}

		const spec = ENEMY_SPECS[e.kind];
		const dx = player.x - e.x;
		const dy = player.y - e.y;
		const dist = Math.hypot(dx, dy) || 1;
		const nx = dx / dist;
		const ny = dy / dist;
		if (e.kind === 'shielder') {
			const delta = Math.atan2(dy, dx) - e.aimAngle;
			e.aimAngle += Math.max(
				-2 * dt,
				Math.min(2 * dt, Math.atan2(Math.sin(delta), Math.cos(delta)))
			);
		} else if (!e.windup && !e.charge) e.aimAngle = Math.atan2(dy, dx);

		const hasLos = hasLineOfSight(e.x, e.y, player.x, player.y, arena);
		if (
			(e.kind === 'bomber' || e.kind === 'juggernaut' || e.kind === 'sniper') &&
			stepSpecial(pools, e, arena, player, dt, dist, hasLos, cb)
		)
			continue;
		let speedScale = 1;
		let strafeScale = 0;
		e.strafeTimer -= dt;
		if (e.strafeTimer <= 0) {
			e.strafeSign = -e.strafeSign;
			e.strafeTimer = 1.4 + ((i * 37) % 10) * 0.14;
		}
		if (spec.preferredRange > 0 && dist < spec.preferredRange && hasLos) {
			speedScale = dist < spec.preferredRange * 0.65 ? -0.35 : 0.15;
			if (e.kind === 'trooper') strafeScale = 0.72 * e.strafeSign;
		} else if (e.kind === 'rusher' && hasLos && dist > 85) {
			strafeScale = 0.28 * e.strafeSign;
		}

		let moveX = nx;
		let moveY = ny;
		if (nav && !hasLos) {
			nav.sampleFlowDir(e.x, e.y, player.x, player.y, flowDirScratch);
			moveX = flowDirScratch.x;
			moveY = flowDirScratch.y;
		}
		// Add orthogonal strafe/flank vector perpendicular to line-to-player
		const perpX = -ny * strafeScale;
		const perpY = nx * strafeScale;
		let sepVx = 0;
		let sepVy = 0;
		if (nav) {
			nav.computeSeparationForIndex(pools.enemies, i, sepScratch);
			sepVx = sepScratch.x * SEPARATION_SPEED;
			sepVy = sepScratch.y * SEPARATION_SPEED;
		}

		const chillMult = e.chillTimer > 0 ? CRYO_SLOW_MULT : 1;
		enemyPosScratch.x =
			e.x + ((moveX * speedScale + perpX) * spec.speed * chillMult + sepVx + e.knockVx) * dt;
		enemyPosScratch.y =
			e.y + ((moveY * speedScale + perpY) * spec.speed * chillMult + sepVy + e.knockVy) * dt;
		e.knockVx *= Math.max(0, 1 - dt * 10);
		e.knockVy *= Math.max(0, 1 - dt * 10);

		resolveCircleArenaCollision(enemyPosScratch, e.radius, arena);
		e.x = enemyPosScratch.x;
		e.y = enemyPosScratch.y;

		if (e.kind === 'bomber' || e.kind === 'juggernaut') continue;
		if (dist <= e.radius + PLAYER_RADIUS) cb.onPlayerHit(spec.touchDamage);

		if (spec.shootCooldownSec > 0 && e.kind !== 'sniper') {
			e.shootTimer -= dt;
			e.telegraphRatio = e.shootTimer < 0.38 ? Math.max(0, 1 - e.shootTimer / 0.38) : 0;
			if (e.shootTimer <= 0 && hasLos) {
				e.shootTimer = spec.shootCooldownSec;
				e.telegraphRatio = 0;
				fireEnemyBolts(pools, e, player, dt, spec.projectileSpeed, spec.projectileDamage, nx, ny);
			}
		}
	}
}

function fireEnemyBolts(
	pools: ShooterPools,
	e: InternalEnemy,
	player: PlayerSnapshot,
	dt: number,
	speed: number,
	damage: number,
	nx: number,
	ny: number
): void {
	let aimX = nx;
	let aimY = ny;
	if (e.kind === 'bruiser' && dt > 0) {
		const pvx = (player.x - player.prevX) / dt;
		const pvy = (player.y - player.prevY) / dt;
		const dist = Math.hypot(player.x - e.x, player.y - e.y);
		const leadTime = Math.min(0.42, dist / Math.max(1, speed));
		const predX = player.x + Math.max(-320, Math.min(320, pvx)) * leadTime * 0.65 - e.x;
		const predY = player.y + Math.max(-320, Math.min(320, pvy)) * leadTime * 0.65 - e.y;
		const predDist = Math.hypot(predX, predY);
		if (predDist > 1) {
			aimX = predX / predDist;
			aimY = predY / predDist;
		}
	}
	const angle = Math.atan2(aimY, aimX);
	if (e.kind === 'bruiser') {
		for (let s = -1; s <= 1; s += 2) {
			const a = angle + s * 0.13;
			spawnProjectileInPool(
				pools,
				false,
				e.x + Math.cos(a) * e.radius,
				e.y + Math.sin(a) * e.radius,
				Math.cos(a) * speed,
				Math.sin(a) * speed,
				5.2,
				0xe05a55,
				damage,
				1,
				0,
				760,
				0
			);
		}
		return;
	}
	spawnProjectileInPool(
		pools,
		false,
		e.x + aimX * e.radius,
		e.y + aimY * e.radius,
		aimX * speed,
		aimY * speed,
		4.4,
		0xf59e0b,
		damage,
		1,
		0,
		780,
		0
	);
}

const WINDUP_SEC = 0.65;
const CHARGE_SEC = 0.4;
const ENRAGED_CHARGE_SEC = 0.32;

function stepSniperSpecial(
	pools: ShooterPools,
	e: InternalEnemy,
	player: PlayerSnapshot,
	dt: number,
	los: boolean
): boolean {
	const spec = ENEMY_SPECS.sniper;
	if (!e.windup) {
		e.shootTimer = Math.max(0, e.shootTimer - dt);
		if (!los || e.shootTimer > 0) return false;
		e.windup = SNIPER_LOCK_SEC;
	}
	// Track player during first 0.45s, then lock angle for final 0.35s dodge window
	const prevWindup = e.windup;
	if (e.windup > 0.35 && los) {
		e.aimAngle = Math.atan2(player.y - e.y, player.x - e.x);
	}
	e.windup = Math.max(0, e.windup - dt);
	if (prevWindup > 0.35 && e.windup <= 0.35) {
		pools.events.sniperLocked = true;
	}
	e.telegraphRatio = 1 - e.windup / SNIPER_LOCK_SEC;
	if (e.windup > 0) return true;
	e.telegraphRatio = 0;
	const ax = Math.cos(e.aimAngle);
	const ay = Math.sin(e.aimAngle);
	spawnProjectileInPool(
		pools,
		false,
		e.x + ax * e.radius,
		e.y + ay * e.radius,
		ax * spec.projectileSpeed,
		ay * spec.projectileSpeed,
		4.2,
		0xe05a55,
		spec.projectileDamage,
		1,
		0,
		1200,
		0
	);
	e.shootTimer = spec.shootCooldownSec;
	return true;
}

function stepSpecial(
	pools: ShooterPools,
	e: InternalEnemy,
	arena: ShooterArenaDef,
	player: PlayerSnapshot,
	dt: number,
	dist: number,
	los: boolean,
	cb: CombatCallbacks
): boolean {
	if (e.kind === 'sniper') return stepSniperSpecial(pools, e, player, dt, los);
	const bomber = e.kind === 'bomber';
	const enraged = e.kind === 'juggernaut' && e.bossPhase === 2;
	const spec = ENEMY_SPECS[e.kind];
	const chargeDur = enraged ? ENRAGED_CHARGE_SEC : CHARGE_SEC;
	if (e.charge > 0) {
		const step = (Math.min(dt, e.charge) * CHARGE_DISTANCE) / chargeDur;
		e.x += Math.cos(e.aimAngle) * step;
		e.y += Math.sin(e.aimAngle) * step;
		resolveCircleArenaCollision(e, e.radius, arena);
		if (dist <= e.radius + PLAYER_RADIUS) cb.onPlayerHit(spec.touchDamage);
		e.charge = Math.max(0, e.charge - dt);
		if (!e.charge) {
			const boltCount = enraged ? 16 : 12;
			for (let i = 0; i < boltCount; i++) {
				const angle = (i * Math.PI * 2) / boltCount;
				spawnProjectileInPool(
					pools,
					false,
					e.x,
					e.y,
					Math.cos(angle) * spec.projectileSpeed,
					Math.sin(angle) * spec.projectileSpeed,
					5.2,
					0xe05a55,
					spec.projectileDamage,
					1,
					0,
					650,
					0
				);
			}
			e.shootTimer = enraged ? spec.shootCooldownSec * 0.68 : spec.shootCooldownSec;
		}
		return true;
	}
	if (!e.windup) {
		e.shootTimer = Math.max(0, e.shootTimer - dt);
		if (!los || e.shootTimer > 0 || dist > (bomber ? 80 : CHARGE_DISTANCE)) return false;
		e.windup = WINDUP_SEC;
	}
	e.windup = Math.max(0, e.windup - dt);
	e.telegraphRatio = 1 - e.windup / WINDUP_SEC;
	if (e.windup > 0) return true;
	e.telegraphRatio = 0;
	if (bomber) {
		spawnExplosionInPool(pools, e.x, e.y, BOMBER_RADIUS);
		if (los && dist <= BOMBER_RADIUS) cb.onPlayerHit(spec.touchDamage);
		e.active = false;
		recordKillBurst(pools, e.kind, e.x, e.y, 0, 0);
		cb.onEnemyKilled(e.kind, e.x, e.y, false, false);
	} else e.charge = chargeDur;
	return true;
}

function recordKillBurst(
	pools: ShooterPools,
	kind: EnemyKind,
	x: number,
	y: number,
	dirX: number,
	dirY: number
): void {
	const idx = pools.events.killBurstCount;
	if (idx >= pools.events.killBursts.length) return;
	const burst = pools.events.killBursts[idx];
	burst.x = x;
	burst.y = y;
	burst.dirX = dirX;
	burst.dirY = dirY;
	burst.kind = kind;
	burst.colorHex = ENEMY_SPECS[kind].colorHex;
	pools.events.killBurstCount = idx + 1;
}
