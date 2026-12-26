import { describe, expect, it } from 'vitest';
import { markEnemyDamaged, stepPlayerBullets } from '#lib/games/nebula-dash/game/combat.js';
import { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { BOSS_RUSH_SECTORS } from '#lib/games/nebula-dash/game/sectors.js';
import type { NebulaInputFrame } from '#lib/games/nebula-dash/game/types.js';
import {
	createDefaultNebulaSave,
	createNebulaScoreSubmission,
	mergeNebulaSaves,
	recordNebulaRun
} from '#lib/games/nebula-dash/progression/save.js';

function idleInput(): NebulaInputFrame {
	return {
		moveX: 0,
		moveY: 0,
		pointerActive: false,
		pointerTargetX: 0,
		pointerTargetY: 0,
		firing: false,
		autoFireTogglePressed: false,
		dashPressed: false,
		empPressed: false,
		swapShip: null,
		cycleShipDelta: 0
	};
}

describe('Nebula Dash Boss Rush mode', () => {
	it('chains vanguard -> citadel -> omega with Hangar breaks, resets cleanly from Hangar, and ends on victory', () => {
		expect(BOSS_RUSH_SECTORS.map((s) => s.boss?.id)).toEqual(['vanguard', 'citadel', 'omega']);
		expect(BOSS_RUSH_SECTORS.map((s) => s.backdropTier)).toEqual([2, 4, 6]);
		const sim = new NebulaSimulation();
		const input = idleInput();
		sim.autoFire = false;

		sim.startRun('ace', 'valkyrie', 42, true, true);
		expect(sim.bossRush).toBe(true);
		expect(sim.dailyMode).toBe(false);
		expect(sim.currentSector.boss?.id).toBe('vanguard');

		// Advance past boss-warning -> spawn-boss
		for (let i = 0; i < 120; i += 1) sim.step(input, 1 / 60);
		expect(sim.bossSlot?.bossId).toBe('vanguard');
		expect(sim.getSummary().bossRush).toBe(true);

		// Boss is invulnerable to player bullets while entering (y < targetY)
		if (sim.bossSlot) {
			const hpBefore = sim.bossSlot.hp;
			const pb = sim.pools.acquire(sim.pools.playerBullets);
			expect(pb).not.toBeNull();
			if (pb) {
				pb.x = sim.bossSlot.x;
				pb.y = sim.bossSlot.y;
				pb.prevX = pb.x;
				pb.prevY = pb.y;
				pb.vx = 0;
				pb.vy = 0;
				pb.radius = 20;
				pb.damage = 500;
				pb.life = 1;
				pb.pierce = 0;
				pb.homing = false;
				pb.lastHitA = -1;
				pb.lastHitB = -1;
				pb.lastHitC = -1;
				pb.lastHitD = -1;
			}
			stepPlayerBullets(sim.pools, sim.player, sim.bossSlot, 1 / 60, () => 0.5, sim.events);
			expect(sim.bossSlot.hp).toBe(hpBefore);
			sim.pools.clearPool(sim.pools.playerBullets);
		}

		// Kill Vanguard -> enters Hangar break
		if (sim.bossSlot) {
			markEnemyDamaged(sim.bossSlot, 99_999, '#fff', sim.pools, () => 0.5, sim.events);
		}
		for (let i = 0; i < 110; i += 1) {
			if (sim.phase === 'hangar') break;
			sim.step(input, 1 / 60);
		}
		expect(sim.phase).toBe('hangar');
		expect(sim.bossesDefeated).toBe(1);

		// Restart during Hangar break clears the old attempt completely
		sim.startRun('veteran', 'titan', 99, false, true);
		expect(sim.phase).toBe('playing');
		expect(sim.score).toBe(0);
		expect(sim.scrap).toBe(0);
		expect(sim.bossesDefeated).toBe(0);
		expect(sim.hangarDraftChoices).toEqual([]);
		expect(sim.sectorIndex).toBe(0);
		expect(sim.currentSector.boss?.id).toBe('vanguard');

		// Progress Vanguard -> Hangar -> Citadel -> Hangar -> Omega -> Victory
		for (const expectedBoss of ['vanguard', 'citadel', 'omega'] as const) {
			for (let i = 0; i < 180; i += 1) {
				if (sim.bossSlot) break;
				sim.step(input, 1 / 60);
			}
			expect(sim.bossSlot?.bossId).toBe(expectedBoss);
			if (sim.bossSlot) {
				sim.bossSlot.turret0.hp = 0;
				sim.bossSlot.turret1.hp = 0;
				markEnemyDamaged(sim.bossSlot, 99_999, '#fff', sim.pools, () => 0.5, sim.events);
			}
			for (let i = 0; i < 120; i += 1) {
				if (sim.phase === 'hangar' || sim.phase === 'victory') break;
				sim.step(input, 1 / 60);
			}
			if (expectedBoss !== 'omega') {
				expect(sim.phase).toBe('hangar');
				sim.launchNextSector();
			} else {
				expect(sim.phase).toBe('victory');
				expect(sim.bossesDefeated).toBe(3);
			}
		}
		// Endless mode stays disabled after Boss Rush victory
		sim.continueEndless();
		expect(sim.phase).toBe('victory');
	});

	it('isolates Boss Rush save records and emits 8-int replay payloads', () => {
		const base = createDefaultNebulaSave();
		const res = recordNebulaRun(base, {
			difficulty: 'ace',
			startShip: 'spectre',
			score: 36_000,
			sectorReached: 3,
			kills: 3,
			elitesDestroyed: 0,
			bossesDefeated: 3,
			maxCombo: 2.5,
			durationMs: 42_000,
			victory: true,
			bossRush: true
		});
		expect(res.save.records.ace.bestScore).toBe(0);
		expect(res.save.bossRushBestScore).toBe(36_000);
		expect(res.save.bossRushVictories).toBe(1);
		const merged = mergeNebulaSaves(res.save, base);
		expect(merged.bossRushBestScore).toBe(36_000);

		const sub = createNebulaScoreSubmission(
			{
				difficulty: 'ace',
				startShip: 'spectre',
				score: 36_000,
				sectorReached: 3,
				kills: 3,
				elitesDestroyed: 0,
				bossesDefeated: 3,
				maxCombo: 2.5,
				durationMs: 42_000,
				victory: true,
				bossRush: true
			},
			'tok-br'
		);
		expect(sub.boardKey).toBe('boss-rush');
		expect(sub.replay).toEqual([1, 2, 42_000, 3, 3, 3, 25, 1]);
		expect(sub.meta?.mode).toBe('boss-rush');
	});

	it('steps 3-phase boss sequentially P1 -> P2 -> P3 on burst damage and skips turret-dead stalls', () => {
		const sim = new NebulaSimulation();
		const input = idleInput();
		sim.autoFire = false;
		sim.startRun('ace', 'valkyrie', 77, false, true);
		// Skip straight to Omega (3-phase boss)
		sim.sectorIndex = 2;
		sim.currentSector = BOSS_RUSH_SECTORS[2];
		for (let i = 0; i < 120; i += 1) {
			if (sim.bossSlot) break;
			sim.step(input, 1 / 60);
		}
		const boss = sim.bossSlot;
		expect(boss?.bossId).toBe('omega');
		if (!boss) return;
		expect(boss.bossState).toBe('ENTERING');
		// Move boss to anchor and finish ENTERING -> ACTIVE
		boss.y = boss.targetY;
		sim.step(input, 1 / 60);
		expect(boss.bossState).toBe('ACTIVE');

		// Massive burst dropping HP straight to 20% must enter P2 first (NOT skip to P3!)
		boss.hp = boss.maxHp * 0.2;
		sim.step(input, 1 / 60);
		expect(boss.phaseNum).toBe(2);
		expect(boss.bossState).toBe('PHASE_TRANSITION');
		expect(boss.phaseTransitionTimer ?? 0).toBeGreaterThan(1.0);

		// Wait out P2 transition -> ACTIVE -> next tick sequentially advances to P3
		for (let i = 0; i < 75; i += 1) sim.step(input, 1 / 60);
		expect(boss.phaseNum).toBe(3);
		expect(boss.bossState).toBe('PHASE_TRANSITION');

		// Destroying both turrets must never deadlock boss firing
		boss.turret0.hp = 0;
		boss.turret1.hp = 0;
		boss.bossState = 'ACTIVE';
		boss.fireTimer = 0;
		sim.step(input, 1 / 60);
		expect(boss.patternIndex).toBeGreaterThan(0);
	});
});
