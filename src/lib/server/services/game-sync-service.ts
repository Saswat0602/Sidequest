import type {
	AccountOverviewResponse,
	GameResumeSummaryItem,
	GameScoreRow,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { verifyRunToken } from '#lib/server/games/anti-cheat.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import {
	GLOBAL_RANKING_VERSION,
	type GameScoreDoc,
	type GameStateDoc,
	type GlobalLeaderboardRepository,
	type GlobalRankingDoc,
	type UnifiedGameRepository
} from '#lib/server/repositories/types.js';

const MAX_STATE_BYTES = 64 * 1024;
const MAX_WRITE_ATTEMPTS = 5;

async function recomputeGlobalRanking(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	gameSlug: string,
	plugin: GameServerPlugin
): Promise<boolean> {
	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await globalRepo.getUserRanking(user.id);
		const scores = await gamesRepo.listUserGameScores(user.id, gameSlug);
		const contribution = plugin.computeRankingContribution(scores);
		const perGamePoints = { ...existing?.perGamePoints, [gameSlug]: contribution.arcadePoints };
		const points = Object.values(perGamePoints);
		const doc: GlobalRankingDoc = {
			rankingVersion: GLOBAL_RANKING_VERSION,
			revision: (existing?.revision ?? 0) + 1,
			userId: user.id,
			handle: user.handle,
			arcadePoints: points.reduce((sum, value) => sum + value, 0),
			goldMedals: contribution.goldMedals ?? existing?.goldMedals ?? 0,
			silverMedals: contribution.silverMedals ?? existing?.silverMedals ?? 0,
			bronzeMedals: contribution.bronzeMedals ?? existing?.bronzeMedals ?? 0,
			raceWins: contribution.raceWins ?? existing?.raceWins ?? 0,
			perGamePoints,
			gamesPlayed: points.filter((value) => value > 0).length,
			updatedAt: new Date()
		};
		if (await globalRepo.upsertRanking(doc, existing?.revision ?? null)) return true;
	}
	return false;
}

export type UnifiedStateSyncResult =
	| { readonly ok: true; readonly doc: GameStateDoc }
	| { readonly ok: false; readonly status: 400 | 404 | 409 | 413; readonly error: string };

export async function loadUnifiedGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string
): Promise<UnifiedStateSyncResult> {
	const plugin = getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const existing = await gamesRepo.getGameState(user.id, slug);
	if (existing) {
		return { ok: true, doc: existing };
	}

	const defaultValidated = plugin.validateState({});
	if (!defaultValidated) {
		return { ok: false, status: 400, error: 'Unable to initialize default state.' };
	}
	return {
		ok: true,
		doc: {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: defaultValidated.resumeSummary,
			state: defaultValidated.state,
			updatedAt: new Date()
		}
	};
}

export async function syncUnifiedGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string,
	rawJson: string
): Promise<UnifiedStateSyncResult> {
	const plugin = getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };
	if (Buffer.byteLength(rawJson, 'utf8') > MAX_STATE_BYTES) {
		return { ok: false, status: 413, error: 'Save payload exceeds 64 KB limit.' };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(rawJson);
	} catch {
		return { ok: false, status: 400, error: 'Malformed JSON payload.' };
	}

	const validated = plugin.validateState(parsed);
	if (!validated) {
		return { ok: false, status: 400, error: 'Invalid game state payload.' };
	}

	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await gamesRepo.getGameState(user.id, slug);
		const merged = existing
			? plugin.mergeStates(validated.state, existing.state)
			: { state: validated.state, resumeSummary: validated.resumeSummary };

		const nextDoc: GameStateDoc = {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: merged.resumeSummary,
			state: merged.state,
			revision: (existing?.revision ?? 0) + 1,
			updatedAt: new Date()
		};
		if (!(await gamesRepo.saveGameState(nextDoc, existing?.revision ?? null))) continue;
		return { ok: true, doc: nextDoc };
	}
	return { ok: false, status: 409, error: 'Save changed concurrently. Retry sync.' };
}

