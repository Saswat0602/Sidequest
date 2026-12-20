import {
	addFlash,
	addShake,
	spawnBurst,
	spawnFloatingText,
	spawnShockwave
} from '#lib/games/nebula-dash/game/abilities.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import { spawnEnemyDrops } from '#lib/games/nebula-dash/game/pickups-fx.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import type {
	ComputedPlayerStats,
	EnemySlot,
	PlayerState
} from '#lib/games/nebula-dash/game/types.js';

export interface KillOutcome {
	readonly gainedScore: number;
	readonly wasBoss: boolean;
	readonly wasElite: boolean;
}

export function resolveEnemyDeath(
	e: EnemySlot,
	combo: number,
	pools: NebulaPools,
	stats: ComputedPlayerStats,
	rng: () => number,
	ev: NebulaFrameEvents,
	preferCombatPowerup = false
): KillOutcome {
	const gainedScore = Math.round(e.score * combo);
	spawnEnemyDrops(pools, e, stats.scrapMultiplier, rng, preferCombatPowerup);

	if (e.isBoss) {
		pools.clearPool(pools.beams);
		ev.bossDefeat = true;
		ev.hitStop = 0.075;
		addShake(ev, 20, 0.65);
		addFlash(ev, 0.36, '#d49a4c');
		spawnShockwave(pools, e.x, e.y, 310, '#d49a4c', 0.65, 8);
		spawnBurst(pools, rng, e.x, e.y, e.color, 55, 310);
		spawnFloatingText(pools, e.x, e.y - 24, `+${gainedScore}`, '#d49a4c', 1.35);
	} else if (e.isElite || e.kind === 'gunship' || e.kind === 'carrier') {
		ev.explosionElite = e.isElite;
		ev.explosionMedium = !e.isElite;
		if (e.isElite || e.kind === 'carrier') ev.hitStop = 0.03;
		addShake(ev, 7.5, 0.16);
		spawnShockwave(pools, e.x, e.y, e.radius * 2.6, e.color, 0.26, 3);
		spawnBurst(pools, rng, e.x, e.y, e.color, 18, 175);
		spawnFloatingText(
			pools,
			e.x,
			e.y - 10,
			`+${gainedScore}`,
			e.isElite ? '#d49a4c' : '#f4f4f1',
			e.isElite ? 1.1 : 0.95
		);
	} else {
		ev.explosionSmall = true;
		addShake(ev, 3.2, 0.12);
		spawnShockwave(pools, e.x, e.y, e.radius * 2.4, e.color, 0.22, 2.5);
		spawnBurst(pools, rng, e.x, e.y, e.color, 12, 145);
		spawnFloatingText(pools, e.x, e.y - 10, `+${gainedScore}`, '#f4f4f1', 0.9);
	}

	return { gainedScore, wasBoss: e.isBoss, wasElite: e.isElite };
}

export function applyPlayerDamage(
	p: PlayerState,
	rawAmount: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): boolean {
	const amount = p.powerups.shield > 0 ? rawAmount * 0.45 : rawAmount;
	p.shieldRegenDelay = 3.0;
	p.invulnTimer = 0.45;
	if (p.shield > 0) {
		const absorbed = Math.min(p.shield, amount);
		p.shield -= absorbed;
		const rem = amount - absorbed;
		ev.playerShieldHit = true;
		addShake(ev, 5, 0.15);
		spawnShockwave(pools, p.x, p.y, 54, '#68c3c9', 0.22, 3);
		if (rem > 0) p.hull -= rem;
	} else {
		p.hull -= amount;
		ev.playerHullHit = true;
		ev.hitStop = 0.04;
		addShake(ev, 11, 0.26);
		addFlash(ev, 0.28, '#e05a55');
		spawnBurst(pools, rng, p.x, p.y, '#e05a55', 16, 185);
	}
	if (p.hull <= 0) {
		p.hull = 0;
		ev.gameOver = true;
		spawnBurst(pools, rng, p.x, p.y, '#68c3c9', 36, 240);
		return true;
	}
	return false;
}
