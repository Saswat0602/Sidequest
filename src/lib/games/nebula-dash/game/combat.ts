import {
	addShake,
	spawnBurst,
	spawnFloatingText,
	spawnShockwave,
	tryGrazeBullet
} from '#lib/games/nebula-dash/game/abilities.js';
import { applySentinelShieldMitigation } from '#lib/games/nebula-dash/game/enemy-ai-special.js';
import { isBossInvulnerable } from '#lib/games/nebula-dash/game/bosses.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import {
	applyArmorMelt,
	applyGravityPull,
	applyIgniteBurn,
	eraseEnemyBulletsInRadius,
	getArmorMeltMultiplier,
	stepEnemySpecialStatus,
	triggerTeslaStormArc
} from '#lib/games/nebula-dash/game/weapon-specials.js';
import {
	bulletAlreadyHit,
	markBulletHit,
	type NebulaPools
} from '#lib/games/nebula-dash/game/pools.js';
import { EnemySpatialGrid } from '#lib/games/nebula-dash/game/spatial-grid.js';
import {
	NEBULA_WORLD_H,
	NEBULA_WORLD_W,
	type BulletSlot,
	type ComputedPlayerStats,
	type EnemySlot,
	type PlayerState,
	type TurretState
} from '#lib/games/nebula-dash/game/types.js';

export const PLAYER_HURTBOX_RADIUS = 8;

const chainVisitedScratch: number[] = [];
const enemyGridScratch = new EnemySpatialGrid();

function distSq(x1: number, y1: number, x2: number, y2: number): number {
	const dx = x2 - x1;
	const dy = y2 - y1;
	return dx * dx + dy * dy;
}

function sweptRelativeDistSq(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	px0: number,
	py0: number,
	px1: number,
	py1: number
): number {
	const sx = ax - px0;
	const sy = ay - py0;
	const dx = bx - px1 - sx;
	const dy = by - py1 - sy;
	const lenSq = dx * dx + dy * dy;
	if (lenSq <= 0.0001) return sx * sx + sy * sy;
	let t = -(sx * dx + sy * dy) / lenSq;
	if (t < 0) t = 0;
	else if (t > 1) t = 1;
	const cx = sx + t * dx;
	const cy = sy + t * dy;
	return cx * cx + cy * cy;
}

export function markEnemyDamaged(
	enemy: EnemySlot,
	dmg: number,
	hitColor: string,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	isCrit = false
): void {
	if (!enemy.active || enemy.pendingKill || enemy.hp <= 0) return;
	enemy.hp -= dmg;
	enemy.flashTimer = 0.06;
	if (enemy.hp <= 0) {
		enemy.hp = 0;
		enemy.pendingKill = true;
		return;
	}
	if (isCrit) {
		ev.hitCrit = true;
		if ((enemy.popupCooldown ?? 0) <= 0 && dmg >= 10) {
			enemy.popupCooldown = 0.28;
			spawnFloatingText(
				pools,
				enemy.x + (rng() * 16 - 8),
				enemy.y - enemy.radius * 0.65,
				`${Math.round(dmg)}!`,
				'#e8cb80',
				0.9
			);
		}
	} else if (enemy.isElite) ev.hitShield = true;
	else ev.hitArmor = true;
	spawnBurst(pools, rng, enemy.x + (rng() * 20 - 10), enemy.y + (rng() * 20 - 10), hitColor, 2, 90);
}

