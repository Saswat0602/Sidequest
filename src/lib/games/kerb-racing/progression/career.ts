import {
	createDefaultGarageUpgrades,
	createDefaultKerbWallet,
	STARTER_CARS,
	STARTER_LIVERIES
} from '#lib/games/kerb-racing/progression/economy.js';
import type {
	CareerSaveData,
	LapProgressionOutcome,
	MedalTier,
	TrackRecord
} from '#lib/games/kerb-racing/progression/types.js';
import type { ParTimes, TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

const MEDAL_RANK: Record<MedalTier, number> = {
	none: 0,
	bronze: 1,
	silver: 2,
	gold: 3
};

export function createDefaultCareerSave(catalog: readonly TrackDefinition[]): CareerSaveData {
	const records: Record<string, TrackRecord> = {};
	for (const track of catalog) {
		records[track.id] = { bestLapSeconds: null, medal: 'none', completedLaps: 0 };
	}
	return {
		version: 2,
		selectedTrackId: catalog[0]?.id ?? 'club-circuit',
		selectedCarId: 'gt3',
		selectedLiveryId: 'crimson',
		selectedHandling: 'sport',
		atmosphere: 'auto',
		selectedMode: 'race',
		raceLaps: 3,
		aiDifficulty: 'club',
		gridRivals: 5,
		trackDirection: 'forward',
		racingLineEnabled: true,
		transmission: 'auto',
		muted: false,
		wallet: createDefaultKerbWallet(),
		unlockedCars: [...STARTER_CARS],
		unlockedLiveries: [...STARTER_LIVERIES],
		carUpgrades: createDefaultGarageUpgrades(),
		lastDailyWinDay: null,
		recentPurchaseIds: [],
		records
	};
}

export function evaluateMedal(lapTimeSeconds: number, parTimes: ParTimes): MedalTier {
	if (!Number.isFinite(lapTimeSeconds) || lapTimeSeconds <= 0) {
		return 'none';
	}
	if (lapTimeSeconds <= parTimes.gold) return 'gold';
	if (lapTimeSeconds <= parTimes.silver) return 'silver';
	if (lapTimeSeconds <= parTimes.bronze) return 'bronze';
	return 'none';
}

export function higherMedal(a: MedalTier, b: MedalTier): MedalTier {
	return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

export function isTrackUnlocked(
	track: TrackDefinition,
	catalog: readonly TrackDefinition[],
	records: Readonly<Record<string, TrackRecord>>
): boolean {
	if (track.levelNumber <= 1) return true;
	const prevTrack = catalog.find((t) => t.levelNumber === track.levelNumber - 1);
	if (!prevTrack) return true;
	const prevRecord = records[prevTrack.id];
	return prevRecord !== undefined && MEDAL_RANK[prevRecord.medal] >= MEDAL_RANK.bronze;
}

export function recordLapCompletion(
	save: CareerSaveData,
	track: TrackDefinition,
	lapTimeSeconds: number,
	catalog: readonly TrackDefinition[]
): LapProgressionOutcome {
	const prevRec = save.records[track.id] ?? {
		bestLapSeconds: null,
		medal: 'none',
		completedLaps: 0
	};
	const medalEarned = evaluateMedal(lapTimeSeconds, track.parTimes);
	const isNewBest = prevRec.bestLapSeconds === null || lapTimeSeconds < prevRec.bestLapSeconds;

	const nextRec: TrackRecord = {
		bestLapSeconds: isNewBest ? lapTimeSeconds : prevRec.bestLapSeconds,
		medal: higherMedal(prevRec.medal, medalEarned),
		completedLaps: prevRec.completedLaps + 1
	};

	const nextRecords: Record<string, TrackRecord> = {
		...save.records,
		[track.id]: nextRec
	};

	let unlockedTrackId: string | null = null;
	const nextTrack = catalog.find((t) => t.levelNumber === track.levelNumber + 1);
	if (
		nextTrack &&
		!isTrackUnlocked(nextTrack, catalog, save.records) &&
		isTrackUnlocked(nextTrack, catalog, nextRecords)
	) {
		unlockedTrackId = nextTrack.id;
	}

	return {
		save: {
			...save,
			records: nextRecords
		},
		medalEarned,
		isNewBest,
		unlockedTrackId
	};
}

/**
 * Unlocks the next circuit if the player earns a Bronze+ medal or finishes top 3 in a grid race.
 */
export function recordRaceFinishUnlock(
	save: CareerSaveData,
	track: TrackDefinition,
	playerPosition: number,
	catalog: readonly TrackDefinition[]
): { readonly save: CareerSaveData; readonly unlockedTrackId: string | null } {
	if (playerPosition > 3) {
		return { save, unlockedTrackId: null };
	}

	const nextTrack = catalog.find((t) => t.levelNumber === track.levelNumber + 1);
	if (!nextTrack || isTrackUnlocked(nextTrack, catalog, save.records)) {
		return { save, unlockedTrackId: null };
	}

	const currentRec = save.records[track.id] ?? {
		bestLapSeconds: null,
		medal: 'none',
		completedLaps: 0
	};
	const bumpedRec: TrackRecord = {
		...currentRec,
		medal: higherMedal(currentRec.medal, 'bronze')
	};
	return {
		save: {
			...save,
			records: {
				...save.records,
				[track.id]: bumpedRec
			}
		},
		unlockedTrackId: nextTrack.id
	};
}

export function mergeCareerData(
	localSave: CareerSaveData,
	cloudSave: CareerSaveData | null,
	catalog: readonly TrackDefinition[]
): CareerSaveData {
	if (!cloudSave) return localSave;

	const mergedRecords: Record<string, TrackRecord> = {};
	for (const track of catalog) {
		const a = localSave.records[track.id] ?? {
			bestLapSeconds: null,
			medal: 'none',
			completedLaps: 0
		};
		const b = cloudSave.records[track.id] ?? {
			bestLapSeconds: null,
			medal: 'none',
			completedLaps: 0
		};

		const bestLapSeconds: number | null =
			a.bestLapSeconds !== null && b.bestLapSeconds !== null
				? Math.min(a.bestLapSeconds, b.bestLapSeconds)
				: (a.bestLapSeconds ?? b.bestLapSeconds);

		mergedRecords[track.id] = {
			bestLapSeconds,
			medal: higherMedal(a.medal, b.medal),
			completedLaps: Math.max(a.completedLaps, b.completedLaps)
		};
	}

	// Keep cloud economy snapshot authoritative to prevent local balance inflation.
	return {
		...localSave,
		selectedCarId: cloudSave.unlockedCars.includes(localSave.selectedCarId)
			? localSave.selectedCarId
			: cloudSave.selectedCarId,
		selectedLiveryId: cloudSave.unlockedLiveries.includes(localSave.selectedLiveryId)
			? localSave.selectedLiveryId
			: cloudSave.selectedLiveryId,
		wallet: cloudSave.wallet,
		unlockedCars: cloudSave.unlockedCars,
		unlockedLiveries: cloudSave.unlockedLiveries,
		carUpgrades: cloudSave.carUpgrades,
		lastDailyWinDay: cloudSave.lastDailyWinDay,
		recentPurchaseIds: cloudSave.recentPurchaseIds,
		grandfatheredLegacy: cloudSave.grandfatheredLegacy ?? localSave.grandfatheredLegacy,
		records: mergedRecords
	};
}

export function summarizeCareerProgress(
	save: CareerSaveData,
	catalog: readonly TrackDefinition[]
): string {
	let medals = 0;
	let totalLaps = 0;
	for (const track of catalog) {
		const rec = save.records[track.id];
		if (!rec) continue;
		if (rec.medal !== 'none') medals += 1;
		totalLaps += rec.completedLaps;
	}
	const base = `Lv.${save.wallet.level} · ${save.unlockedCars.length}/3 Cars · ${save.wallet.coins} Cr`;
	return totalLaps === 0 && medals === 0
		? `${base} · Club Circuit Ready`
		: `${base} · ${medals}/${catalog.length} Medals · ${totalLaps} Laps`;
}
