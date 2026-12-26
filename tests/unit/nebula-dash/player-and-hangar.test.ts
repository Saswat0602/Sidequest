import { describe, expect, it } from 'vitest';
import {
	PLAYER_HURTBOX_RADIUS,
	stepEnemyBulletsAndBeams
} from '#lib/games/nebula-dash/game/combat.js';
import {
	activatePowerup,
	triggerEmpNova,
	triggerPhaseDash,
	tryGrazeBullet
} from '#lib/games/nebula-dash/game/abilities.js';
import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import { createEmptyFrameEvents, resetFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import {
	getShopUpgradeCost,
	purchaseShopUpgrade,
	rollHangarDraftChoices
} from '#lib/games/nebula-dash/game/hangar.js';
import {
	computePlayerStats,
	createFreshPlayer,
	createStatsScratch,
	stepPlayerKinematics,
	swapPlayerFighter
} from '#lib/games/nebula-dash/game/player.js';
import { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	createMulberry32,
	NEBULA_WORLD_W,
	type NebulaInputFrame
} from '#lib/games/nebula-dash/game/types.js';

function emptyInput(): NebulaInputFrame {
	return {
		moveX: 0,
		moveY: 0,
		pointerActive: false,
		pointerTargetX: NEBULA_WORLD_W * 0.5,
		pointerTargetY: 600,
		firing: false,
		autoFireTogglePressed: false,
		dashPressed: false,
		empPressed: false,
		swapShip: null,
		cycleShipDelta: 0
	};
}

describe('Nebula Dash player kinematics, abilities, graze, and hangar', () => {
	it('clamps pointer pursuit speed so quick flicks cannot teleport across bullets', () => {
		const p = createFreshPlayer('valkyrie');
		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const stats = createStatsScratch();
		computePlayerStats(p, DIFFICULTIES.ace, stats);
		const rng = createMulberry32(7);
		const input = emptyInput();
		input.pointerActive = true;
		input.pointerTargetX = 40;
		input.pointerTargetY = 120;

		stepPlayerKinematics(p, input, stats, 1 / 60, rng, pools, ev);
		const moved = Math.hypot(p.x - p.prevX, p.y - p.prevY);
		expect(moved).toBeLessThanOrEqual(36);
		expect(moved).toBeGreaterThan(30);
		expect(p.x).toBeLessThan(p.prevX);
		expect(p.y).toBeLessThan(p.prevY);
	});

	it('catches fast pointer sweeps via swept bullet collision without tunneling', () => {
		const p = createFreshPlayer('valkyrie');
		p.prevX = 200;
		p.prevY = 500;
		p.x = 500;
		p.y = 500;
		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const stats = createStatsScratch();
		computePlayerStats(p, DIFFICULTIES.ace, stats);
		const eb = pools.acquire(pools.enemyBullets);
		expect(eb).not.toBeNull();
		if (eb) {
			eb.prevX = 350;
			eb.prevY = 496;
			eb.x = 350;
			eb.y = 504;
			eb.vx = 0;
			eb.vy = 480;
			eb.radius = 5;
			eb.damage = 12;
			eb.life = 2;
		}
		let hitDmg = 0;
		stepEnemyBulletsAndBeams(
			pools,
			p,
			null,
			stats,
			1 / 60,
			1,
			createMulberry32(3),
			ev,
			(dmg) => {
				hitDmg += dmg;
			},
			() => {}
		);
		expect(hitDmg).toBe(12);
		expect(pools.countActive(pools.enemyBullets)).toBe(0);
	});

	it('uses a forgiving cockpit hurtbox core (~27.6% of ship width)', () => {
		expect(PLAYER_HURTBOX_RADIUS).toBe(8);
		const p = createFreshPlayer('valkyrie');
		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const stats = createStatsScratch();
		computePlayerStats(p, DIFFICULTIES.ace, stats);
		const nearMiss = pools.acquire(pools.enemyBullets);
		expect(nearMiss).not.toBeNull();
		if (nearMiss) {
			nearMiss.prevX = p.x + 12;
			nearMiss.prevY = p.y;
			nearMiss.x = p.x + 12;
			nearMiss.y = p.y;
			nearMiss.vx = 0;
			nearMiss.vy = 0;
			nearMiss.radius = 2;
			nearMiss.damage = 10;
			nearMiss.life = 2;
		}
		let hitDmg = 0;
		stepEnemyBulletsAndBeams(
			pools,
			p,
			null,
			stats,
			1 / 60,
			1,
			createMulberry32(5),
			ev,
			(dmg) => {
				hitDmg += dmg;
			},
			() => {}
		);
		expect(hitDmg).toBe(0);
	});

	it('parries and erases enemy bullets passed through during Hyper-Dash', () => {
		const p = createFreshPlayer('valkyrie');
		p.dashActiveTimer = 0.14;
		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const stats = createStatsScratch();
		computePlayerStats(p, DIFFICULTIES.ace, stats);
		const eb = pools.acquire(pools.enemyBullets);
		expect(eb).not.toBeNull();
		if (eb) {
			eb.prevX = p.x + 18;
			eb.prevY = p.y;
			eb.x = p.x + 18;
			eb.y = p.y;
			eb.radius = 5;
			eb.damage = 14;
			eb.life = 2;
		}
		let hits = 0;
		let parries = 0;
		stepEnemyBulletsAndBeams(
			pools,
			p,
			null,
			stats,
			1 / 60,
			1,
			createMulberry32(9),
			ev,
			() => {
				hits += 1;
			},
			() => {},
			() => {
				parries += 1;
			}
		);
		expect(hits).toBe(0);
		expect(parries).toBe(1);
		expect(pools.countActive(pools.enemyBullets)).toBe(0);
	});

	it('preserves hull/shield ratios on fighter hot-swap and respects swap cooldown', () => {
		const p = createFreshPlayer('valkyrie');
		p.hull = 50;
		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const rng = createMulberry32(11);

		expect(swapPlayerFighter(p, 'titan', pools, rng, ev)).toBe(true);
		expect(p.shipId).toBe('titan');
		expect(p.maxHull).toBe(145);
		expect(p.hull).toBe(73);
		expect(ev.shipSwapped).toBe(true);
		expect(swapPlayerFighter(p, 'spectre', pools, rng, ev)).toBe(false);
	});

	it('triggers Phase Dash, EMP Nova bullet clearing, Overclock, powerups, and Graze once per bullet', () => {
		const p = createFreshPlayer('spectre');
		p.modules.dashnova = 1;
		p.modules.overclock = 1;
		const pools = new NebulaPools();
		const ev = createEmptyFrameEvents();
		const stats = createStatsScratch();
		computePlayerStats(p, DIFFICULTIES.veteran, stats);
		const rng = createMulberry32(19);
		const input = emptyInput();

		const eb = pools.acquire(pools.enemyBullets);
		expect(eb).not.toBeNull();
		if (eb) {
			eb.x = p.x + 28;
			eb.y = p.y;
			eb.radius = 5;
			eb.grazed = false;
			p.empCharge = 50;
			expect(tryGrazeBullet(p, eb, stats)).toBe(true);
			expect(tryGrazeBullet(p, eb, stats)).toBe(false);
			expect(p.empCharge).toBeGreaterThan(50);
		}

		p.empCharge = 100;
		expect(triggerEmpNova(p, stats, pools, rng, ev, () => {})).toBe(true);
		expect(ev.empNova).toBe(true);
		expect(ev.overdriveActivated).toBe(true);
		expect(pools.countActive(pools.enemyBullets)).toBe(0);

		resetFrameEvents(ev);
		expect(triggerPhaseDash(p, input, stats, pools, rng, ev, () => {})).toBe(true);
		expect(ev.phaseDash).toBe(true);
		expect(ev.phaseShockwave).toBe(true);

		activatePowerup(p, 'repair', pools, rng, ev);
		expect(ev.powerupPicked).toBe('repair');
		expect(p.empCharge).toBe(35);
	});

	it('drafts deterministic Hangar modules and validates Scrap upgrade purchases', () => {
		const p = createFreshPlayer('valkyrie');
		const a = rollHangarDraftChoices(p, createMulberry32(123));
		const b = rollHangarDraftChoices(p, createMulberry32(123));
		expect(a).toEqual(b);
		expect(a.length).toBe(3);

		const repairFail = purchaseShopUpgrade(p, 'repair', 200);
		expect(repairFail.purchased).toBe(false);

		const dmgCost = getShopUpgradeCost('damage', 0);
		const dmgOk = purchaseShopUpgrade(p, 'damage', dmgCost + 10);
		expect(dmgOk.purchased).toBe(true);
		expect(dmgOk.remainingScrap).toBe(10);
		expect(p.shopLevels.damage).toBe(1);
	});
});