export function triggerChainLightning(
	source: EnemySlot,
	baseDamage: number,
	rank: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): void {
	if (rank <= 0) return;
	const maxJumps = 1 + rank;
	const jumpDmg = baseDamage * (0.38 + rank * 0.15);
	chainVisitedScratch.length = 0;
	chainVisitedScratch.push(source.uid);
	let cx = source.x;
	let cy = source.y;
	ev.arcLightning = true;

	for (let j = 0; j < maxJumps; j += 1) {
		let nearest: EnemySlot | null = null;
		let bestDist = 185 * 185;
		for (let i = 0; i < pools.enemies.length; i += 1) {
			const cand = pools.enemies[i];
			if (!cand.active || cand.pendingKill || cand.hp <= 0) continue;
			if (chainVisitedScratch.indexOf(cand.uid) !== -1) continue;
			const d2 = distSq(cx, cy, cand.x, cand.y);
			if (d2 < bestDist) {
				bestDist = d2;
				nearest = cand;
			}
		}
		if (!nearest) break;
		chainVisitedScratch.push(nearest.uid);
		const arc = pools.acquire(pools.arcs);
		if (arc) {
			arc.x1 = cx;
			arc.y1 = cy;
			arc.x2 = nearest.x;
			arc.y2 = nearest.y;
			arc.life = 0.14;
			arc.maxLife = 0.14;
		}
		cx = nearest.x;
		cy = nearest.y;
		markEnemyDamaged(nearest, jumpDmg, '#e8cb80', pools, rng, ev, false);
	}
}

function hitBossTurret(
	boss: EnemySlot,
	t: TurretState,
	b: BulletSlot,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): boolean {
	if (t.hp <= 0) return false;
	const tid = -(t.id + 10);
	if (bulletAlreadyHit(b, tid)) return false;
	const tx = boss.x + t.ox;
	const ty = boss.y + t.oy;
	if (distSq(b.x, b.y, tx, ty) > (b.radius + t.radius) * (b.radius + t.radius)) return false;
	markBulletHit(b, tid);
	ev.shotsHit += 1;
	t.hp -= b.damage;
	t.flashTimer = 0.08;
	// Transfer 35% of turret hit damage to the main boss hull (clamped >= 1)
	boss.hp = Math.max(1, boss.hp - b.damage * 0.35);
	ev.hitCrit = true;
	spawnBurst(pools, rng, tx, ty, '#d66970', 4, 110);
	if (t.hp <= 0) {
		t.hp = 0;
		ev.bossTurretDestroy = true;
		addShake(ev, 11, 0.28);
		spawnShockwave(pools, tx, ty, 92, '#d49a4c', 0.35, 5);
		spawnBurst(pools, rng, tx, ty, '#d49a4c', 22, 210);
		spawnFloatingText(pools, tx, ty - 16, 'TURRET DOWN', '#d49a4c', 1.1);
		boss.hp = Math.max(1, boss.hp - boss.maxHp * 0.08);
		// Clear enemy bullets within 220px of the destroyed turret for a rewarding breathing window
		for (let k = 0; k < pools.enemyBullets.length; k += 1) {
			const eb = pools.enemyBullets[k];
			if (!eb.active) continue;
			if (distSq(eb.x, eb.y, tx, ty) <= 220 * 220) {
				spawnBurst(pools, rng, eb.x, eb.y, '#d49a4c', 2, 70);
				eb.active = false;
			}
		}
		const pSlot = pools.acquire(pools.pickups);
		if (pSlot) {
			pSlot.x = tx;
			pSlot.y = ty;
			pSlot.prevX = tx;
			pSlot.prevY = ty;
			pSlot.vx = 0;
			pSlot.vy = 20;
			pSlot.value = 0;
			pSlot.kind = 'powerup';
			pSlot.powerupId = 'overdrive';
			pSlot.life = 22;
		}
	}
	return true;
}

const statusScratch = {
	armorMeltStacks: 0,
	armorMeltTimer: 0,
	burnTimer: 0,
	burnDps: 0
};

