import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { syncUserCareer } from '#lib/server/services/kerb-racing-sync-service.js';

export const GET: RequestHandler = async ({ locals }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, career: null });
	}
	if (!locals.user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}

	const career = await syncUserCareer(repos.kerbRacing, repos.globalLeaderboard, locals.user, null);
	return json({ online: true, career });
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, career: null }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}

	let rawText: string;
	try {
		rawText = await request.text();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const localSave = parseCareerSave(rawText, TRACK_CATALOG);
	const merged = await syncUserCareer(
		repos.kerbRacing,
		repos.globalLeaderboard,
		locals.user,
		localSave
	);
	return json({ online: true, career: merged });
};
