import type {
	AccountOverviewResponse,
	GameResumeSummaryItem,
	GameScoreRow,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { consumeRunToken, releaseRunToken, verifyRunToken } from '#lib/server/games/anti-cheat.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import {
	GLOBAL_RANKING_VERSION,
	type GameScoreDoc,
	type GameStateDoc,
	type GlobalLeaderboardRepository,
	type GlobalRankingBreakdown,
	type GlobalRankingDoc,
	type RunTokenRepository,
	type UnifiedGameRepository
} from '#lib/server/repositories/types.js';

const MAX_STATE_BYTES = 64 * 1024;
const MAX_WRITE_ATTEMPTS = 5;
const MAX_RECENT_SUBMISSIONS = 20;
const SUBMISSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

function parseSubmissionId(
	raw: unknown
): { readonly ok: true; readonly submissionId: string | null } | { readonly ok: false } {
	if (!isPlainRecord(raw) || raw.submissionId === undefined) {
		return { ok: true, submissionId: null };
	}
	if (typeof raw.submissionId !== 'string') return { ok: false };
	const trimmed = raw.submissionId.trim();
	return SUBMISSION_ID_REGEX.test(trimmed) ? { ok: true, submissionId: trimmed } : { ok: false };
}

function appendSubmissionId(
	existing: readonly string[] | undefined,
	submissionId: string | null
): readonly string[] | undefined {
	if (!submissionId) return existing;
	const deduped = (existing ?? []).filter((id) => id !== submissionId);
	return [...deduped.slice(-(MAX_RECENT_SUBMISSIONS - 1)), submissionId];
}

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
		const perGamePoints: Record<string, number> = {
			...existing?.perGamePoints,
			[gameSlug]: contribution.arcadePoints
		};
		const perGameBreakdown: Record<string, GlobalRankingBreakdown> = {
			...existing?.perGameBreakdown,
			[gameSlug]: contribution
		};

		let arcadePoints = 0;
		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		let raceWins = 0;
		let gamesPlayed = 0;

		for (const [slugKey, pts] of Object.entries(perGamePoints)) {
			const entry = perGameBreakdown[slugKey];
			const effectivePts = entry?.arcadePoints ?? pts;
			arcadePoints += effectivePts;
			goldMedals += entry?.goldMedals ?? 0;
			silverMedals += entry?.silverMedals ?? 0;
			bronzeMedals += entry?.bronzeMedals ?? 0;
			raceWins += entry?.raceWins ?? 0;
			if (effectivePts > 0) gamesPlayed += 1;
		}

		const doc: GlobalRankingDoc = {
			rankingVersion: GLOBAL_RANKING_VERSION,
			revision: (existing?.revision ?? 0) + 1,
			userId: user.id,
			handle: user.handle,
			arcadePoints,
			goldMedals,
			silverMedals,
			bronzeMedals,
			raceWins,
			perGamePoints,
			perGameBreakdown,
			gamesPlayed,
			updatedAt: new Date()
		};
		if (await globalRepo.upsertRanking(doc, existing?.revision ?? null)) return true;
	}
	return false;
}

async function refreshAuthoritativeGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string,
	plugin: GameServerPlugin
): Promise<void> {
	if (!plugin.reconcileState) return;
	const scores = await gamesRepo.listUserGameScores(user.id, slug);
	const defaultValidated = plugin.validateState({});
	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await gamesRepo.getGameState(user.id, slug);
		const baseState = existing?.state ?? defaultValidated?.state;
		if (!baseState) return;
		const next = plugin.reconcileState(baseState, existing?.state ?? null, scores);
		const doc: GameStateDoc = {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: next.resumeSummary,
			state: next.state,
			revision: (existing?.revision ?? 0) + 1,
			updatedAt: new Date()
		};
		if (await gamesRepo.saveGameState(doc, existing?.revision ?? null)) return;
	}
}

export type UnifiedStateSyncResult =
	| { readonly ok: true; readonly doc: GameStateDoc }
	| { readonly ok: false; readonly status: 400 | 404 | 409 | 413; readonly error: string };

