import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { MAX_STATE_BODY_BYTES, readBoundedJsonBody } from '#lib/server/auth/request-helpers.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { resolveAvailableGamePlugin } from '#lib/server/games/availability.js';
import {
	loadUnifiedGameState,
	syncUnifiedGameState
} from '#lib/server/services/game-sync-service.js';

export const GET: RequestHandler = async ({ request, locals, params }) => {
	const resolved = await resolveAvailableGamePlugin(params.slug);
	if (!resolved.ok) {
		return json({ error: resolved.error }, { status: resolved.status });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, envelope: null });
	}
	if (!locals.user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}
	const expectedUserId = request.headers.get('X-Sidequest-Account');
	if (expectedUserId !== null && expectedUserId !== locals.user.id) {
		return json({ error: 'Sign in to the original account to sync progress.' }, { status: 403 });
	}

	const res = await loadUnifiedGameState(repos.games, locals.user, params.slug);
	if (!res.ok) {
		return json({ error: res.error }, { status: res.status });
	}
	return json({
		online: true,
		envelope: {
			gameSlug: res.doc.gameSlug,
			schemaVersion: res.doc.schemaVersion,
			resumeSummary: res.doc.resumeSummary,
			updatedAt: res.doc.updatedAt.toISOString(),
			state: res.doc.state
		}
	});
};

export const PUT: RequestHandler = async ({ request, locals, params }) => {
	const resolved = await resolveAvailableGamePlugin(params.slug);
	if (!resolved.ok) {
		return json({ error: resolved.error }, { status: resolved.status });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, error: 'Database offline.' }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}
	const expectedUserId = request.headers.get('X-Sidequest-Account');
	if (expectedUserId !== null && expectedUserId !== locals.user.id) {
		return json({ error: 'Sign in to the original account to sync progress.' }, { status: 403 });
	}

	const bodyResult = await readBoundedJsonBody(request, MAX_STATE_BODY_BYTES);
	if (!bodyResult.ok) {
		return json({ error: bodyResult.error }, { status: bodyResult.status });
	}

	const res = await syncUnifiedGameState(repos.games, locals.user, params.slug, bodyResult.text);
	if (!res.ok) {
		return json({ error: res.error }, { status: res.status });
	}

	return json({
		online: true,
		envelope: {
			gameSlug: res.doc.gameSlug,
			schemaVersion: res.doc.schemaVersion,
			resumeSummary: res.doc.resumeSummary,
			updatedAt: res.doc.updatedAt.toISOString(),
			state: res.doc.state
		}
	});
};
