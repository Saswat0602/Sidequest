import {
	ARENA_CODE,
	getShooterArena,
	isShooterArenaId,
	SHOOTER_ARENAS
} from '#lib/games/shooter/game/arenas.js';
import {
	bestShooterRank,
	BOSS_MINIONS_PER_WAVE,
	computeMinimumShooterRunMs,
	computeShooterMaxPlausibleScore,
	computeShooterRank,
	computeWaveTotalEnemies,
	evaluateShooterMedal,
	formatShooterScore,
	isShooterRank,
	SHOOTER_MAX_SESSION_MS,
	SHOOTER_MIN_RUN_DURATION_MS
} from '#lib/games/shooter/game/rules.js';
import type { ShooterMedal, ShooterRank } from '#lib/games/shooter/game/types.js';
import {
	bestShooterMedal,
	extractShooterMetrics,
	mergeShooterSaves,
	parseShooterSave,
	SHOOTER_MAX_SCORE,
	SHOOTER_SAVE_SCHEMA_VERSION,
	shooterSaveDescriptor
} from '#lib/games/shooter/progression/save.js';
import type { ShooterArenaRecord, ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

function envelope(state: ShooterSaveData) {
	return {
		state: state as unknown as Record<string, unknown>,
		resumeSummary: shooterSaveDescriptor.summarize(state)
	};
}

function medalPoints(medal: ShooterMedal): number {
	if (medal === 'gold') return 120;
	if (medal === 'silver') return 75;
	if (medal === 'bronze') return 40;
	return 15;
}

function minKillsThroughWaves(wavesCleared: number): number {
	let sum = 0;
	for (let w = 1; w <= wavesCleared; w++) {
		sum += computeWaveTotalEnemies(w);
	}
	return sum;
}

function reconcileShooterRecords(
	incomingRaw: Record<string, unknown>,
	existingRaw: Record<string, unknown> | null,
	scores: readonly GameScoreDoc[]
): ShooterSaveData {
	const incoming = parseShooterSave(incomingRaw);
	const existing = existingRaw ? parseShooterSave(existingRaw) : null;
	const nextRecords = { ...incoming.records };

	for (const arena of SHOOTER_ARENAS) {
		const prev = existing?.records[arena.id];
		let bestScore = prev?.bestScore ?? 0;
		let bestWave = prev?.bestWave ?? 1;
		let bestKills = prev?.bestKills ?? 0;
		let bestRank: ShooterRank = prev?.bestRank ?? 'none';
		let runs = Math.max(prev?.runs ?? 0, incoming.records[arena.id].runs);

		for (const row of scores) {
			if (row.boardKey !== arena.id) continue;
			if (row.value > bestScore && row.value <= SHOOTER_MAX_SCORE) {
				bestScore = row.value;
			}
			for (const w of [row.meta.wave, row.meta.bestWave]) {
				if (typeof w === 'number' && Number.isInteger(w) && w >= 1 && w <= 200) {
					bestWave = Math.max(bestWave, w);
				}
			}
			for (const k of [row.meta.kills, row.meta.bestKills]) {
				if (typeof k === 'number' && Number.isInteger(k) && k >= 0 && k <= 50_000) {
					bestKills = Math.max(bestKills, k);
				}
			}
			if (isShooterRank(row.meta.rank)) {
				bestRank = bestShooterRank(bestRank, row.meta.rank);
			}
			if (isShooterRank(row.meta.bestRank)) {
				bestRank = bestShooterRank(bestRank, row.meta.bestRank);
			}
			runs = Math.max(runs, 1);
		}

		const derived: ShooterArenaRecord = {
			bestScore,
			bestWave,
			bestKills,
			medal: bestScore > 0 ? evaluateShooterMedal(bestScore, arena.id) : 'none',
			bestRank,
			runs
		};
		nextRecords[arena.id] = derived;
	}

	return {
		schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
		selectedArenaId: incoming.selectedArenaId,
		selectedWeaponId: incoming.selectedWeaponId,
		fireMode: incoming.fireMode,
		muted: incoming.muted,
		records: nextRecords
	};
}

export const shooterServerPlugin: GameServerPlugin = {
	slug: 'shooter',
	schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		return envelope(parseShooterSave(raw));
	},

	mergeStates(incoming, existing) {
		return envelope(mergeShooterSaves(parseShooterSave(incoming), parseShooterSave(existing)));
	},

	reconcileState(incoming, existing, scores) {
		return envelope(reconcileShooterRecords(incoming, existing, scores));
	},

	extractMetrics(state) {
		return extractShooterMetrics(parseShooterSave(state));
	},

	validateScore(raw: unknown): ValidatedScoreInput | null {
		if (!isPlainRecord(raw) || !isPlainRecord(raw.meta)) return null;
		const arenaId = raw.meta.arenaId;
		if (!isShooterArenaId(arenaId) || raw.boardKey !== arenaId) return null;

		const score = raw.value;
		const { wave, wavesCleared, kills, critKills, barrelKills, durationMs, accuracyPct } = raw.meta;
		if (
			typeof score !== 'number' ||
			!Number.isInteger(score) ||
			score < 50 ||
			score > SHOOTER_MAX_SCORE
		) {
			return null;
		}
		if (
			typeof wave !== 'number' ||
			!Number.isInteger(wave) ||
			wave < 1 ||
			wave > 200 ||
			typeof wavesCleared !== 'number' ||
			!Number.isInteger(wavesCleared) ||
			wavesCleared < 0 ||
			wavesCleared > wave ||
			typeof kills !== 'number' ||
			!Number.isInteger(kills) ||
			kills < 1 ||
			kills > 50_000 ||
			typeof critKills !== 'number' ||
			!Number.isInteger(critKills) ||
			critKills < 0 ||
			critKills > kills ||
			typeof barrelKills !== 'number' ||
			!Number.isInteger(barrelKills) ||
			barrelKills < 0 ||
			barrelKills > kills ||
			typeof durationMs !== 'number' ||
			!Number.isInteger(durationMs) ||
			durationMs < SHOOTER_MIN_RUN_DURATION_MS ||
			durationMs > SHOOTER_MAX_SESSION_MS ||
			typeof accuracyPct !== 'number' ||
			!Number.isInteger(accuracyPct) ||
			accuracyPct < 0 ||
			accuracyPct > 100
		) {
			return null;
		}

		const clearedKills = minKillsThroughWaves(wavesCleared);
		const bossMinionCap = Math.floor(wave / 5) * BOSS_MINIONS_PER_WAVE;
		const maxKills =
			clearedKills + (wave > wavesCleared ? computeWaveTotalEnemies(wave) : 0) + bossMinionCap;
		if (wave > wavesCleared + 1 || kills < clearedKills || kills > maxKills) {
			return null;
		}

		const maxPossible = computeShooterMaxPlausibleScore(
			durationMs,
			wavesCleared,
			kills,
			critKills,
			barrelKills
		);
		if (score > maxPossible) return null;

		const rawPeakCombo = raw.meta.peakCombo;
		if (
			rawPeakCombo !== undefined &&
			(typeof rawPeakCombo !== 'number' ||
				!Number.isInteger(rawPeakCombo) ||
				rawPeakCombo < 0 ||
				rawPeakCombo > 20)
		) {
			return null;
		}
		if (raw.meta.rank !== undefined && !isShooterRank(raw.meta.rank)) {
			return null;
		}
		const peakCombo = typeof rawPeakCombo === 'number' ? rawPeakCombo : undefined;
		const canonicalRank =
			peakCombo !== undefined
				? computeShooterRank({ wave, wavesCleared, accuracyPct, peakCombo, kills })
				: undefined;
		// Reject forged or unverifiable rank claims
		if (
			raw.meta.rank !== undefined &&
			(canonicalRank === undefined || raw.meta.rank !== canonicalRank)
		) {
			return null;
		}

		const medal = evaluateShooterMedal(score, arenaId);
		return {
			boardKey: arenaId,
			direction: 'desc',
			value: score,
			formattedValue: formatShooterScore(score),
			pointsEarned: medalPoints(medal),
			meta: {
				arenaId,
				wave,
				wavesCleared,
				kills,
				critKills,
				barrelKills,
				durationMs,
				accuracyPct,
				medal,
				...(canonicalRank !== undefined ? { peakCombo, rank: canonicalRank } : {})
			}
		};
	},

	verifyReplay(raw: unknown, validated: ValidatedScoreInput): boolean {
		if (!isPlainRecord(raw)) return false;
		const arenaId = validated.meta.arenaId;
		if (!isShooterArenaId(arenaId)) return false;
		const arena = getShooterArena(arenaId);
		const requireReplay = validated.value >= arena.parMedals.bronze;

		if (raw.replay === undefined) return !requireReplay;
		if (!Array.isArray(raw.replay) || raw.replay.length !== 7) return false;
		for (const item of raw.replay) {
			if (typeof item !== 'number' || !Number.isInteger(item) || item < 0) return false;
		}

		const [arenaIdx, durationMs, wavesCleared, kills, critKills, barrelKills] =
			raw.replay as number[];
		const expectedIdx = ARENA_CODE[arenaId];
		return (
			arenaIdx === expectedIdx &&
			durationMs === validated.meta.durationMs &&
			wavesCleared === validated.meta.wavesCleared &&
			kills === validated.meta.kills &&
			critKills === validated.meta.critKills &&
			barrelKills === validated.meta.barrelKills
		);
	},

	getMinRunDurationMs(validated) {
		const wavesCleared =
			typeof validated.meta.wavesCleared === 'number' ? validated.meta.wavesCleared : 0;
		return computeMinimumShooterRunMs(wavesCleared);
	},

	mergeScoreMeta(best, submitted, previous) {
		let bestRank: ShooterRank = 'none';
		for (const candidate of [previous.bestRank, previous.rank, best.rank, submitted.rank]) {
			if (isShooterRank(candidate)) bestRank = bestShooterRank(bestRank, candidate);
		}
		let bestWave = 1;
		for (const candidate of [previous.bestWave, previous.wave, best.wave, submitted.wave]) {
			if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 1) {
				bestWave = Math.max(bestWave, Math.min(200, candidate));
			}
		}
		let bestKills = 0;
		for (const candidate of [previous.bestKills, previous.kills, best.kills, submitted.kills]) {
			if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 0) {
				bestKills = Math.max(bestKills, Math.min(50_000, candidate));
			}
		}
		return {
			...best,
			bestWave,
			bestKills,
			...(bestRank !== 'none' ? { bestRank } : {})
		};
	},

	computeRankingContribution(scores: readonly GameScoreDoc[]) {
		const medalByArena = new Map<string, ShooterMedal>();
		for (const row of scores) {
			if (!isShooterArenaId(row.boardKey)) continue;
			const medal = evaluateShooterMedal(row.value, row.boardKey);
			const prev = medalByArena.get(row.boardKey) ?? 'none';
			medalByArena.set(row.boardKey, bestShooterMedal(prev, medal));
		}

		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		let arcadePoints = 0;
		for (const medal of medalByArena.values()) {
			if (medal === 'gold') goldMedals += 1;
			else if (medal === 'silver') silverMedals += 1;
			else if (medal === 'bronze') bronzeMedals += 1;
			arcadePoints += medalPoints(medal);
		}
		return { arcadePoints, goldMedals, silverMedals, bronzeMedals };
	}
};
