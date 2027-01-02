import { describe, expect, it } from 'vitest';
import {
	countTotalStars,
	createDefaultTorqueSave,
	mergeTorqueSaves,
	parseTorqueSave,
	TORQUE_SAVE_SCHEMA_VERSION
} from '#lib/games/torque-trials/progression/save.js';
import { torqueTrialsServerPlugin } from '#lib/server/games/torque-trials-plugin.js';

describe('Torque Trials v3 save migration, server rewards & idempotent purchases', () => {
	it('migrates v1/v2 saves non-destructively (rank 0..5 -> 1+r*3) and recovers corrupt payloads', () => {
		expect(parseTorqueSave('bad')).toEqual(createDefaultTorqueSave());
		const parsed = parseTorqueSave({
			schemaVersion: 2,
			selectedVehicleId: 'crawler_titan',
			stageRecords: {
				tt_01_proving_grounds: { bestTimeSec: 42.2, stars: 3 },
				tt_02_timber_gorge: { bestTimeSec: 48.5, stars: 3 }
			},
			upgrades: { buggy_mk1: { engine: 2, suspension: 0, tyres: 5, fuel: 1 } }
		});
		expect(parsed.schemaVersion).toBe(TORQUE_SAVE_SCHEMA_VERSION);
		expect(parsed.schemaVersion).toBe(3);
		expect(countTotalStars(parsed)).toBe(6);
		expect(parsed.unlockedVehicles).toContain('crawler_titan');
		expect(parsed.wallet.coins).toBe(0);
		expect(parsed.gems).toBe(0);
		expect(parsed.upgrades.buggy_mk1.engine).toBe(7);
		expect(parsed.upgrades.buggy_mk1.suspension).toBe(1);
		expect(parsed.upgrades.buggy_mk1.tyres).toBe(16);
		expect(parsed.upgrades.buggy_mk1.fuel).toBe(4);
		expect(parsed.ownedParts).toEqual([]);
		expect(parsed.settings.showGhost).toBe(false);

		const locked = parseTorqueSave({ selectedVehicleId: 'monster_rig', stageRecords: {} });
		expect(locked.selectedVehicleId).toBe('buggy_mk1');
	});

	it('keeps wallet, gems, upgrades, parts & unlocked vehicles server-authoritative on mergeStates', () => {
		const clientSpoof = parseTorqueSave({
			schemaVersion: 3,
			bestEndlessMeters: 520,
			unlockedVehicles: ['buggy_mk1', 'monster_rig'],
			wallet: { xp: 99999, level: 20, coins: 999999, lifetimeCoins: 999999 },
			gems: 999,
			ownedParts: ['thrusters'],
			upgrades: { buggy_mk1: { engine: 20, suspension: 20, tyres: 20, fuel: 20 } },
			stageRecords: { tt_01_proving_grounds: { bestTimeSec: 55.0, stars: 2 } }
		});
		const server = parseTorqueSave({
			schemaVersion: 3,
			bestEndlessMeters: 180,
			wallet: { xp: 100, level: 1, coins: 500, lifetimeCoins: 500 },
			gems: 3,
			ownedParts: ['magnet'],
			upgrades: { buggy_mk1: { engine: 4, suspension: 1, tyres: 1, fuel: 1 } },
			stageRecords: { tt_01_proving_grounds: { bestTimeSec: 44.1, stars: 3 } }
		});
		const merged = mergeTorqueSaves(clientSpoof, server);
		expect(merged.bestEndlessMeters).toBe(520);
		expect(merged.stageRecords.tt_01_proving_grounds?.bestTimeSec).toBe(44.1);
		expect(merged.wallet.coins).toBe(500);
		expect(merged.gems).toBe(3);
		expect(merged.ownedParts).toEqual(['magnet']);
		expect(merged.upgrades.buggy_mk1.engine).toBe(4);
		expect(merged.unlockedVehicles).not.toContain('monster_rig');
	});

	it('caps run coins and enforces idempotent upgrade, vehicle, part & paint purchases', () => {
		const base = parseTorqueSave({
			schemaVersion: 3,
			wallet: { xp: 0, level: 1, coins: 2_000, lifetimeCoins: 2_000 },
			gems: 5
		}) as unknown as Record<string, unknown>;

		const validated = torqueTrialsServerPlugin.validateScore({
			boardKey: 'endless',
			value: 300,
			meta: { stage: 1, flips: 1, coins: 999_999, durationMs: 25_000, vehicle: 'buggy_mk1' }
		});
		expect(validated).not.toBeNull();
		const reward = torqueTrialsServerPlugin.computeAndApplyRunReward?.(
			validated!,
			base,
			new Date()
		);
		expect(reward).not.toBeNull();
		expect(reward!.summary.coinsEarned).toBeLessThan(10_000);

		const buy1 = torqueTrialsServerPlugin.validatePurchase?.(
			base,
			{ purchaseId: 'tt_buy_eng_0001', kind: 'upgrade', itemId: 'buggy_mk1:engine' },
			new Date()
		);
		expect(buy1?.ok).toBe(true);
		if (!buy1?.ok) return;
		expect(buy1.coinsSpent).toBe(150);
		expect(buy1.wallet.coins).toBe(1_850);

		const dup = torqueTrialsServerPlugin.validatePurchase?.(
			buy1.state,
			{ purchaseId: 'tt_buy_eng_0001', kind: 'upgrade', itemId: 'buggy_mk1:engine' },
			new Date()
		);
		expect(dup?.ok).toBe(true);
		if (dup?.ok) expect(dup.duplicate).toBe(true);

		const partBuy = torqueTrialsServerPlugin.validatePurchase?.(
			buy1.state,
			{ purchaseId: 'tt_buy_prt_0003', kind: 'part', itemId: 'magnet' },
			new Date()
		);
		expect(partBuy?.ok).toBe(true);
		if (!partBuy?.ok) return;
		expect(partBuy.coinsSpent).toBe(800);

		const paintBuy = torqueTrialsServerPlugin.validatePurchase?.(
			partBuy.state,
			{ purchaseId: 'tt_buy_pnt_0004', kind: 'paint', itemId: 'crimson' },
			new Date()
		);
		expect(paintBuy?.ok).toBe(true);
		if (paintBuy?.ok) expect(paintBuy.coinsSpent).toBe(450);

		const broke = torqueTrialsServerPlugin.validatePurchase?.(
			buy1.state,
			{ purchaseId: 'tt_buy_rig_0002', kind: 'vehicle', itemId: 'monster_rig' },
			new Date()
		);
		expect(broke?.ok).toBe(false);
	});
});