export async function loadUnifiedGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string
): Promise<UnifiedStateSyncResult> {
	const plugin = await getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const existing = await gamesRepo.getGameState(user.id, slug);
	if (existing) {
		if (plugin.reconcileState) {
			const verifiedScores = await gamesRepo.listUserGameScores(user.id, slug);
			const reconciled = plugin.reconcileState(existing.state, existing.state, verifiedScores);
			return {
				ok: true,
				doc: {
					...existing,
					state: reconciled.state,
					resumeSummary: reconciled.resumeSummary
				}
			};
		}
		return { ok: true, doc: existing };
	}

	const defaultValidated = plugin.validateState({});
	if (!defaultValidated) {
		return { ok: false, status: 400, error: 'Unable to initialize default state.' };
	}
	const initialState = plugin.reconcileState
		? plugin.reconcileState(
				defaultValidated.state,
				null,
				await gamesRepo.listUserGameScores(user.id, slug)
			)
		: defaultValidated;
	return {
		ok: true,
		doc: {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: initialState.resumeSummary,
			state: initialState.state,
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
	const plugin = await getGameServerPlugin(slug);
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

	const verifiedScores = plugin.reconcileState
		? await gamesRepo.listUserGameScores(user.id, slug)
		: [];

	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await gamesRepo.getGameState(user.id, slug);
		const merged = plugin.reconcileState
			? plugin.reconcileState(validated.state, existing?.state ?? null, verifiedScores)
			: existing
				? plugin.mergeStates(validated.state, existing.state)
				: { state: validated.state, resumeSummary: validated.resumeSummary };

		if (Buffer.byteLength(JSON.stringify(merged.state), 'utf8') > MAX_STATE_BYTES) {
			return { ok: false, status: 413, error: 'Merged save payload exceeds 64 KB limit.' };
		}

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
	readonly runTokenRepo?: RunTokenRepository;
	readonly nowMs?: number;
}

async function finalizeScoreResponse(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	slug: string,
	boardKey: string,
	plugin: GameServerPlugin,
	isNewBest: boolean
): Promise<UnifiedScoreResult> {
	await refreshAuthoritativeGameState(gamesRepo, user, slug, plugin);
	if (
		plugin.affectsGlobalRanking !== false &&
		!(await recomputeGlobalRanking(gamesRepo, globalRepo, user, slug, plugin))
	) {
		return { ok: false, status: 409, error: 'Ranking changed concurrently. Retry submission.' };
	}
	const rows = await gamesRepo.getLeaderboard(slug, boardKey, 15);
	return { ok: true, isNewBest, rows };
}

async function persistScoreWithOccRetry(input: {
	readonly gamesRepo: UnifiedGameRepository;
	readonly globalRepo: GlobalLeaderboardRepository;
	readonly user: PublicUser;
	readonly slug: string;
	readonly plugin: GameServerPlugin;
	readonly validated: NonNullable<ReturnType<GameServerPlugin['validateScore']>>;
	readonly submissionId: string | null;
	readonly claimedRunId: string | null;
	readonly runTokenRepo?: RunTokenRepository;
}): Promise<UnifiedScoreResult> {
	const { gamesRepo, globalRepo, user, slug, plugin, validated, submissionId, claimedRunId } =
		input;
	const sortKey = validated.direction === 'asc' ? validated.value : -validated.value;

	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const prev = await gamesRepo.getUserScore(user.id, slug, validated.boardKey);
		if (submissionId && prev?.recentSubmissionIds?.includes(submissionId)) {
			if (claimedRunId) await releaseRunToken(claimedRunId, input.runTokenRepo);
			return finalizeScoreResponse(
				gamesRepo,
				globalRepo,
				user,
				slug,
				validated.boardKey,
				plugin,
				false
			);
		}

		const isNewBest = !prev || sortKey < prev.sortKey;
		const nextSubmissionIds = appendSubmissionId(prev?.recentSubmissionIds, submissionId);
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
					...(nextSubmissionIds ? { recentSubmissionIds: nextSubmissionIds } : {}),
					meta: validated.meta,
					revision: (prev?.revision ?? 0) + 1,
					updatedAt: new Date()
				}
			: {
					...prev,
					handle: user.handle,
					pointsEarned: Math.max(prev.pointsEarned, validated.pointsEarned),
					...(nextSubmissionIds ? { recentSubmissionIds: nextSubmissionIds } : {}),
					revision: (prev.revision ?? 0) + 1
				};

		const scoreDoc: GameScoreDoc = {
			...best,
			meta: plugin.mergeScoreMeta?.(best.meta, validated.meta, prev?.meta ?? {}) ?? best.meta
		};
		if (!(await gamesRepo.upsertGameScore(scoreDoc, prev?.revision ?? null))) continue;
		return finalizeScoreResponse(
			gamesRepo,
			globalRepo,
			user,
			slug,
			validated.boardKey,
			plugin,
			isNewBest
		);
	}

	if (claimedRunId) await releaseRunToken(claimedRunId, input.runTokenRepo);
	return { ok: false, status: 409, error: 'Score changed concurrently. Retry submission.' };
}

