import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import type {
	ScoreReceiptDoc,
	ScoreTransactionRepository,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	parseSubmissionId,
	prepareGameScore,
	commitGameScore,
	type ScoreAntiCheatOptions,
	type ScoreSubmissionError,
	type UnifiedScoreResult
} from '#lib/server/services/game-sync-service.js';
import { getLeaderboardBucketKey } from '#lib/server/services/game-sync-validation.js';

class RejectedScoreSubmission extends Error {
	constructor(readonly result: ScoreSubmissionError) {
		super(result.error);
	}
}

async function acknowledgedScore(
	games: UnifiedGameRepository,
	receipt: ScoreReceiptDoc
): Promise<UnifiedScoreResult> {
	return {
		ok: true,
		isNewBest: receipt.isNewBest,
		boardKey: receipt.boardKey,
		rows: await games.getLeaderboard(receipt.gameSlug, receipt.boardKey, 15)
	};
}

export async function submitScoreTransaction(input: {
	readonly transactions: ScoreTransactionRepository;
	readonly games: UnifiedGameRepository;
	readonly user: PublicUser;
	readonly gameSlug: string;
	readonly submission: unknown;
	readonly antiCheat: Omit<ScoreAntiCheatOptions, 'runTokenRepo'>;
}): Promise<UnifiedScoreResult> {
	const { transactions, games, user, gameSlug, submission, antiCheat } = input;
	const parsed = parseSubmissionId(submission);
	if (!parsed.ok) return { ok: false, status: 400, error: 'Invalid score submission identifier.' };
	const key = parsed.submissionId
		? { userId: user.id, gameSlug, submissionId: parsed.submissionId }
		: null;
	const nowMs = antiCheat.nowMs ?? Date.now();
	if (key) {
		const prior = await transactions.getReceipt(key);
		if (prior) return acknowledgedScore(games, prior);
	}

	const prepared = await prepareGameScore(user, gameSlug, submission, { ...antiCheat, nowMs });
	if (!prepared.ok) return prepared;
	try {
		return await transactions.transact(async (scope) => {
			if (key) {
				const prior = await scope.getReceipt(key);
				if (prior) return acknowledgedScore(scope.games, prior);
			}
			await scope.fenceUser(user.id);
			const result = await commitGameScore(scope.games, scope.rankings, prepared, scope.runTokens);
			if (!result.ok) throw new RejectedScoreSubmission(result);
			if (key && result.acceptedAt) {
				await scope.insertReceipt({
					...key,
					boardKey: result.boardKey,
					isNewBest: result.isNewBest,
					acceptedAt: result.acceptedAt,
					dailyBucketKey: getLeaderboardBucketKey('daily', result.acceptedAt),
					weeklyBucketKey: getLeaderboardBucketKey('weekly', result.acceptedAt)
				});
			}
			return result;
		});
	} catch (error: unknown) {
		if (error instanceof RejectedScoreSubmission) return error.result;
		throw error;
	}
}
