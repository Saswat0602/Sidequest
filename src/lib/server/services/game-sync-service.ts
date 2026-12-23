import type { GameScoreRow, PublicUser } from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import {
	type SignedRunClaims,
	consumeRunToken,
	releaseRunToken,
	verifyRunToken
} from '#lib/server/games/anti-cheat.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import {
	type GamePeriodScoreDoc,
	type GameScoreDoc,
	type GameStateDoc,
	type GlobalLeaderboardRepository,
	type LeaderboardPeriodBucket,
	type RunTokenRepository,
	type UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	getLeaderboardBucketKey,
	getPeriodBucketExpiry
} from '#lib/server/services/game-sync-validation.js';
import { preserveProgressCounters } from '#lib/server/services/game-save-merge.js';
import {
	fetchAccountOverview,
	queryGlobalLeaderboard,
	queryUnifiedGameLeaderboard,
	recomputeGlobalRanking
} from '#lib/server/services/leaderboard-query-service.js';

export {
	loadUnifiedGameState,
	syncUnifiedGameState,
	type UnifiedStateSyncResult
} from '#lib/server/services/game-state-service.js';

export { fetchAccountOverview, queryGlobalLeaderboard, queryUnifiedGameLeaderboard };

const MAX_WRITE_ATTEMPTS = 5;
const MAX_RECENT_SUBMISSIONS = 20;
const SUBMISSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export function parseSubmissionId(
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

async function refreshAuthoritativeGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string,
	plugin: GameServerPlugin
): Promise<boolean> {
	if (!plugin.reconcileState) return true;
	const scores = await gamesRepo.listUserGameScores(user.id, slug);
	const defaultValidated = plugin.validateState({});
	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await gamesRepo.getGameState(user.id, slug);
		const baseState = existing?.state ?? defaultValidated?.state;
		if (!baseState) return true;
		const next = preserveProgressCounters(
			plugin,
			plugin.reconcileState(baseState, existing?.state ?? null, scores),
			baseState
		);
		const metrics = plugin.extractMetrics?.(next.state);
		const doc: GameStateDoc = {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: next.resumeSummary,
			...(metrics ? { metrics } : {}),
			state: next.state,
			...(existing?.lastSaveRevision ? { lastSaveRevision: existing.lastSaveRevision } : {}),
			...(existing?.preferenceWriters ? { preferenceWriters: existing.preferenceWriters } : {}),
			revision: (existing?.revision ?? 0) + 1,
			updatedAt: new Date()
		};
		if (await gamesRepo.saveGameState(doc, existing?.revision ?? null)) return true;
	}
	return false;
}

export type UnifiedScoreResult =
	| {
			readonly ok: true;
			readonly isNewBest: boolean;
			readonly rows: readonly GameScoreRow[];
			readonly boardKey: string;
			readonly acceptedAt?: Date;
	  }
	| ScoreSubmissionError;

export interface ScoreSubmissionError {
	readonly ok: false;
	readonly status: 400 | 404 | 409 | 503;
	readonly error: string;
	readonly retryable?: boolean;
}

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
	isNewBest: boolean,
	acceptedAt?: Date
): Promise<UnifiedScoreResult> {
	if (!(await refreshAuthoritativeGameState(gamesRepo, user, slug, plugin))) {
		return { ok: false, status: 409, error: 'Progress changed concurrently. Retry submission.' };
	}
	if (
		plugin.affectsGlobalRanking !== false &&
		!(await recomputeGlobalRanking(gamesRepo, globalRepo, user, slug, plugin))
	) {
		return { ok: false, status: 409, error: 'Ranking changed concurrently. Retry submission.' };
	}
	const rows = await gamesRepo.getLeaderboard(slug, boardKey, 15);
	return { ok: true, isNewBest, rows, boardKey, acceptedAt };
}

