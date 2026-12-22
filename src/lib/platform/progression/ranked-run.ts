import { AsyncRequestGuard } from '#lib/platform/engine/request-guard.js';
import type { GameScoreSubmission } from './types.js';

interface ScoreClient {
	readonly user: { readonly id: string } | null;
	requestRunToken(slug: string, board: string): Promise<string | null>;
	submitGameScore(slug: string, score: GameScoreSubmission): Promise<void>;
}

export function createRankedRun(slug: string, owner: string | null, client: ScoreClient) {
	const guard = new AsyncRequestGuard<string>();
	let disposed = false;
	let pending: { ticket: ReturnType<typeof guard.begin>; token: Promise<string | null> } | null =
		null;

	function ownsMount() {
		return !disposed && owner !== null && owner === client.user?.id;
	}

	function start(board: string) {
		const ticket = guard.begin(board);
		pending = ownsMount()
			? { ticket, token: client.requestRunToken(slug, board).catch(() => null) }
			: null;
	}

	async function finish(score: GameScoreSubmission) {
		if (!pending || !guard.isCurrent(pending.ticket, score.boardKey)) return;
		// Claim once before awaiting. A restart can now own a different pending request.
		const attempt = pending;
		pending = null;
		if (!ownsMount()) return;
		const runToken = await attempt.token;
		if (runToken && ownsMount()) await client.submitGameScore(slug, { ...score, runToken });
	}

	function dispose() {
		disposed = true;
		pending = null;
		guard.invalidate();
	}
	return { start, finish, dispose };
}
