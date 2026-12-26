import { describe, expect, it } from 'vitest';
import {
	DIFFICULTIES,
	DIFFICULTY_ORDER,
	ENEMY_ARCHETYPES,
	MODULE_ORDER,
	MODULES,
	POWERUP_ORDER,
	POWERUPS,
	SHIP_CLASSES,
	SHIP_ORDER,
	SHOP_UPGRADE_ORDER,
	SHOP_UPGRADES
} from '#lib/games/nebula-dash/game/catalog.js';
import {
	bulletAlreadyHit,
	ENEMY_BULLET_CAP,
	ENEMY_CAP,
	markBulletHit,
	NebulaPools,
	PLAYER_BULLET_CAP
} from '#lib/games/nebula-dash/game/pools.js';
import {
	buildSectorSpec,
	CAMPAIGN_SECTOR_COUNT,
	CAMPAIGN_SECTORS
} from '#lib/games/nebula-dash/game/sectors.js';
import { buildScriptedWaveQueue } from '#lib/games/nebula-dash/game/stage-scripts.js';
import {
	NebulaGhostRecorder,
	sampleGhostAtTime
} from '#lib/games/nebula-dash/progression/replay-ghost.js';
import {
	createMulberry32,
	NEBULA_WORLD_H,
	NEBULA_WORLD_W
} from '#lib/games/nebula-dash/game/types.js';

describe('Nebula Dash config, sectors, PRNG, and object pools', () => {
	it('defines balanced canonical ships, difficulties, powerups, modules, and upgrades', () => {
		expect(NEBULA_WORLD_W).toBe(760);
		expect(NEBULA_WORLD_H).toBe(920);
		expect(SHIP_ORDER).toEqual(['valkyrie', 'titan', 'spectre']);
		expect(DIFFICULTY_ORDER).toEqual(['veteran', 'ace', 'nightmare']);
		expect(POWERUP_ORDER.length).toBe(6);
		expect(MODULE_ORDER.length).toBe(9);
		expect(SHOP_UPGRADE_ORDER.length).toBe(7);

		for (const id of SHIP_ORDER) {
			const ship = SHIP_CLASSES[id];
			expect(ship.hullBase).toBeGreaterThan(0);
			expect(ship.shieldBase).toBeGreaterThan(0);
			expect(ship.speedMult).toBeGreaterThan(0.5);
		}
		expect(DIFFICULTIES.veteran.rewardMult).toBeLessThan(DIFFICULTIES.ace.rewardMult);
		expect(DIFFICULTIES.ace.rewardMult).toBeLessThan(DIFFICULTIES.nightmare.rewardMult);

		for (const id of POWERUP_ORDER) expect(POWERUPS[id].duration).toBeGreaterThanOrEqual(0);
		for (const id of MODULE_ORDER) expect(MODULES[id].maxRank).toBeGreaterThanOrEqual(3);
		for (const id of SHOP_UPGRADE_ORDER) expect(SHOP_UPGRADES[id].baseCost).toBeGreaterThan(0);
		for (const spec of Object.values(ENEMY_ARCHETYPES)) {
			expect(spec.hp).toBeGreaterThan(0);
			expect(spec.radius).toBeGreaterThan(0);
		}
	});

	it('defines 6 escalating campaign sectors and endless scaling beyond Sector 6', () => {
		expect(CAMPAIGN_SECTORS.length).toBe(CAMPAIGN_SECTOR_COUNT);
		expect(CAMPAIGN_SECTORS[1].boss?.id).toBe('vanguard');
		expect(CAMPAIGN_SECTORS[3].boss?.id).toBe('citadel');
		expect(CAMPAIGN_SECTORS[5].boss?.id).toBe('omega');
		expect(CAMPAIGN_SECTORS[5].boss?.phases).toBe(3);
		expect(CAMPAIGN_SECTORS[5].boss?.hasTurrets).toBe(true);

		const s7 = buildSectorSpec(6);
		const s8 = buildSectorSpec(7);
		expect(s7.num).toBe(7);
		expect(s7.boss).toBeNull();
		expect(s8.num).toBe(8);
		expect(s8.boss?.id).toBe('omega');
		expect(s8.boss?.hp ?? 0).toBeGreaterThan(CAMPAIGN_SECTORS[5].boss?.hp ?? 0);
	});

	it('keeps deterministic PRNG output repeatable and pools bounded without heap churn', () => {
		const a = createMulberry32(42);
		const b = createMulberry32(42);
		for (let i = 0; i < 16; i += 1) {
			expect(a()).toBe(b());
		}

		const pools = new NebulaPools();
		expect(pools.playerBullets.length).toBe(PLAYER_BULLET_CAP);
		expect(pools.enemyBullets.length).toBe(ENEMY_BULLET_CAP);
		expect(pools.enemies.length).toBe(ENEMY_CAP);

		const bullet = pools.acquire(pools.playerBullets);
		expect(bullet).not.toBeNull();
		if (bullet) {
			bullet.lastHitA = -1;
			bullet.lastHitB = -1;
			bullet.lastHitC = -1;
			bullet.lastHitD = -1;
			expect(bulletAlreadyHit(bullet, 12)).toBe(false);
			markBulletHit(bullet, 12);
			expect(bulletAlreadyHit(bullet, 12)).toBe(true);
		}
		expect(pools.countActive(pools.playerBullets)).toBe(1);
		pools.clearAll();
		expect(pools.countActive(pools.playerBullets)).toBe(0);
	});

	it('provides hand-authored scripted queues for Sectors 1-6 and interpolates ghost replays', () => {
		const s1w1 = buildScriptedWaveQueue(0, 0, DIFFICULTIES.ace);
		const s6w2 = buildScriptedWaveQueue(5, 1, DIFFICULTIES.nightmare);
		const endless = buildScriptedWaveQueue(6, 0, DIFFICULTIES.ace);
		expect(s1w1 && s1w1.length).toBeGreaterThanOrEqual(10);
		expect(s6w2 && s6w2.length).toBeGreaterThanOrEqual(14);
		expect(endless).toBeNull();

		const rec = new NebulaGhostRecorder();
		rec.reset();
		rec.record(0, 200, 700, 0);
		rec.record(500, 400, 600, 0.2);
		const pose = { active: false, x: 0, y: 0, tilt: 0 };
		sampleGhostAtTime({ score: 1000, samples: rec.getSamples() }, 250, pose);
		expect(pose.active).toBe(true);
		expect(pose.x).toBeCloseTo(300, 0);
		expect(pose.y).toBeCloseTo(650, 0);
		expect(pose.tilt).toBeCloseTo(0.1, 2);
	});
});
