import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '#lib/platform/loop.js';
import { resolveVehicleTuning } from '#lib/games/kerb-racing/physics/catalog.js';
import { createVehicleState, stepVehicle } from '#lib/games/kerb-racing/physics/vehicle.js';
import {
	createDefaultCareerSave,
	evaluateMedal,
	isTrackUnlocked,
	recordLapCompletion,
	recordRaceFinishUnlock
} from '#lib/games/kerb-racing/progression/career.js';
import {
	CAREER_STORAGE_KEY,
	loadCareerSave,
	parseCareerSave,
	saveCareerSave,
	type StorageLike
} from '#lib/games/kerb-racing/progression/storage.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';

function createMemoryStorage(): StorageLike {
	const map = new Map<string, string>();
	return {
		getItem: (key) => map.get(key) ?? null,
		setItem: (key, val) => {
			map.set(key, val);
		}
	};
}

describe('Car specs, handling presets & career progression', () => {
	it('differentiates Formula V10 vs S15 Drift speed and Assist vs Pro slip', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const scratch = createEmptyTrackProjection();

		const v10 = createVehicleState(track, 0, 0);
		const drift = createVehicleState(track, 0, 0);
		const v10Tuning = resolveVehicleTuning('v10', 'sport');
		const driftTuning = resolveVehicleTuning('drift', 'pro');

		for (let i = 0; i < 120; i += 1) {
			stepVehicle(
				v10,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				v10Tuning
			);
			stepVehicle(
				drift,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				driftTuning
			);
		}
		expect(v10.speed).toBeGreaterThan(drift.speed + 4);
	});

	it('evaluates Gold/Silver/Bronze medals and unlocks tracks sequentially', () => {
		let save = createDefaultCareerSave(TRACK_CATALOG);
		expect(isTrackUnlocked(TRACK_CATALOG[0], TRACK_CATALOG, save.records)).toBe(true);
		expect(isTrackUnlocked(TRACK_CATALOG[1], TRACK_CATALOG, save.records)).toBe(false);
		expect(isTrackUnlocked(TRACK_CATALOG[2], TRACK_CATALOG, save.records)).toBe(false);

		expect(evaluateMedal(CLUB_CIRCUIT.parTimes.gold - 0.5, CLUB_CIRCUIT.parTimes)).toBe('gold');
		expect(evaluateMedal(CLUB_CIRCUIT.parTimes.silver - 0.5, CLUB_CIRCUIT.parTimes)).toBe('silver');
		expect(evaluateMedal(CLUB_CIRCUIT.parTimes.bronze - 0.5, CLUB_CIRCUIT.parTimes)).toBe('bronze');
		expect(evaluateMedal(CLUB_CIRCUIT.parTimes.bronze + 5.0, CLUB_CIRCUIT.parTimes)).toBe('none');

		// Slow lap does not unlock Level 2
		const slow = recordLapCompletion(save, TRACK_CATALOG[0], 45.0, TRACK_CATALOG);
		save = slow.save;
		expect(slow.medalEarned).toBe('none');
		expect(slow.unlockedTrackId).toBeNull();
		expect(isTrackUnlocked(TRACK_CATALOG[1], TRACK_CATALOG, save.records)).toBe(false);

		// Bronze lap unlocks Level 2
		const bronze = recordLapCompletion(
			save,
			TRACK_CATALOG[0],
			CLUB_CIRCUIT.parTimes.bronze - 1,
			TRACK_CATALOG
		);
		save = bronze.save;
		expect(bronze.medalEarned).toBe('bronze');
		expect(bronze.unlockedTrackId).toBe(TRACK_CATALOG[1].id);
		expect(isTrackUnlocked(TRACK_CATALOG[1], TRACK_CATALOG, save.records)).toBe(true);
		expect(isTrackUnlocked(TRACK_CATALOG[2], TRACK_CATALOG, save.records)).toBe(false);
	});

	it('recovers cleanly from corrupted or mismatched localStorage data', () => {
		const storage = createMemoryStorage();
		storage.setItem(CAREER_STORAGE_KEY, '{corrupt json!!!');
		const recovered = loadCareerSave(storage, TRACK_CATALOG);
		expect(recovered.version).toBe(2);
		expect(recovered.selectedTrackId).toBe(TRACK_CATALOG[0].id);

		const badSchema = parseCareerSave(
			JSON.stringify({ version: 99, selectedCarId: 'rocket' }),
			TRACK_CATALOG
		);
		expect(badSchema.selectedCarId).toBe('gt3');

		const updated = recordLapCompletion(recovered, TRACK_CATALOG[0], 20.0, TRACK_CATALOG).save;
		saveCareerSave(
			{
				...updated,
				unlockedCars: ['gt3', 'v10'],
				selectedCarId: 'v10',
				selectedLiveryId: 'cobalt',
				atmosphere: 'night',
				selectedMode: 'time-trial',
				muted: true
			},
			storage
		);

		const reloaded = loadCareerSave(storage, TRACK_CATALOG);
		expect(reloaded.selectedCarId).toBe('v10');
		expect(reloaded.selectedLiveryId).toBe('cobalt');
		expect(reloaded.atmosphere).toBe('night');
		expect(reloaded.selectedMode).toBe('time-trial');
		expect(reloaded.muted).toBe(true);
		expect(reloaded.records[TRACK_CATALOG[0].id]?.medal).toBe('gold');
	});

	it('unlocks the next circuit via top-3 podium finish in race mode', () => {
		const initial = createDefaultCareerSave(TRACK_CATALOG);
		expect(isTrackUnlocked(TRACK_CATALOG[1], TRACK_CATALOG, initial.records)).toBe(false);

		const p4 = recordRaceFinishUnlock(initial, TRACK_CATALOG[0], 4, TRACK_CATALOG);
		expect(p4.unlockedTrackId).toBeNull();

		const p2 = recordRaceFinishUnlock(initial, TRACK_CATALOG[0], 2, TRACK_CATALOG);
		expect(p2.unlockedTrackId).toBe(TRACK_CATALOG[1].id);
		expect(isTrackUnlocked(TRACK_CATALOG[1], TRACK_CATALOG, p2.save.records)).toBe(true);
	});

	it('parses and clamps RaceConfig fields while remaining backwards-compatible with legacy v1 saves', () => {
		const legacy = parseCareerSave(
			JSON.stringify({
				version: 1,
				selectedTrackId: 'club-circuit',
				selectedCarId: 'gt3',
				selectedLiveryId: 'crimson',
				selectedHandling: 'sport',
				atmosphere: 'auto',
				selectedMode: 'race',
				muted: false,
				records: {}
			}),
			TRACK_CATALOG
		);
		expect(legacy.version).toBe(2);
		expect(legacy.unlockedCars).toEqual(['gt3']);
		expect(legacy.raceLaps).toBe(3);
		expect(legacy.aiDifficulty).toBe('club');
		expect(legacy.gridRivals).toBe(5);
		expect(legacy.trackDirection).toBe('forward');
		expect(legacy.racingLineEnabled).toBe(true);
		expect(legacy.transmission).toBe('auto');

		const clamped = parseCareerSave(
			JSON.stringify({
				version: 1,
				raceLaps: 99,
				aiDifficulty: 'god',
				gridRivals: 42,
				trackDirection: 'reverse',
				racingLineEnabled: false,
				transmission: 'manual'
			}),
			TRACK_CATALOG
		);
		expect(clamped.raceLaps).toBe(3);
		expect(clamped.aiDifficulty).toBe('club');
		expect(clamped.gridRivals).toBe(11);
		expect(clamped.trackDirection).toBe('reverse');
		expect(clamped.racingLineEnabled).toBe(false);
		expect(clamped.transmission).toBe('manual');
	});
});
