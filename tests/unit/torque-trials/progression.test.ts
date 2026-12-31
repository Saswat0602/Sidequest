import { describe, expect, it } from 'vitest';
import {
	countTotalStars,
	createDefaultTorqueSave,
	mergeTorqueSaves,
	parseTorqueSave,
	TORQUE_SAVE_SCHEMA_VERSION
} from '#lib/games/torque-trials/progression/save.js';
import { torqueTrialsServerPlugin } from '#lib/server/games/torque-trials-plugin.js';

describe('Torque Trials v2 save migration, server rewards & idempotent purchases', () => {
	it('migrates v1 saves non-destructively and recovers from corrupt payloads', () => {
		expect(parseTorqueSave('bad')).toEqual(createDefaultTorqueSave());
		const parsed = parseTorqueSave({
			schemaVersion: 1,
			selectedVehicleId: 'crawler_titan',
			stageRecords: {
				tt_01_proving_grounds: { bestTimeSec: 42.2, stars: 3 },
				tt_02_timber_gorge: { bestTimeSec: 48.5, stars: 3 }
			}
		});
		expect(parsed.schemaVersion).toBe(TORQUE_SAVE_SCHEMA_VERSION);
		expect(countTotalStars(parsed)).toBe(6);
		expect(parsed.unlockedVehicles).toContain('crawler_titan');
		expect(parsed.wallet.coins).toBe(0);
		expect(parsed.upgrades.buggy_mk1.engine).toBe(0);

		const locked = parseTorqueSave({ selectedVehicleId: 'monster_rig', stageRecords: {} });
		expect(locked.selectedVehicleId).toBe('buggy_mk1');
	});

	it('keeps wallet, upgrades & unlocked vehicles server-authoritative on mergeStates', () => {
		const clientSpoof = parseTorqueSave({
			bestEndlessMeters: 520,
			unlockedVehicles: ['buggy_mk1', 'monster_rig'],
			wallet: { xp: 99999, level: 20, coins: 999999, lifetimeCoins: 999999 },
			upgrades: { buggy_mk1: { engine: 5, suspension: 5, tyres: 5, fuel: 5 } },
			stageRecords: { tt_01_proving_grounds: { bestTimeSec: 55.0, stars: 2 } }
		});
		const server = parseTorqueSave({
			bestEndlessMeters: 180,
			wallet: { xp: 100, level: 1, coins: 500, lifetimeCoins: 500 },
			upgrades: { buggy_mk1: { engine: 1, suspension: 0, tyres: 0, fuel: 0 } },
			stageRecords: { tt_01_proving_grounds: { bestTimeSec: 44.1, stars: 3 } }
		});
		const merged = mergeTorqueSaves(clientSpoof, server);
		expect(merged.bestEndlessMeters).toBe(520);
		expect(merged.stageRecords.tt_01_proving_grounds?.bestTimeSec).toBe(44.1);
		expect(merged.wallet.coins).toBe(500);
		expect(merged.upgrades.buggy_mk1.engine).toBe(1);
		expect(merged.unlockedVehicles).not.toContain('monster_rig');
	});

	it('caps run coins and enforces idempotent upgrade & vehicle purchases on server plugin', () => {
		const base = parseTorqueSave({
			wallet: { xp: 0, level: 1, coins: 500, lifetimeCoins: 500 }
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
		expect(buy1.wallet.coins).toBe(350);

		const dup = torqueTrialsServerPlugin.validatePurchase?.(
			buy1.state,
			{ purchaseId: 'tt_buy_eng_0001', kind: 'upgrade', itemId: 'buggy_mk1:engine' },
			new Date()
		);
		expect(dup?.ok).toBe(true);
		if (dup?.ok) expect(dup.duplicate).toBe(true);

		const broke = torqueTrialsServerPlugin.validatePurchase?.(
			buy1.state,
			{ purchaseId: 'tt_buy_rig_0002', kind: 'vehicle', itemId: 'monster_rig' },
			new Date()
		);
		expect(broke?.ok).toBe(false);
	});
});