export function stepPlayerBullets(
	pools: NebulaPools,
	player: PlayerState,
	boss: EnemySlot | null,
	dt: number,
	rng: () => number,
	ev: NebulaFrameEvents
): void {
	const chainRank = player.modules.chain;
	enemyGridScratch.rebuild(pools.enemies);
	for (let i = 0; i < pools.playerBullets.length; i += 1) {
		const b = pools.playerBullets[i];
		if (!b.active) continue;
		b.prevX = b.x;
		b.prevY = b.y;
		b.life -= dt;
		if (b.homing) steerHomingBullet(b, pools, dt, rng);
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		if (b.specialTag === 'sonic_eraser') {
			eraseEnemyBulletsInRadius(pools, rng, b.x, b.y, 26, '#62b38a');
		} else if (b.specialTag === 'gravity_well') {
			applyGravityPull(pools, b.x, b.y, 130, 85, dt);
		}

		if (
			b.life <= 0 ||
			b.y < -35 ||
			b.y > NEBULA_WORLD_H + 35 ||
			b.x < -35 ||
			b.x > NEBULA_WORLD_W + 35
		) {
			b.active = false;
			continue;
		}

		let consumed = false;
		const bossBlocked = Boolean(boss && boss.active && isBossInvulnerable(boss));
		if (boss && boss.active && !boss.pendingKill && !bossBlocked && boss.turretCount > 0) {
			if (hitBossTurret(boss, boss.turret0, b, pools, rng, ev)) {
				if (b.pierce > 0) b.pierce -= 1;
				else consumed = true;
			}
			if (!consumed && hitBossTurret(boss, boss.turret1, b, pools, rng, ev)) {
				if (b.pierce > 0) b.pierce -= 1;
				else consumed = true;
			}
		}

		if (!consumed) {
			enemyGridScratch.queryCircle(b.x, b.y, b.radius, (j) => {
				const e = pools.enemies[j];
				if (!e.active || e.pendingKill || bulletAlreadyHit(b, e.uid)) return false;
				if (e.isBoss && isBossInvulnerable(e)) return false;
				const limit = b.radius + e.radius;
				if (distSq(b.x, b.y, e.x, e.y) > limit * limit) return false;
				markBulletHit(b, e.uid);
				ev.shotsHit += 1;
				if (b.cryo > 0) {
					e.chillTimer = 2.4;
					e.chillFactor = Math.min(0.6, 0.28 + (b.cryo - 1) * 0.12);
				}
				statusScratch.armorMeltStacks = e.armorMeltStacks ?? 0;
				statusScratch.armorMeltTimer = e.armorMeltTimer ?? 0;
				statusScratch.burnTimer = e.burnTimer ?? 0;
				statusScratch.burnDps = e.burnDps ?? 0;
				if (b.specialTag === 'armor_melt') {
					const prevStacks = statusScratch.armorMeltStacks;
					applyArmorMelt(statusScratch);
					if (statusScratch.armorMeltStacks > prevStacks && (e.popupCooldown ?? 0) <= 0) {
						e.popupCooldown = 0.45;
						spawnFloatingText(pools, e.x, e.y - e.radius * 0.5, 'MELT', '#dfb062', 0.78);
					}
				}
				if (b.specialTag === 'burn_dot') applyIgniteBurn(statusScratch, b.damage * 0.35);
				e.armorMeltStacks = statusScratch.armorMeltStacks;
				e.armorMeltTimer = statusScratch.armorMeltTimer;
				e.burnTimer = statusScratch.burnTimer;
				e.burnDps = statusScratch.burnDps;
				const baseMitigated = applySentinelShieldMitigation(
					e.kind,
					b.damage * getArmorMeltMultiplier(statusScratch),
					b.pierce > 0
				);
				const executeMult =
					(player.executeBonus ?? 0) > 0 && e.hp / Math.max(1, e.maxHp) < 0.4
						? 1 + (player.executeBonus ?? 0)
						: 1;
				const rolledCrit = (player.critChance ?? 0) > 0 && rng() < (player.critChance ?? 0);
				const finalDmg = baseMitigated * executeMult * (rolledCrit ? 1.75 : 1);
				markEnemyDamaged(e, finalDmg, b.color, pools, rng, ev, rolledCrit || b.homing || e.isBoss);
				if (b.specialTag === 'tesla_chain') {
					triggerTeslaStormArc(e, b.damage, pools, rng, ev, (tgt, dmg, col) =>
						markEnemyDamaged(tgt, dmg, col, pools, rng, ev, false)
					);
				} else if (!b.homing && chainRank > 0) {
					triggerChainLightning(e, b.damage, chainRank, pools, rng, ev);
				}
				if (b.homing) {
					ev.missileImpact = true;
					spawnShockwave(pools, b.x, b.y, 38, '#d49a4c', 0.2, 2.5);
				}
				if (b.pierce > 0) {
					b.pierce -= 1;
					return false;
				}
				consumed = true;
				return true;
			});
		}
		if (consumed) b.active = false;
	}
}