async function upsertSinglePeriodBucket(input: {
	readonly gamesRepo: UnifiedGameRepository;
	readonly user: PublicUser;
	readonly slug: string;
	readonly plugin: GameServerPlugin;
	readonly validated: NonNullable<ReturnType<GameServerPlugin['validateScore']>>;
	readonly sortKey: number;
	readonly period: LeaderboardPeriodBucket;
	readonly now: Date;
}): Promise<boolean> {
	const { gamesRepo, user, slug, plugin, validated, sortKey, period, now } = input;
	if (!gamesRepo.getUserPeriodScore || !gamesRepo.upsertPeriodScore) return true;
	const bucketKey = getLeaderboardBucketKey(period, now);
	const expiresAt = getPeriodBucketExpiry(period, now);

	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const prev = await gamesRepo.getUserPeriodScore(
			user.id,
			slug,
			validated.boardKey,
			period,
			bucketKey
		);
		const isNewPeriodBest = !prev || sortKey < prev.sortKey;
		const baseDoc: GamePeriodScoreDoc = isNewPeriodBest
			? {
					userId: user.id,
					handle: user.handle,
					gameSlug: slug,
					boardKey: validated.boardKey,
					period,
					bucketKey,
					expiresAt,
					direction: validated.direction,
					value: validated.value,
					sortKey,
					formattedValue: validated.formattedValue,
					pointsEarned: validated.pointsEarned,
					meta: validated.meta,
					revision: (prev?.revision ?? 0) + 1,
					updatedAt: now
				}
			: {
					...prev,
					handle: user.handle,
					expiresAt,
					pointsEarned: Math.max(prev.pointsEarned, validated.pointsEarned),
					revision: (prev.revision ?? 0) + 1
				};

		const nextDoc: GamePeriodScoreDoc = {
			...baseDoc,
			meta: plugin.mergeScoreMeta?.(baseDoc.meta, validated.meta, prev?.meta ?? {}) ?? baseDoc.meta
		};
		if (await gamesRepo.upsertPeriodScore(nextDoc, prev?.revision ?? null)) return true;
	}
	return false;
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
	readonly nowMs?: number;
}): Promise<UnifiedScoreResult> {
	const { gamesRepo, globalRepo, user, slug, plugin, validated, submissionId, claimedRunId } =
		input;
	const sortKey = validated.direction === 'asc' ? validated.value : -validated.value;
	const now = input.nowMs !== undefined ? new Date(input.nowMs) : new Date();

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
					updatedAt: now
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

		for (const period of ['daily', 'weekly'] as const) {
			if (!(await upsertSinglePeriodBucket({ ...input, sortKey, period, now }))) {
				return {
					ok: false,
					status: 409,
					error: 'Period score changed concurrently. Retry submission.'
				};
			}
		}

		return finalizeScoreResponse(
			gamesRepo,
			globalRepo,
			user,
			slug,
			validated.boardKey,
			plugin,
			isNewBest,
			now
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
	const prepared = await prepareGameScore(user, slug, rawScore, antiCheat);
	if (!prepared.ok) return prepared;
	return commitGameScore(gamesRepo, globalRepo, prepared, antiCheat?.runTokenRepo);
}

interface PreparedScore {
	readonly ok: true;
	readonly user: PublicUser;
	readonly slug: string;
	readonly plugin: GameServerPlugin;
	readonly validated: ValidatedScoreInput;
	readonly submissionId: string | null;
	readonly claims: SignedRunClaims | null;
	readonly nowMs?: number;
}

export async function prepareGameScore(
	user: PublicUser,
	slug: string,
	rawScore: unknown,
	antiCheat?: ScoreAntiCheatOptions
): Promise<PreparedScore | ScoreSubmissionError> {
	const plugin = await getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const simulation = plugin.replaySimulation;
	let validated =
		simulation && antiCheat?.requireRunToken
			? simulation.validateSummary(rawScore)
			: plugin.validateScore(rawScore);
	if (!validated) {
		return { ok: false, status: 400, error: 'Score submission failed validation checks.' };
	}

	const parsedSubmission = parseSubmissionId(rawScore);
	if (!parsedSubmission.ok) {
		return { ok: false, status: 400, error: 'Invalid score submission identifier.' };
	}
	const { submissionId } = parsedSubmission;

	let claimedClaims: ReturnType<typeof verifyRunToken> | null = null;
	if (antiCheat?.requireRunToken && (simulation || plugin.getMinRunDurationMs)) {
		if (!simulation && plugin.verifyReplay && !plugin.verifyReplay(rawScore, validated)) {
			return { ok: false, status: 400, error: 'Run replay verification failed.' };
		}
		const token = isPlainRecord(rawScore) ? rawScore.runToken : undefined;
		const minDurationMs = plugin.getMinRunDurationMs?.(validated) ?? 0;
		claimedClaims = verifyRunToken(token, user.id, slug, antiCheat.secret, minDurationMs, {
			nowMs: antiCheat.nowMs,
			consume: false,
			expectedBoardKey: validated.boardKey
		});
		if (!claimedClaims.ok) {
			return { ok: false, status: 400, error: claimedClaims.reason };
		}

		if (simulation) {
			const claims = claimedClaims.claims;
			if (
				claims.boardKey !== validated.boardKey ||
				claims.simulationVersion !== simulation.version ||
				!claims.runId
			) {
				return { ok: false, status: 400, error: 'This run needs a current stage session.' };
			}
			let result: number | null;
			try {
				result = await simulation.deriveValue(rawScore, validated.boardKey, claims.runId);
			} catch {
				return {
					ok: false,
					status: 503,
					retryable: true,
					error: 'Replay verification is busy. Retry shortly.'
				};
			}
			if (result !== validated.value)
				return { ok: false, status: 400, error: 'Run replay verification failed.' };
			validated = {
				...validated,
				value: result,
				meta: { ...validated.meta, verifiedVersion: simulation.version }
			};
		}
	}
	return {
		ok: true,
		user,
		slug,
		plugin,
		validated,
		submissionId,
		claims: claimedClaims?.claims ?? null,
		nowMs: antiCheat?.nowMs
	};
}

export async function commitGameScore(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	prepared: PreparedScore,
	runTokenRepo?: RunTokenRepository
): Promise<UnifiedScoreResult> {
	const { user, slug, plugin, validated, submissionId, claims, nowMs } = prepared;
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
	if (claims) {
		if (!(await consumeRunToken(claims, runTokenRepo))) {
			return {
				ok: false,
				status: 409,
				error: 'Run session token was already submitted.',
				retryable: false
			};
		}
		claimedRunId = claims.runId;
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
		runTokenRepo,
		nowMs
	});
}