export async function submitUnifiedGameScore(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	slug: string,
	rawScore: unknown,
	antiCheat?: ScoreAntiCheatOptions
): Promise<UnifiedScoreResult> {
	const plugin = await getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const validated = plugin.validateScore(rawScore);
	if (!validated) {
		return { ok: false, status: 400, error: 'Score submission failed validation checks.' };
	}

	const parsedSubmission = parseSubmissionId(rawScore);
	if (!parsedSubmission.ok) {
		return { ok: false, status: 400, error: 'Invalid score submission identifier.' };
	}
	const { submissionId } = parsedSubmission;

	let claimedClaims: ReturnType<typeof verifyRunToken> | null = null;
	if (antiCheat?.requireRunToken && plugin.getMinRunDurationMs) {
		if (plugin.verifyReplay && !plugin.verifyReplay(rawScore, validated)) {
			return { ok: false, status: 400, error: 'Run replay verification failed.' };
		}
		const token = isPlainRecord(rawScore) ? rawScore.runToken : undefined;
		const minDurationMs = plugin.getMinRunDurationMs(validated);
		claimedClaims = verifyRunToken(token, user.id, slug, antiCheat.secret, minDurationMs, {
			nowMs: antiCheat.nowMs,
			consume: false,
			expectedBoardKey: validated.boardKey
		});
		if (!claimedClaims.ok) {
			return { ok: false, status: 400, error: claimedClaims.reason };
		}
	}

	if (submissionId) {
		const recorded = await gamesRepo.getUserScore(user.id, slug, validated.boardKey);
		if (recorded?.recentSubmissionIds?.includes(submissionId)) {
			return finalizeScoreResponse(
				gamesRepo,
				globalRepo,
				user,
				slug,
				validated.boardKey,
				plugin,
				false
			);
		}
	}

	let claimedRunId: string | null = null;
	if (claimedClaims?.ok) {
		if (!(await consumeRunToken(claimedClaims.claims, antiCheat?.runTokenRepo))) {
			return { ok: false, status: 409, error: 'Run session token was already submitted.' };
		}
		claimedRunId = claimedClaims.claims.runId;
	}

	return persistScoreWithOccRetry({
		gamesRepo,
		globalRepo,
		user,
		slug,
		plugin,
		validated,
		submissionId,
		claimedRunId,
		runTokenRepo: antiCheat?.runTokenRepo
	});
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

	const plugins = await Promise.all(states.map((st) => getGameServerPlugin(st.gameSlug)));
	const summaries: Record<string, GameResumeSummaryItem> = {};
	for (let i = 0; i < states.length; i += 1) {
		const st = states[i];
		const rawMetrics = plugins[i]?.extractMetrics?.(st.state);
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
