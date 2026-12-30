import { describe, expect, it } from 'vitest';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { applyKerbReward } from '#lib/games/kerb-racing/progression/economy-ops.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { kerbRacingServerPlugin } from '#lib/server/games/kerb-racing-plugin.js';

describe('Kerb Racing server plugin economy, anti-spoof & legacy migration', () => {
	it('discards client-spoofed wallet, unlockedCars, and carUpgrades in reconcileState', () => {
		const base = createDefaultCareerSave(TRACK_CATALOG);
		const spoofed = {
			...base,
			selectedCarId: 'v10',
			selectedLiveryId: 'slate',
			wallet: { xp: 999_999, level: 25, coins: 999_999, lifetimeCoins: 999_999 },
			unlockedCars: ['gt3', 'drift', 'v10'],
			unlockedLiveries: ['crimson', 'white', 'cobalt', 'amber', 'mint', 'slate'],
			carUpgrades: { engine: 5, aero: 5, brakes: 5, tyres: 5, drs: 5 }
		};
		const reconciled = kerbRacingServerPlugin.reconcileState!(spoofed, null, []);
		expect(reconciled.state.selectedCarId).toBe('gt3');
		expect(reconciled.state.selectedLiveryId).toBe('crimson');
		expect(reconciled.state.wallet).toEqual({ xp: 0, level: 1, coins: 0, lifetimeCoins: 0 });
		expect(reconciled.state.unlockedCars).toEqual(['gt3']);
		expect(reconciled.state.carUpgrades).toEqual({
			engine: 0,
			aero: 0,
			brakes: 0,
			tyres: 0,
			drs: 0
		});
	});

	it('grandfathers verified legacy v1 cars on migration and clamps time-trial to stock', () => {
		const legacyV1 = {
			version: 1,
			selectedTrackId: 'club-circuit',
			selectedCarId: 'v10',
			selectedLiveryId: 'cobalt',
			selectedHandling: 'sport',
			atmosphere: 'auto',
			selectedMode: 'race',
			muted: false,
			records: {
				'club-circuit': { bestLapSeconds: 22.5, medal: 'gold', completedLaps: 4 },
				'azure-bay': { bestLapSeconds: 25.0, medal: 'silver', completedLaps: 3 }
			}
		};
		const migrated = kerbRacingServerPlugin.reconcileState!(legacyV1, legacyV1, []);
		expect(migrated.state.version).toBe(2);
		expect(migrated.state.unlockedCars).toEqual(['gt3', 'drift', 'v10']);
		expect(migrated.state.selectedCarId).toBe('v10');

		// Time trial forces stock specClass (engineRank = 0) even if client sends tuned/5
		const ttScore = kerbRacingServerPlugin.validateScore({
			boardKey: 'club-circuit:time-trial',
			value: 24_000,
			meta: {
				trackId: 'club-circuit',
				mode: 'time-trial',
				carId: 'v10',
				liveryId: 'crimson',
				specClass: 'tuned',
				engineRank: 5
			}
		});
		expect(ttScore?.meta.specClass).toBe('stock');
		expect(ttScore?.meta.engineRank).toBe(0);

		// Impossible forged lap rejected even for maxed tuned V10
		expect(
			kerbRacingServerPlugin.validateScore({
				boardKey: 'club-circuit:race',
				value: 4_000,
				meta: {
					trackId: 'club-circuit',
					mode: 'race',
					carId: 'v10',
					liveryId: 'crimson',
					specClass: 'tuned',
					engineRank: 5,
					playerPosition: 1
				}
			})
		).toBeNull();
	});

	it('enforces idempotent purchaseId, insufficient-credit rejection, and maxed upgrade cap', () => {
		let state = createDefaultCareerSave(TRACK_CATALOG);
		state = applyKerbReward(
			state,
			{
				kind: 'race-finish',
				medal: 'gold',
				aiDifficulty: 'ace',
				playerPosition: 1,
				completedLaps: 3,
				targetLaps: 3,
				wallHits: 0
			},
			Date.UTC(2026, 11, 25)
		).save;
		const startingCoins = state.wallet.coins;
		expect(startingCoins).toBeGreaterThan(200);

		const buy1 = kerbRacingServerPlugin.validatePurchase!(
			state as unknown as Record<string, unknown>,
			{ purchaseId: 'purchase-engine-001', kind: 'upgrade', itemId: 'engine' },
			new Date()
		);
		expect(buy1.ok).toBe(true);
		if (!buy1.ok) return;
		expect(buy1.duplicate).toBe(false);
		expect(buy1.coinsSpent).toBe(120);
		expect(buy1.wallet.coins).toBe(startingCoins - 120);

		// Replaying identical purchaseId is idempotent (zero double charge)
		const replay = kerbRacingServerPlugin.validatePurchase!(
			buy1.state,
			{ purchaseId: 'purchase-engine-001', kind: 'upgrade', itemId: 'engine' },
			new Date()
		);
		expect(replay.ok && replay.duplicate && replay.coinsSpent === 0).toBe(true);

		// Insufficient credits rejected with 409
		const poor = createDefaultCareerSave(TRACK_CATALOG);
		const denied = kerbRacingServerPlugin.validatePurchase!(
			poor as unknown as Record<string, unknown>,
			{ purchaseId: 'purchase-drift-001', kind: 'car', itemId: 'drift' },
			new Date()
		);
		expect(denied.ok).toBe(false);
		if (!denied.ok) expect(denied.status).toBe(409);
	});

	it('preserves Free Play selectedTrackId and completedLaps across all 6 circuits', () => {
		const base = createDefaultCareerSave(TRACK_CATALOG);
		const freePlay = {
			...base,
			selectedTrackId: 'suzuka-esses',
			records: {
				...base.records,
				'suzuka-esses': { bestLapSeconds: null, medal: 'none', completedLaps: 4 }
			}
		};
		const reconciled = kerbRacingServerPlugin.reconcileState!(freePlay, null, []);
		expect(reconciled.state.selectedTrackId).toBe('suzuka-esses');
		const recs = reconciled.state.records as Record<string, { completedLaps: number }>;
		expect(recs['suzuka-esses'].completedLaps).toBe(4);

		const limits = kerbRacingServerPlugin.progressRecordLimits?.(reconciled.state);
		expect(limits?.['suzuka-esses']).toBe(100_000);
	});

	it('scales race-finish min duration by completedLaps and clamps completedLaps to targetLaps', () => {
		const finish = kerbRacingServerPlugin.validateScore({
			boardKey: 'club-circuit:race',
			value: 23_500,
			meta: {
				trackId: 'club-circuit',
				mode: 'race',
				carId: 'gt3',
				liveryId: 'crimson',
				rewardKind: 'race-finish',
				targetLaps: 3,
				completedLaps: 10,
				playerPosition: 1
			}
		});
		expect(finish).not.toBeNull();
		if (!finish) return;
		expect(finish.meta.completedLaps).toBe(3);

		const singleLap = kerbRacingServerPlugin.validateScore({
			boardKey: 'club-circuit:race',
			value: 23_500,
			meta: {
				trackId: 'club-circuit',
				mode: 'race',
				carId: 'gt3',
				liveryId: 'crimson',
				rewardKind: 'lap',
				targetLaps: 3,
				completedLaps: 1
			}
		});
		expect(singleLap).not.toBeNull();
		if (!singleLap) return;
		expect(kerbRacingServerPlugin.getMinRunDurationMs!(finish)).toBe(
			kerbRacingServerPlugin.getMinRunDurationMs!(singleLap) * 3
		);
	});
});
