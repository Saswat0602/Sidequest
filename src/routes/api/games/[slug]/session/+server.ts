import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { enforceRateLimit, RATE_LIMIT_POLICIES } from '#lib/server/auth/rate-limit.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { issueRunToken } from '#lib/server/games/anti-cheat.js';
import { resolveAvailableGamePlugin } from '#lib/server/games/availability.js';

const BOARD_KEY_REGEX = /^[a-zA-Z0-9:_-]{1,80}$/;

async function parseOptionalBoardKey(
	request: Request
): Promise<{ readonly ok: true; readonly boardKey?: string } | { readonly ok: false }> {
	let rawText: string;
	try {
		rawText = await request.text();
	} catch {
		return { ok: false };
	}
	if (rawText.trim().length === 0) return { ok: true };

	let parsed: unknown;
	try {
		parsed = JSON.parse(rawText);
	} catch {
		return { ok: false };
	}
	if (!isPlainRecord(parsed)) return { ok: false };
	if (parsed.boardKey === undefined) return { ok: true };
	if (typeof parsed.boardKey !== 'string') return { ok: false };

	const normalized = parsed.boardKey.trim();
	if (!BOARD_KEY_REGEX.test(normalized)) return { ok: false };
	return { ok: true, boardKey: normalized };
}

export const POST: RequestHandler = async ({ locals, params, request }) => {
	const resolved = await resolveAvailableGamePlugin(params.slug);
	if (!resolved.ok) {
		return json({ error: resolved.error }, { status: resolved.status });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, runToken: null }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Authentication required to start a ranked run.' }, { status: 401 });
	}

	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.gameSession,
		subjectKey: locals.user.id
	});
	if (limited) return limited;

	const parsedBoard = await parseOptionalBoardKey(request);
	if (!parsedBoard.ok) {
		return json({ error: 'Invalid session request payload.' }, { status: 400 });
	}

	const nowMs = Date.now();
	const runToken = issueRunToken(
		locals.user.id,
		params.slug,
		getServerConfig().sessionSecret,
		nowMs,
		undefined,
		parsedBoard.boardKey,
		resolved.plugin.replaySimulation?.version
	);
	return json({
		online: true,
		gameSlug: params.slug,
		...(parsedBoard.boardKey ? { boardKey: parsedBoard.boardKey } : {}),
		runToken,
		issuedAt: new Date(nowMs).toISOString()
	});
};
