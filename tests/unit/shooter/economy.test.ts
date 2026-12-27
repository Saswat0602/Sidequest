import { describe, expect, it } from 'vitest';
import {
	computeShooterEconomyModifiers,
	computeShooterRunReward,
	getShooterUpgradeCost,
	SHOOTER_UPGRADE_ORDER
} from '#lib/games/shooter/game/armory-catalog.js';
import { WEAPON_ORDER, WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import {
	applyShooterPurchase,
	readShooterEconomy,
	toggleShooterLoadoutWeapon
} from '#lib/games/shooter/progression/economy.js';
import { createDefaultShooterSave, parseShooterSave } from '#lib/games/shooter/progression/save.js';
import { shooterServerPlugin } from '#lib/server/games/shooter-plugin.js';

describe('Shooter 8-weapon arsenal, Credits/XP economy & Armory upgrades', () => {
	it('defines 8 unique weapons with positive DPS and 6 upgrade tracks', () => {
		expect(WEAPON_ORDER).toHaveLength(8);
		expect(new Set(WEAPON_ORDER).size).toBe(8);
		for (const id of WEAPON_ORDER) {
			const spec = WEAPON_SPECS[id];
			expect(spec.damage).toBeGreaterThan(0);
			expect(spec.fireCooldownSec).toBeGreaterThan(0);
			expect(spec.range).toBeGreaterThan(0);
		}
		expect(SHOOTER_UPGRADE_ORDER).toHaveLength(6);
		for (const id of SHOOTER_UPGRADE_ORDER) {
			expect(getShooterUpgradeCost(id, 0)).toBeGreaterThan(0);
		}
	});

	it('gates weapon & upgrade purchases by Operator level and Credits idempotently', () => {
		const base = createDefaultShooterSave();
		const lowLevel = applyShooterPurchase(base, 'weapon', 'rifle', 'purch_test_0001');
		expect(lowLevel.ok).toBe(false);

		const funded = parseShooterSave({
			...base,
			wallet: { xp: 2_500, level: 5, coins: 1_500, lifetimeCoins: 1_500 }
		});
		const boughtRifle = applyShooterPurchase(funded, 'weapon', 'rifle', 'purch_rifle_0001');
		expect(boughtRifle.ok).toBe(true);
		if (!boughtRifle.ok) return;
		expect(boughtRifle.coinsSpent).toBe(280);
		expect(boughtRifle.save.unlockedWeapons).toContain('rifle');

		// Idempotent replay does not double-charge
		const replay = applyShooterPurchase(boughtRifle.save, 'weapon', 'rifle', 'purch_rifle_0001');
		expect(replay.ok).toBe(true);
		if (replay.ok) {
			expect(replay.duplicate).toBe(true);
			expect(replay.coinsSpent).toBe(0);
		}

		// Equip rifle into 4-slot loadout
		const equipped = toggleShooterLoadoutWeapon(boughtRifle.save, 'rifle');
		expect(equipped?.loadout).toContain('rifle');
		expect(equipped?.loadout).toHaveLength(4);

		// Purchase upgrade & verify stat modifiers scale
		const upgraded = applyShooterPurchase(boughtRifle.save, 'upgrade', 'hull', 'purch_hull_0001');
		expect(upgraded.ok).toBe(true);
		if (!upgraded.ok) return;
		const econ = readShooterEconomy(upgraded.save);
		expect(econ.upgrades.hull).toBe(1);
		expect(computeShooterEconomyModifiers(econ.upgrades).maxHpBonus).toBe(12);
	});

	it('computes run XP/CRD rewards and applies server-authoritative purchases & rewards', () => {
		const shortRun = computeShooterRunReward({
			score: 100,
			wavesCleared: 0,
			kills: 1,
			critKills: 0,
			barrelKills: 0,
			durationMs: 2_000,
			rank: 'C'
		});
		expect(shortRun).toEqual({ xpDelta: 0, coinsDelta: 0 });

		const goodRun = computeShooterRunReward({
			score: 5_200,
			wavesCleared: 4,
			kills: 32,
			critKills: 8,
			barrelKills: 4,
			durationMs: 65_000,
			rank: 'A',
			scavengerRank: 2
		});
		expect(goodRun.xpDelta).toBeGreaterThan(200);
		expect(goodRun.coinsDelta).toBeGreaterThan(300);

		const state = createDefaultShooterSave() as unknown as Record<string, unknown>;
		const validated = shooterServerPlugin.validateScore({
			boardKey: 'warehouse',
			value: 1_200,
			meta: {
				arenaId: 'warehouse',
				wave: 2,
				wavesCleared: 1,
				kills: 9,
				critKills: 2,
				barrelKills: 1,
				durationMs: 22_000,
				accuracyPct: 60,
				peakCombo: 4,
				rank: 'B'
			}
		});
		expect(validated).not.toBeNull();
		const applied = shooterServerPlugin.computeAndApplyRunReward?.(validated!, state, new Date());
		expect(applied).not.toBeNull();
		expect(applied!.summary.coinsEarned).toBeGreaterThan(0);
		expect(applied!.summary.xpEarned).toBeGreaterThan(0);

		// Attempting to purchase an expensive gun fails server-side with insufficient coins
		const badBuy = shooterServerPlugin.validatePurchase?.(
			applied!.state,
			{ purchaseId: 'srv_buy_00001', kind: 'weapon', itemId: 'plasma' },
			new Date()
		);
		expect(badBuy?.ok).toBe(false);
	});
});
