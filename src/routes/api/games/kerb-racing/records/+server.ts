import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { SessionMode } from '#lib/games/kerb-racing/progression/types.js';
import { getTrackById } from '#lib/games/kerb-racing/track/catalog.js';
import { parseSubmitKerbRecord, readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { submitKerbRecord } from '#lib/server/services/kerb-racing-sync-service.js';

export const GET: RequestHandler = async ({ url }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, entries: [] });
	}

	const trackId = getTrackById(url.searchParams.get('trackId') ?? 'club-circuit').id;
	const mode: SessionMode = url.searchParams.get('mode') === 'time-trial' ? 'time-trial' : 'race';
	const rawLimit = Number(url.searchParams.get('limit') ?? '15');
	const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 15;

	const entries = await repos.kerbRacing.getTrackLeaderboard(trackId, mode, limit);
	return json({ online: true, trackId, mode, entries });
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, error: 'Database offline.' }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Sign in to submit leaderboard records.' }, { status: 401 });
	}

	const payload = parseSubmitKerbRecord(await readJsonRecord(request));
	if (!payload) {
		return json({ error: 'Invalid record payload.' }, { status: 400 });
	}

	const outcome = await submitKerbRecord(
		repos.kerbRacing,
		repos.globalLeaderboard,
		locals.user,
		payload
	);
	if (!outcome.ok) {
		return json({ error: outcome.error }, { status: outcome.status });
	}

	return json(outcome);
};
