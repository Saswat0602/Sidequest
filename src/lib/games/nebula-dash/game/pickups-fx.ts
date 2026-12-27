import { POWERUP_ORDER } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_H,
	type ComputedPlayerStats,
	type EnemySlot,
	type PlayerState,
	type PowerupId
} from '#lib/games/nebula-dash/game/types.js';

function expLerp(current: number, target: number, rate: number, dt: number): number {
	return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function distSq(x1: number, y1: number, x2: number, y2: number): number {
	const dx = x2 - x1;
	const dy = y2 - y1;
	return dx * dx + dy * dy;
}

export function stepPickupsAndFx(
	pools: NebulaPools,
	player: PlayerState,
	stats: ComputedPlayerStats,
	dt: number,
	onCollectPowerup: (id: PowerupId) => void,
	onCollectScrap: (val: number) => void,
	onCollectCrystal?: () => void,
	onCollectBonusPickup?: (kind: 'weapon' | 'nuke' | 'magnet' | 'spread' | 'missile') => void
): void {
	const pullR2 = stats.magnetRadius * stats.magnetRadius;
	const pwrR2 = stats.magnetRadius * 1.15 * (stats.magnetRadius * 1.15);
	for (let i = 0; i < pools.pickups.length; i += 1) {
		const o = pools.pickups[i];
		if (!o.active) continue;
		o.prevX = o.x;
		o.prevY = o.y;
		o.life -= dt;
		if (o.life <= 0) {
			o.active = false;
			continue;
		}
		o.vx *= Math.exp(-3.6 * dt);
		o.vy = expLerp(o.vy, o.kind === 'powerup' ? 68 : o.kind === 'crystal' ? 78 : 82, 2.2, dt);
		const d2 = distSq(o.x, o.y, player.x, player.y);
		if (d2 < (o.kind === 'powerup' ? pwrR2 : pullR2)) {
			const ang = Math.atan2(player.y - o.y, player.x - o.x);
			o.vx = Math.cos(ang) * 520;
			o.vy = Math.sin(ang) * 520;
		}
		o.x += o.vx * dt;
		o.y += o.vy * dt;
		if (d2 < 900) {
			if (o.kind === 'powerup') onCollectPowerup(o.powerupId);
			else if (o.kind === 'crystal') onCollectCrystal?.();
			else if (
				o.kind === 'weapon' ||
				o.kind === 'nuke' ||
				o.kind === 'magnet' ||
				o.kind === 'spread' ||
				o.kind === 'missile'
			)
				onCollectBonusPickup?.(o.kind);
			else onCollectScrap(o.value);
			o.active = false;
			continue;
		}
		if (o.y > NEBULA_WORLD_H + 40) o.active = false;
	}

	stepVisualPools(pools, dt);
}

function stepVisualPools(pools: NebulaPools, dt: number): void {
	for (let i = 0; i < pools.particles.length; i += 1) {
		const pt = pools.particles[i];
		if (!pt.active) continue;
		pt.prevX = pt.x;
		pt.prevY = pt.y;
		pt.life -= dt;
		if (pt.life <= 0) {
			pt.active = false;
			continue;
		}
		const drag = Math.exp(-pt.dragRate * dt);
		pt.vx *= drag;
		pt.vy *= drag;
		pt.x += pt.vx * dt;
		pt.y += pt.vy * dt;
	}
	for (let i = 0; i < pools.shockwaves.length; i += 1) {
		const sw = pools.shockwaves[i];
		if (!sw.active) continue;
		sw.prevRadius = sw.radius;
		sw.life -= dt;
		if (sw.life <= 0) {
			sw.active = false;
			continue;
		}
		const t = 1 - sw.life / Math.max(0.01, sw.maxLife);
		sw.radius = 8 + (sw.maxRadius - 8) * (1 - Math.pow(1 - t, 3));
	}
	for (let i = 0; i < pools.floatingTexts.length; i += 1) {
		const ft = pools.floatingTexts[i];
		if (!ft.active) continue;
		ft.prevY = ft.y;
		ft.life -= dt;
		if (ft.life <= 0) {
			ft.active = false;
			continue;
		}
		ft.y += ft.vy * dt;
	}
	for (let i = 0; i < pools.arcs.length; i += 1) {
		const arc = pools.arcs[i];
		if (!arc.active) continue;
		arc.life -= dt;
		if (arc.life <= 0) arc.active = false;
	}
	for (let i = 0; i < pools.afterimages.length; i += 1) {
		const img = pools.afterimages[i];
		if (!img.active) continue;
		img.alpha -= dt * 3.5;
		if (img.alpha <= 0) img.active = false;
	}
}

export const POWERUP_GRACE_SEC = 18;
export const POWERUP_GRACE_KILLS = 10;
export const POWERUP_DROP_COOLDOWN_S1 = 14;
export const POWERUP_DROP_COOLDOWN_LATER = 10;
export const PERMANENT_DROP_UNLOCK_SEC = 40;

export interface DropPacerState {
	elapsedRunSec: number;
	kills: number;
	sectorIndex: number;
	waveIndex: number;
	powerupCooldown: number;
}

export function createDropPacer(): DropPacerState {
	return {
		elapsedRunSec: 0,
		kills: 0,
		sectorIndex: 0,
		waveIndex: 0,
		powerupCooldown: 0
	};
}

function isHeavyEnemyKind(kind: EnemySlot['kind']): boolean {
	return kind === 'gunship' || kind === 'carrier' || kind === 'sentinel' || kind === 'minelayer';
}

export function spawnEnemyDrops(
	pools: NebulaPools,
	enemy: EnemySlot,
	scrapMultiplier: number,
	rng: () => number,
	preferCombatPowerup = false,
	pacer?: DropPacerState
): void {
	const totalScrap = Math.max(1, Math.round(enemy.scrap * scrapMultiplier));
	const orbCount = enemy.isBoss ? 22 : Math.min(6, Math.max(1, Math.round(totalScrap / 4)));
	const perOrb = Math.max(1, Math.round(totalScrap / orbCount));
	for (let i = 0; i < orbCount; i += 1) {
		const o = pools.acquire(pools.pickups);
		if (!o) break;
		const ang = rng() * Math.PI * 2;
		const spd = 40 + rng() * 80;
		o.x = enemy.x;
		o.y = enemy.y;
		o.prevX = o.x;
		o.prevY = o.y;
		o.vx = Math.cos(ang) * spd;
		o.vy = Math.sin(ang) * spd;
		o.value = perOrb;
		o.kind = 'scrap';
		o.powerupId = 'overdrive';
		o.life = 17;
	}
	// Physical Aether Shards drift down with 14s decay and require active collection.
	const crystalChance = enemy.isBoss
		? 1.0
		: enemy.isElite
			? 0.55
			: enemy.kind === 'gunship' || enemy.kind === 'carrier'
				? 0.28
				: 0.12;
	if (rng() < crystalChance) {
		const count = enemy.isBoss ? 4 + Math.floor(rng() * 3) : 1;
		for (let c = 0; c < count; c += 1) {
			const cr = pools.acquire(pools.pickups);
			if (!cr) break;
			const ang = rng() * Math.PI * 2;
			cr.x = enemy.x;
			cr.y = enemy.y;
			cr.prevX = cr.x;
			cr.prevY = cr.y;
			cr.vx = Math.cos(ang) * 58;
			cr.vy = Math.sin(ang) * 58;
			cr.value = 1;
			cr.kind = 'crystal';
			cr.powerupId = 'overdrive';
			cr.life = 14;
		}
	}
	if (enemy.isBoss) return;
	if (pacer) {
		if (pacer.powerupCooldown > 0) return;
		const inOpeningGrace =
			pacer.sectorIndex === 0 &&
			pacer.waveIndex === 0 &&
			(pacer.elapsedRunSec < POWERUP_GRACE_SEC || pacer.kills < POWERUP_GRACE_KILLS);
		if (inOpeningGrace) return;
	}
	const chance = enemy.isElite ? 0.28 : isHeavyEnemyKind(enemy.kind) ? 0.13 : 0.022;
	if (rng() >= chance) return;

	const pSlot = pools.acquire(pools.pickups);
	if (!pSlot) return;
	if (pacer) {
		pacer.powerupCooldown =
			pacer.sectorIndex === 0 ? POWERUP_DROP_COOLDOWN_S1 : POWERUP_DROP_COOLDOWN_LATER;
	}
	const ang = rng() * Math.PI * 2;
	pSlot.x = enemy.x;
	pSlot.y = enemy.y;
	pSlot.prevX = pSlot.x;
	pSlot.prevY = pSlot.y;
	pSlot.vx = Math.cos(ang) * 45;
	pSlot.vy = Math.sin(ang) * 45;
	pSlot.value = 0;
	const allowPermanent =
		!pacer ||
		pacer.sectorIndex > 0 ||
		pacer.waveIndex >= 2 ||
		pacer.elapsedRunSec >= PERMANENT_DROP_UNLOCK_SEC;
	const bonusRoll = rng();
	if (allowPermanent && bonusRoll < 0.1) {
		pSlot.kind = 'weapon';
	} else if (allowPermanent && bonusRoll < 0.15) {
		pSlot.kind = 'nuke';
	} else if (allowPermanent && bonusRoll < 0.24) {
		pSlot.kind = 'spread';
	} else if (allowPermanent && bonusRoll < 0.32) {
		pSlot.kind = 'missile';
	} else if (bonusRoll < 0.4) {
		pSlot.kind = 'magnet';
	} else {
		pSlot.kind = 'powerup';
		let chosenPu = POWERUP_ORDER[Math.floor(rng() * POWERUP_ORDER.length)];
		if (chosenPu === 'repair' && preferCombatPowerup) {
			chosenPu = 'overdrive';
		}
		pSlot.powerupId = chosenPu;
	}
	pSlot.life = 22;
}
