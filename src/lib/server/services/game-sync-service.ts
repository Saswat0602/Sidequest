import type {
	AccountOverviewResponse,
	GameResumeSummaryItem,
	GameScoreRow,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import type {
	GameScoreDoc,
	GameStateDoc,
	GlobalLeaderboardRepository,
	GlobalRankingDoc,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';

const MAX_STATE_BYTES = 64 * 1024;

async function recomputeGlobalRanking(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	gameSlug: string
): Promise<GlobalRankingDoc> {
	const plugin = getGameServerPlugin(gameSlug);
	const existingGlobal = await globalRepo.getUserRanking(user.id);
	const perGamePoints: Record<string, number> = { ...(existingGlobal?.perGamePoints ?? {}) };

	let goldMedals = existingGlobal?.goldMedals ?? 0;
	let silverMedals = existingGlobal?.silverMedals ?? 0;
	let bronzeMedals = existingGlobal?.bronzeMedals ?? 0;
	let raceWins = existingGlobal?.raceWins ?? 0;

	if (plugin) {
		const [stateDoc, scores] = await Promise.all([
			gamesRepo.getGameState(user.id, gameSlug),
			gamesRepo.listUserGameScores(user.id, gameSlug)
		]);
		const contrib = plugin.computeRankingContribution(stateDoc?.state ?? null, scores);
		perGamePoints[gameSlug] = contrib.arcadePoints;
		if (gameSlug === 'kerb-racing') {
			goldMedals = contrib.goldMedals ?? 0;
			silverMedals = contrib.silverMedals ?? 0;
			bronzeMedals = contrib.bronzeMedals ?? 0;
			raceWins = contrib.raceWins ?? 0;
		}
	}

	const totalPoints = Object.values(perGamePoints).reduce((sum, pts) => sum + pts, 0);
	const gamesPlayed = Object.values(perGamePoints).filter((pts) => pts > 0).length;

	const doc: GlobalRankingDoc = {
		userId: user.id,
		handle: user.handle,
		arcadePoints: totalPoints,
		goldMedals,
		silverMedals,
		bronzeMedals,
		raceWins,
		perGamePoints,
		gamesPlayed,
		updatedAt: new Date()
	};
	await globalRepo.upsertRanking(doc);
	return doc;
}

export type UnifiedStateSyncResult =
	| { readonly ok: true; readonly doc: GameStateDoc }
	| { readonly ok: false; readonly status: 400 | 404 | 413; readonly error: string };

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
	globalRepo: GlobalLeaderboardRepository,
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
		updatedAt: new Date()
	};
	await gamesRepo.saveGameState(nextDoc);
	await recomputeGlobalRanking(gamesRepo, globalRepo, user, slug);

	return { ok: true, doc: nextDoc };
}

export type UnifiedScoreResult =
	| { readonly ok: true; readonly isNewBest: boolean; readonly rows: readonly GameScoreRow[] }
	| { readonly ok: false; readonly status: 400 | 404; readonly error: string };

export async function submitUnifiedGameScore(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	slug: string,
	rawScore: unknown
): Promise<UnifiedScoreResult> {
	const plugin = getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const validated = plugin.validateScore(rawScore);
	if (!validated) {
		return { ok: false, status: 400, error: 'Score submission failed validation checks.' };
	}

	const sortKey = validated.direction === 'asc' ? validated.value : -validated.value;
	const prev = await gamesRepo.getUserScore(user.id, slug, validated.boardKey);
	const isNewBest = !prev || sortKey < prev.sortKey;

	const scoreDoc: GameScoreDoc = isNewBest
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
				updatedAt: new Date()
			}
		: {
				...prev,
				handle: user.handle,
				pointsEarned: Math.max(prev.pointsEarned, validated.pointsEarned),
				updatedAt: new Date()
			};

	await gamesRepo.upsertGameScore(scoreDoc);
	await recomputeGlobalRanking(gamesRepo, globalRepo, user, slug);
	const rows = await gamesRepo.getLeaderboard(slug, validated.boardKey, 15);
	return { ok: true, isNewBest, rows };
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
		summaries[st.gameSlug] = {
			gameSlug: st.gameSlug,
			resumeSummary: st.resumeSummary,
			updatedAt: st.updatedAt.toISOString()
		};
	}

	return {
		online: true,
		user,
		summaries,
		globalPoints: ranking?.arcadePoints ?? 0
	};
}