function steerHomingBullet(b: BulletSlot, pools: NebulaPools, dt: number, rng: () => number): void {
	let target: EnemySlot | null = null;
	let best = Infinity;
	for (let i = 0; i < pools.enemies.length; i += 1) {
		const e = pools.enemies[i];
		if (!e.active || e.pendingKill || (e.isBoss && isBossInvulnerable(e))) continue;
		const d2 = distSq(b.x, b.y, e.x, e.y);
		if (d2 < best) {
			best = d2;
			target = e;
		}
	}
	if (target) {
		const desired = Math.atan2(target.y - b.y, target.x - b.x);
		const curr = Math.atan2(b.vy, b.vx);
		const diff = Math.atan2(Math.sin(desired - curr), Math.cos(desired - curr));
		const maxTurn = 7.2 * dt;
		const nextAng = curr + (diff < -maxTurn ? -maxTurn : diff > maxTurn ? maxTurn : diff);
		const spd = Math.hypot(b.vx, b.vy);
		b.vx = Math.cos(nextAng) * spd;
		b.vy = Math.sin(nextAng) * spd;
	}
	if (rng() < 0.6) {
		const pt = pools.acquire(pools.particles);
		if (pt) {
			pt.x = b.x;
			pt.y = b.y;
			pt.prevX = b.x;
			pt.prevY = b.y;
			pt.vx = rng() * 30 - 15;
			pt.vy = 20 + rng() * 40;
			pt.size = 2.2;
			pt.color = '#d49a4c';
			pt.life = 0.16;
			pt.maxLife = 0.16;
			pt.dragRate = 6;
		}
	}
}