export type UnifiedScoreResult =
	| { readonly ok: true; readonly isNewBest: boolean; readonly rows: readonly GameScoreRow[] }
	| { readonly ok: false; readonly status: 400 | 404 | 409; readonly error: string };

export interface ScoreAntiCheatOptions {
	readonly secret: string;
	readonly requireRunToken?: boolean;
	readonly nowMs?: number;
}

export async function submitUnifiedGameScore(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	slug: string,
	rawScore: unknown,
	antiCheat?: ScoreAntiCheatOptions
): Promise<UnifiedScoreResult> {
	const plugin = getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const validated = plugin.validateScore(rawScore);
	if (!validated) {
		return { ok: false, status: 400, error: 'Score submission failed validation checks.' };
	}

	if (antiCheat?.requireRunToken && plugin.getMinRunDurationMs) {
		const token = isPlainRecord(rawScore) ? rawScore.runToken : undefined;
		const minDurationMs = plugin.getMinRunDurationMs(validated);
		const check = verifyRunToken(token, user.id, slug, antiCheat.secret, minDurationMs, {
			nowMs: antiCheat.nowMs
		});
		if (!check.ok) {
			return { ok: false, status: 400, error: check.reason };
		}
	}

	const sortKey = validated.direction === 'asc' ? validated.value : -validated.value;
	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const prev = await gamesRepo.getUserScore(user.id, slug, validated.boardKey);
		const isNewBest = !prev || sortKey < prev.sortKey;

		const best: GameScoreDoc = isNewBest
			? {
					userId: user.id,
					handle: user.handle,
					gameSlug: slug,
					boardKey: validated.boardKey,
					direction: validated.direction,
					value: validated.value,
					sortKey,
					formattedValue: validated.formattedValue,
					pointsEarned: validated.pointsEarned,
					meta: validated.meta,
					revision: (prev?.revision ?? 0) + 1,
					updatedAt: new Date()
				}
			: {
					...prev,
					handle: user.handle,
					pointsEarned: Math.max(prev.pointsEarned, validated.pointsEarned),
					revision: (prev.revision ?? 0) + 1
				};

		const scoreDoc: GameScoreDoc = {
			...best,
			meta: plugin.mergeScoreMeta?.(best.meta, validated.meta, prev?.meta ?? {}) ?? best.meta
		};
		if (!(await gamesRepo.upsertGameScore(scoreDoc, prev?.revision ?? null))) continue;
		if (
			plugin.affectsGlobalRanking !== false &&
			!(await recomputeGlobalRanking(gamesRepo, globalRepo, user, slug, plugin))
		) {
			return { ok: false, status: 409, error: 'Ranking changed concurrently. Retry submission.' };
		}
		const rows = await gamesRepo.getLeaderboard(slug, validated.boardKey, 15);
		return { ok: true, isNewBest, rows };
	}
	return { ok: false, status: 409, error: 'Score changed concurrently. Retry submission.' };
}

export async function fetchAccountOverview(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser
): Promise<AccountOverviewResponse> {
	const [states, ranking] = await Promise.all([
		gamesRepo.listUserGameStates(user.id),
		globalRepo.getUserRanking(user.id)
	]);

	const summaries: Record<string, GameResumeSummaryItem> = {};
	for (const st of states) {
		const plugin = getGameServerPlugin(st.gameSlug);
		const rawMetrics = plugin?.extractMetrics?.(st.state);
		summaries[st.gameSlug] = {
			gameSlug: st.gameSlug,
			resumeSummary: st.resumeSummary,
			updatedAt: st.updatedAt.toISOString(),
			...(rawMetrics
				? {
						metrics: {
							...rawMetrics,
							lastPlayed: st.updatedAt.toISOString()
						}
					}
				: {})
		};
	}

	return {
		online: true,
		user,
		summaries,
		globalPoints: ranking?.rankingVersion === GLOBAL_RANKING_VERSION ? ranking.arcadePoints : 0
	};
}
