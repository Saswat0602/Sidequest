import {
	DIFFICULTY_ORDER,
	getDifficultyIndex,
	isDifficultyId,
	isShipClassId
} from '#lib/games/nebula-dash/game/catalog.js';
import { computePilotRunReward } from '#lib/games/nebula-dash/game/armory-catalog.js';
import {
	getFleetReplayIndex,
	isFleetShipId,
	MAX_HANGAR_LOADOUT_SIZE,
	PILOT_MAX_LEVEL
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import {
	applyLegacyGrandfathering,
	applyNebulaPurchase,
	createDefaultNebulaEconomy,
	readNebulaEconomy
} from '#lib/games/nebula-dash/progression/economy.js';
import { applyRunRewardToWallet } from '#lib/platform/progression/economy.js';
import {
	computeMinNebulaRunMs,
	computeNebulaMaxPlausibleScore,
	evaluateNebulaMedal,
	formatNebulaScore,
	NEBULA_MAX_SCORE,
	NEBULA_MAX_SESSION_MS,
	NEBULA_MEDAL_THRESHOLDS,
	NEBULA_MIN_RUN_DURATION_MS
} from '#lib/games/nebula-dash/game/rules.js';
import type { NebulaMedal } from '#lib/games/nebula-dash/game/types.js';
import {
	bestNebulaMedal,
	extractNebulaMetrics,
	mergeNebulaSaves,
	NEBULA_SAVE_SCHEMA_VERSION,
	nebulaSaveDescriptor,
	parseNebulaSave
} from '#lib/games/nebula-dash/progression/save.js';
import type {
	NebulaDifficultyRecord,
	NebulaSaveData
} from '#lib/games/nebula-dash/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

function envelope(state: NebulaSaveData) {
	return {
		state: state as unknown as Record<string, unknown>,
		resumeSummary: nebulaSaveDescriptor.summarize(state)
	};
}

function medalPoints(medal: NebulaMedal): number {
	if (medal === 'gold') return 120;
	if (medal === 'silver') return 75;
	if (medal === 'bronze') return 40;
	return 15;
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isValidDailyStockSpec(
	isBossRushBoard: boolean,
	dailyMode: unknown,
	startShip: unknown,
	fleetShip: unknown
): boolean {
	if (dailyMode !== true) return true;
	if (isBossRushBoard || startShip !== 'valkyrie') return false;
	return fleetShip === undefined || fleetShip === 'mk1_viper';
}

const GRADE_RANK: Readonly<Record<'S' | 'A' | 'B' | 'C', number>> = { C: 1, B: 2, A: 3, S: 4 };

function bestGrade(
	a: 'S' | 'A' | 'B' | 'C' | undefined,
	b: 'S' | 'A' | 'B' | 'C' | undefined
): 'S' | 'A' | 'B' | 'C' | undefined {
	if (!a) return b;
	if (!b) return a;
	return GRADE_RANK[a] >= GRADE_RANK[b] ? a : b;
}

function reconcileNebulaRecords(
	incomingRaw: Record<string, unknown>,
	existingRaw: Record<string, unknown> | null,
	scores: readonly GameScoreDoc[]
): NebulaSaveData {
	const incoming = parseNebulaSave(incomingRaw);
	const existing = existingRaw ? parseNebulaSave(existingRaw) : null;
	const nextRecords = { ...incoming.records };

	for (const diff of DIFFICULTY_ORDER) {
		const prev = existing?.records[diff];
		let bestScore = prev?.bestScore ?? 0;
		let bestSector = prev?.bestSector ?? 1;
		let bestKills = prev?.bestKills ?? 0;
		let victories = prev?.victories ?? 0;
		const runs = Math.max(prev?.runs ?? 0, incoming.records[diff].runs);

		for (const row of scores) {
			if (row.boardKey !== diff) continue;
			if (row.value > bestScore && row.value <= NEBULA_MAX_SCORE) {
				bestScore = row.value;
			}
			const s = row.meta.sectorReached;
			if (isIntInRange(s, 1, 50)) bestSector = Math.max(bestSector, s);
			const k = row.meta.kills;
			if (isIntInRange(k, 0, 25_000)) bestKills = Math.max(bestKills, k);
			if (row.meta.victory === true) victories = Math.max(victories, 1);
		}

		const derived: NebulaDifficultyRecord = {
			bestScore,
			bestSector,
			bestKills,
			victories,
			medal: bestScore > 0 ? evaluateNebulaMedal(bestScore, diff) : 'none',
			runs: scores.some((r) => r.boardKey === diff) ? Math.max(runs, 1) : runs,
			...(prev?.bestRank || incoming.records[diff].bestRank
				? {
						bestRank: bestGrade(prev?.bestRank, incoming.records[diff].bestRank)
					}
				: {})
		};
		nextRecords[diff] = derived;
	}

	let bossRushBestScore = existing?.bossRushBestScore ?? 0;
	let bossRushVictories = existing?.bossRushVictories ?? 0;
	for (const row of scores) {
		if (row.boardKey !== 'boss-rush') continue;
		if (row.value > bossRushBestScore && row.value <= NEBULA_MAX_SCORE) {
			bossRushBestScore = row.value;
		}
		if (row.meta.victory === true) bossRushVictories = Math.max(bossRushVictories, 1);
	}

	const serverEcon = existing ? readNebulaEconomy(existing) : createDefaultNebulaEconomy();
	const econ = applyLegacyGrandfathering(serverEcon, scores.length > 0);
	const incomingEcon = readNebulaEconomy(incoming);
	const selectedFleetShip = econ.unlockedShips.includes(incomingEcon.selectedFleetShip)
		? incomingEcon.selectedFleetShip
		: econ.selectedFleetShip;
	const selectedSkinId = econ.unlockedSkins.includes(incomingEcon.selectedSkinId)
		? incomingEcon.selectedSkinId
		: econ.selectedSkinId;
	const loadout = incomingEcon.loadout
		.filter((id) => econ.unlockedShips.includes(id))
		.slice(0, MAX_HANGAR_LOADOUT_SIZE);

	return {
		schemaVersion: NEBULA_SAVE_SCHEMA_VERSION,
		selectedShipId: incoming.selectedShipId,
		selectedDifficulty: incoming.selectedDifficulty,
		autoFire: incoming.autoFire,
		...(incoming.mouseFollow !== undefined ? { mouseFollow: incoming.mouseFollow } : {}),
		...(incoming.selectedOrdnance !== undefined
			? { selectedOrdnance: incoming.selectedOrdnance }
			: {}),
		muted: incoming.muted,
		records: nextRecords,
		...(bossRushBestScore > 0 ? { bossRushBestScore } : {}),
		...(bossRushVictories > 0 ? { bossRushVictories } : {}),
		...econ,
		selectedFleetShip,
		selectedSkinId,
		loadout: loadout.length > 0 ? loadout : econ.loadout
	};
}

export const nebulaDashServerPlugin: GameServerPlugin = {
	slug: 'nebula-dash',
	schemaVersion: NEBULA_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		return envelope(parseNebulaSave(raw));
	},

	mergeStates(incoming, existing) {
		return envelope(mergeNebulaSaves(parseNebulaSave(incoming), parseNebulaSave(existing)));
	},

	reconcileState(incoming, existing, scores) {
		return envelope(reconcileNebulaRecords(incoming, existing, scores));
	},

	extractMetrics(state) {
		return extractNebulaMetrics(parseNebulaSave(state));
	},

	computeAndApplyRunReward(validated, rawState) {
		const save = parseNebulaSave(rawState);
		const econ = readNebulaEconomy(save);
		const difficulty = validated.meta.difficulty;
		if (!isDifficultyId(difficulty)) return null;
		const sectorReached =
			typeof validated.meta.sectorReached === 'number' ? validated.meta.sectorReached : 1;
		const kills = typeof validated.meta.kills === 'number' ? validated.meta.kills : 0;
		const bossesDefeated =
			typeof validated.meta.bossesDefeated === 'number' ? validated.meta.bossesDefeated : 0;
		const victory = validated.meta.victory === true;
		const bossRush = validated.boardKey === 'boss-rush';
		const rawCrystals = validated.meta.starCrystalsCollected;
		const starCrystalsCollected =
			typeof rawCrystals === 'number' && Number.isInteger(rawCrystals)
				? Math.max(0, Math.min(60, rawCrystals))
				: 0;
		const rawBanked = validated.meta.bankedCrystals;
		const bankedCrystals =
			typeof rawBanked === 'number' && Number.isInteger(rawBanked)
				? Math.max(0, Math.min(60, rawBanked))
				: victory
					? starCrystalsCollected
					: 0;
		const rawUnbanked = validated.meta.unbankedCrystals;
		const unbankedCrystals =
			typeof rawUnbanked === 'number' && Number.isInteger(rawUnbanked)
				? Math.max(0, Math.min(60 - bankedCrystals, rawUnbanked))
				: Math.max(0, starCrystalsCollected - bankedCrystals);
		const durationMs =
			typeof validated.meta.durationMs === 'number' ? validated.meta.durationMs : 20_000;
		const delta = computePilotRunReward({
			difficulty,
			score: validated.value,
			sectorReached,
			kills,
			bossesDefeated,
			victory,
			bossRush,
			starCrystalsCollected,
			bankedCrystals,
			unbankedCrystals,
			durationMs,
			currentXp: econ.wallet.xp,
			creditMagnetRank: validated.meta.dailyMode === true ? 0 : econ.permUpgrades.credit_magnet
		});
		const summary = applyRunRewardToWallet(econ.wallet, delta, PILOT_MAX_LEVEL);
		const nextSave: NebulaSaveData = { ...save, wallet: summary.wallet };
		return {
			state: nextSave as unknown as Record<string, unknown>,
			resumeSummary: nebulaSaveDescriptor.summarize(nextSave),
			summary
		};
	},

	validatePurchase(rawState, req) {
		const save = parseNebulaSave(rawState);
		const outcome = applyNebulaPurchase(save, req);
		if (!outcome.ok) return outcome;
		return {
			ok: true,
			duplicate: outcome.duplicate,
			coinsSpent: outcome.coinsSpent,
			wallet: outcome.wallet,
			state: outcome.save as unknown as Record<string, unknown>,
			resumeSummary: nebulaSaveDescriptor.summarize(outcome.save)
		};
	},

	validateScore(raw: unknown): ValidatedScoreInput | null {
		if (!isPlainRecord(raw) || !isPlainRecord(raw.meta)) return null;
		const {
			mode,
			bossRush,
			difficulty,
			startShip,
			sectorReached,
			kills,
			elitesDestroyed,
			bossesDefeated,
			maxComboX10,
			durationMs,
			victory
		} = raw.meta;

		const isBossRushBoard = raw.boardKey === 'boss-rush';
		const declaredBossRush = mode === 'boss-rush' || bossRush === true;
		if (isBossRushBoard && (mode !== 'boss-rush' || bossRush === false)) return null;
		if (!isBossRushBoard && (declaredBossRush || (mode !== undefined && mode !== 'campaign'))) {
			return null;
		}
		if (!isDifficultyId(difficulty)) return null;
		if (!isBossRushBoard && raw.boardKey !== difficulty) return null;
		if (!isShipClassId(startShip) || typeof victory !== 'boolean') return null;
		if (
			!isValidDailyStockSpec(isBossRushBoard, raw.meta.dailyMode, startShip, raw.meta.fleetShip)
		) {
			return null;
		}

		const score = raw.value;
		const maxSector = isBossRushBoard ? 3 : 50;
		const minKills = isBossRushBoard ? 0 : 1;
		const maxKills = isBossRushBoard ? 500 : 25_000;
		const runMode = isBossRushBoard ? 'boss-rush' : 'campaign';
		if (!isIntInRange(score, 50, NEBULA_MAX_SCORE)) return null;
		if (!isIntInRange(sectorReached, 1, maxSector)) return null;
		const maxBosses = isBossRushBoard
			? Math.min(3, sectorReached)
			: Math.min(30, sectorReached >= 5 ? sectorReached - 2 : Math.floor(sectorReached / 2));
		const rawCrystals = raw.meta.starCrystalsCollected;
		const starCrystalsCollected =
			rawCrystals === undefined ? 0 : isIntInRange(rawCrystals, 0, 60) ? rawCrystals : -1;
		if (starCrystalsCollected < 0) return null;
		const rawBanked = raw.meta.bankedCrystals;
		const rawUnbanked = raw.meta.unbankedCrystals;
		const hasBanking = rawBanked !== undefined || rawUnbanked !== undefined;
		const bankedCrystals = hasBanking
			? isIntInRange(rawBanked, 0, 60)
				? rawBanked
				: -1
			: victory
				? starCrystalsCollected
				: 0;
		const unbankedCrystals = hasBanking
			? isIntInRange(rawUnbanked, 0, 60)
				? rawUnbanked
				: -1
			: victory
				? 0
				: starCrystalsCollected;
		if (bankedCrystals < 0 || unbankedCrystals < 0) return null;
		if (hasBanking && bankedCrystals + unbankedCrystals !== starCrystalsCollected) return null;
		if (hasBanking && sectorReached === 1 && !victory && bankedCrystals > 0) return null;
		if (hasBanking && victory && unbankedCrystals > 0) return null;
		if (!isIntInRange(kills, minKills, maxKills)) return null;
		if (!isIntInRange(elitesDestroyed, 0, kills)) return null;
		if (!isIntInRange(bossesDefeated, 0, maxBosses)) return null;
		if (!isIntInRange(maxComboX10, 10, 50)) return null;
		if (!isIntInRange(durationMs, NEBULA_MIN_RUN_DURATION_MS, NEBULA_MAX_SESSION_MS)) return null;
		if (
			victory &&
			(isBossRushBoard
				? sectorReached < 3 || bossesDefeated < 3
				: sectorReached < 6 || bossesDefeated < 3)
		) {
			return null;
		}
		if (durationMs < computeMinNebulaRunMs(sectorReached, runMode)) return null;

		const maxPossible = computeNebulaMaxPlausibleScore(
			difficulty,
			sectorReached,
			kills,
			bossesDefeated,
			durationMs
		);
		if (score > maxPossible) return null;

		const medal = evaluateNebulaMedal(score, difficulty);
		return {
			boardKey: isBossRushBoard ? 'boss-rush' : difficulty,
			direction: 'desc',
			value: score,
			formattedValue: formatNebulaScore(score),
			pointsEarned: medalPoints(medal),
			meta: {
				mode: runMode,
				bossRush: isBossRushBoard,
				dailyMode: raw.meta.dailyMode === true,
				difficulty,
				startShip,
				...(isFleetShipId(raw.meta.fleetShip) ? { fleetShip: raw.meta.fleetShip } : {}),
				starCrystalsCollected,
				bankedCrystals,
				unbankedCrystals,
				sector: sectorReached,
				sectorReached,
				kills,
				elitesDestroyed,
				bossesDefeated,
				maxComboX10,
				durationMs,
				victory,
				medal
			}
		};
	},

	verifyReplay(raw: unknown, validated: ValidatedScoreInput): boolean {
		if (!isPlainRecord(raw)) return false;
		const difficulty = validated.meta.difficulty;
		if (!isDifficultyId(difficulty)) return false;
		const isBossRush = validated.boardKey === 'boss-rush';
		const requireReplay = validated.value >= NEBULA_MEDAL_THRESHOLDS[difficulty].bronze;
		if (raw.replay === undefined) return !requireReplay;
		const expectedLen = isBossRush ? 8 : 7;
		if (!Array.isArray(raw.replay) || raw.replay.length !== expectedLen) return false;
		for (const item of raw.replay) {
			if (typeof item !== 'number' || !Number.isInteger(item) || item < 0) return false;
		}
		const r = raw.replay as number[];
		const expectedShip = validated.meta.startShip;
		if (!isShipClassId(expectedShip)) return false;
		const expectedShipIdx = getFleetReplayIndex(
			isFleetShipId(validated.meta.fleetShip) ? validated.meta.fleetShip : expectedShip
		);
		return (
			r[0] === getDifficultyIndex(difficulty) &&
			r[1] === expectedShipIdx &&
			r[2] === validated.meta.durationMs &&
			r[3] === validated.meta.sectorReached &&
			r[4] === validated.meta.kills &&
			r[5] === validated.meta.bossesDefeated &&
			r[6] === validated.meta.maxComboX10 &&
			(!isBossRush || r[7] === 1)
		);
	},

	getMinRunDurationMs(validated) {
		const sector =
			typeof validated.meta.sectorReached === 'number' ? validated.meta.sectorReached : 1;
		return computeMinNebulaRunMs(
			sector,
			validated.boardKey === 'boss-rush' ? 'boss-rush' : 'campaign'
		);
	},

	computeRankingContribution(scores: readonly GameScoreDoc[]) {
		const medalByDiff = new Map<string, NebulaMedal>();
		for (const row of scores) {
			if (!isDifficultyId(row.boardKey)) continue;
			const medal = evaluateNebulaMedal(row.value, row.boardKey);
			const prev = medalByDiff.get(row.boardKey) ?? 'none';
			medalByDiff.set(row.boardKey, bestNebulaMedal(prev, medal));
		}
		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		let arcadePoints = 0;
		for (const medal of medalByDiff.values()) {
			if (medal === 'gold') goldMedals += 1;
			else if (medal === 'silver') silverMedals += 1;
			else if (medal === 'bronze') bronzeMedals += 1;
			arcadePoints += medalPoints(medal);
		}
		return { arcadePoints, goldMedals, silverMedals, bronzeMedals };
	}
};