export function stepEnemyBulletsAndBeams(
	pools: NebulaPools,
	player: PlayerState,
	boss: EnemySlot | null,
	stats: ComputedPlayerStats,
	dt: number,
	chronoMult: number,
	rng: () => number,
	ev: NebulaFrameEvents,
	onPlayerHit: (dmg: number) => void,
	onGraze: () => void,
	onParry?: () => void
): void {
	if (boss && boss.active && !boss.pendingKill) {
		for (let i = 0; i < pools.beams.length; i += 1) {
			const bm = pools.beams[i];
			if (!bm.active) continue;
			bm.prevAngle = bm.angle;
			if (bm.telegraph > 0) {
				bm.telegraph -= dt * chronoMult;
				if (bm.telegraph <= 0) ev.bossLaserBeam = true;
				continue;
			}
			bm.activeRemaining -= dt * chronoMult;
			bm.angle += bm.sweepSpeed * dt * chronoMult;
			const dx = Math.cos(bm.angle);
			const dy = Math.sin(bm.angle);
			const px = player.x - (boss.x + bm.ox);
			const py = player.y - (boss.y + bm.oy);
			const proj = px * dx + py * dy;
			if (proj > 0 && proj < 1200) {
				const perp = Math.abs(px * dy - py * dx);
				const beamHurtbox = PLAYER_HURTBOX_RADIUS * (player.hitboxScale ?? 1.0);
				if (perp < bm.width * 0.5 + beamHurtbox) {
					onPlayerHit(22);
				}
			}
			if (bm.activeRemaining <= 0) bm.active = false;
		}
	}

	const droneCount = Math.min(4, player.modules.drone + (player.bonusDrones ?? 0));
	for (let i = 0; i < pools.enemies.length; i += 1) {
		const e = pools.enemies[i];
		if (!e.active || e.pendingKill) continue;
		if ((e.popupCooldown ?? 0) > 0) e.popupCooldown = Math.max(0, (e.popupCooldown ?? 0) - dt);
		if ((e.armorMeltTimer ?? 0) > 0 || (e.burnTimer ?? 0) > 0) {
			statusScratch.armorMeltStacks = e.armorMeltStacks ?? 0;
			statusScratch.armorMeltTimer = e.armorMeltTimer ?? 0;
			statusScratch.burnTimer = e.burnTimer ?? 0;
			statusScratch.burnDps = e.burnDps ?? 0;
			stepEnemySpecialStatus(statusScratch, dt, (dmg) => {
				if (dmg > 0) {
					markEnemyDamaged(e, dmg, '#d98c5a', pools, rng, ev, false);
					if ((e.popupCooldown ?? 0) <= 0 && e.active && !e.pendingKill) {
						e.popupCooldown = 0.5;
						spawnFloatingText(pools, e.x, e.y - e.radius * 0.4, 'BURN', '#d98c5a', 0.75);
					}
				}
			});
			e.armorMeltStacks = statusScratch.armorMeltStacks;
			e.armorMeltTimer = statusScratch.armorMeltTimer;
			e.burnTimer = statusScratch.burnTimer;
			e.burnDps = statusScratch.burnDps;
		}
	}
	for (let i = 0; i < pools.enemyBullets.length; i += 1) {
		const b = pools.enemyBullets[i];
		if (!b.active) continue;
		b.prevX = b.x;
		b.prevY = b.y;
		b.life -= dt * chronoMult;
		b.x += b.vx * dt * chronoMult;
		b.y += b.vy * dt * chronoMult;

		if (
			b.life <= 0 ||
			b.y < -45 ||
			b.y > NEBULA_WORLD_H + 45 ||
			b.x < -45 ||
			b.x > NEBULA_WORLD_W + 45
		) {
			if (b.isMine && b.life <= 0) {
				ev.mineDetonate = true;
				spawnBurst(pools, rng, b.x, b.y, '#5fb4ad', 8, 120);
			}
			b.active = false;
			continue;
		}

		let blocked = false;
		for (let d = 0; d < droneCount; d += 1) {
			const ang = player.droneAngle + (d / droneCount) * Math.PI * 2;
			const limit = b.radius + 10;
			if (
				distSq(b.x, b.y, player.x + Math.cos(ang) * 48, player.y + Math.sin(ang) * 48) <=
				limit * limit
			) {
				spawnBurst(pools, rng, b.x, b.y, '#62b38a', 4, 85);
				b.active = false;
				blocked = true;
				break;
			}
		}
		if (blocked) continue;

		const scaledHurtR = PLAYER_HURTBOX_RADIUS * (player.hitboxScale ?? 1.0);
		if (player.dashActiveTimer > 0) {
			const parryLimit = b.radius + scaledHurtR + 22;
			if (
				sweptRelativeDistSq(
					b.prevX,
					b.prevY,
					b.x,
					b.y,
					player.prevX,
					player.prevY,
					player.x,
					player.y
				) <=
				parryLimit * parryLimit
			) {
				spawnBurst(pools, rng, b.x, b.y, '#a8dce0', 5, 130);
				b.active = false;
				onParry?.();
				continue;
			}
		}

		const hitLimit = b.radius + scaledHurtR;
		if (
			sweptRelativeDistSq(
				b.prevX,
				b.prevY,
				b.x,
				b.y,
				player.prevX,
				player.prevY,
				player.x,
				player.y
			) <=
			hitLimit * hitLimit
		) {
			if (b.isMine) ev.mineDetonate = true;
			b.active = false;
			onPlayerHit(b.damage);
			continue;
		}
		if (tryGrazeBullet(player, b, stats)) onGraze();
	}
}
