import {
	addFlash,
	addShake,
	spawnBurst,
	spawnFloatingText,
	spawnShockwave
} from '#lib/games/nebula-dash/game/abilities.js';
import { cancelEnemyBulletsForBoss } from '#lib/games/nebula-dash/game/bosses.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import { spawnEnemyDrops, type DropPacerState } from '#lib/games/nebula-dash/game/pickups-fx.js';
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
	preferCombatPowerup = false,
	pacer?: DropPacerState
): KillOutcome {
	const gainedScore = Math.round(e.score * combo);
	spawnEnemyDrops(pools, e, stats.scrapMultiplier, rng, preferCombatPowerup, pacer);

	if (e.isBoss) {
		e.bossState = 'DEFEATED';
		pools.clearPool(pools.beams);
		const cancelled = cancelEnemyBulletsForBoss(pools, rng, e.color);
		ev.bossDefeat = true;
		ev.hitStop = 0.16;
		addShake(ev, 22, 0.72);
		addFlash(ev, 0.38, '#d49a4c');
		spawnShockwave(pools, e.x, e.y, 310, '#d49a4c', 0.65, 8);
		spawnBurst(pools, rng, e.x, e.y, e.color, 55, 310);
		spawnFloatingText(pools, e.x, e.y - 24, `+${gainedScore + cancelled * 25}`, '#d49a4c', 1.35);
		return { gainedScore: gainedScore + cancelled * 25, wasBoss: true, wasElite: e.isElite };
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

	if (!e.isBoss && (stats.deathAoeRatio ?? 0) > 0) {
		const splashDmg = e.maxHp * (stats.deathAoeRatio ?? 0);
		const rSq = 115 * 115;
		for (let i = 0; i < pools.enemies.length; i += 1) {
			const other = pools.enemies[i];
			if (!other.active || other.pendingKill || other === e) continue;
			const dx = other.x - e.x;
			const dy = other.y - e.y;
			if (dx * dx + dy * dy <= rSq) {
				other.hp = Math.max(0, other.hp - splashDmg);
				other.flashTimer = 0.06;
				if (other.hp <= 0) other.pendingKill = true;
			}
		}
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
	if ((p.phaseDodge ?? 0) > 0 && rng() < (p.phaseDodge ?? 0)) {
		p.invulnTimer = 0.45;
		spawnFloatingText(pools, p.x, p.y - 22, 'PHASE!', '#9adaca', 0.92);
		spawnBurst(pools, rng, p.x, p.y, '#9adaca', 8, 120);
		return false;
	}
	const amount = p.powerups.shield > 0 ? rawAmount * 0.45 : rawAmount;
	p.shieldRegenDelay = 3.0;
	p.invulnTimer = 0.45;
	if (p.shield > 0) {
		const absorbed = Math.min(p.shield, amount);
		p.shield -= absorbed;
		const rem = amount - absorbed;
		if (p.shield <= 0) {
			p.shield = 0;
			ev.shieldBreak = true;
			addShake(ev, 8.5, 0.22);
			addFlash(ev, 0.2, '#7caae0');
			spawnShockwave(pools, p.x, p.y, 110, '#7caae0', 0.34, 5);
			spawnBurst(pools, rng, p.x, p.y, '#7caae0', 22, 220);
			spawnFloatingText(pools, p.x, p.y - 30, 'SHIELD DOWN', '#7caae0', 1.05);
		} else {
			ev.playerShieldHit = true;
			addShake(ev, 5, 0.15);
			spawnShockwave(pools, p.x, p.y, 54, '#68c3c9', 0.22, 3);
		}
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

export interface SweepMetrics {
	kills: number;
	elitesDestroyed: number;
	bossesDefeated: number;
	score: number;
	combo: number;
	maxCombo: number;
	comboTimer: number;
	lastComboMilestone: number;
	bossCleared: boolean;
}

export function createSweepScratch(): SweepMetrics {
	return {
		kills: 0,
		elitesDestroyed: 0,
		bossesDefeated: 0,
		score: 0,
		combo: 1,
		maxCombo: 1,
		comboTimer: 0,
		lastComboMilestone: 1,
		bossCleared: false
	};
}

export function sweepKilledEnemiesInPools(
	pools: NebulaPools,
	player: PlayerState,
	stats: ComputedPlayerStats,
	rng: () => number,
	ev: NebulaFrameEvents,
	state: SweepMetrics,
	pacer?: DropPacerState
): void {
	state.bossCleared = false;
	for (let i = 0; i < pools.enemies.length; i += 1) {
		const e = pools.enemies[i];
		if (!e.active || !e.pendingKill) continue;
		e.active = false;
		e.pendingKill = false;
		state.kills += 1;
		if (e.isElite) state.elitesDestroyed += 1;
		state.combo = Math.min(5.0, Math.round((state.combo + 0.1) * 100) / 100);
		if (state.combo > state.maxCombo) state.maxCombo = state.combo;
		state.comboTimer = 3.2;
		const milestone = Math.floor(state.combo / 2) * 2;
		if (milestone >= 2 && milestone > state.lastComboMilestone) {
			state.lastComboMilestone = milestone;
			ev.comboMilestone = true;
		}
		const empGain = (e.isBoss ? 60 : e.isElite ? 14 : 7) * stats.empChargeMultiplier;
		player.empCharge = Math.min(100, player.empCharge + empGain);
		if (pacer) pacer.kills = state.kills;
		const out = resolveEnemyDeath(
			e,
			state.combo,
			pools,
			stats,
			rng,
			ev,
			player.hull >= player.maxHull * 0.9,
			pacer
		);
		state.score += out.gainedScore;
		if (out.wasBoss) {
			state.bossesDefeated += 1;
			state.bossCleared = true;
		}
	}
}

export function collectRemainingScrapPickups(pools: NebulaPools): {
	readonly scrap: number;
	readonly score: number;
} {
	let scrap = 0;
	for (let i = 0; i < pools.pickups.length; i += 1) {
		const o = pools.pickups[i];
		if (!o.active || o.kind !== 'scrap') continue;
		// End-of-sector auto-vacuum awards 50% Salvage Alloy value and 0 score bonus.
		scrap += Math.max(1, Math.floor(o.value * 0.5));
		o.active = false;
	}
	return { scrap, score: 0 };
}
