import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { issueRunToken } from '#lib/server/games/anti-cheat.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';

export const POST: RequestHandler = async ({ locals, params }) => {
	const plugin = getGameServerPlugin(params.slug);
	if (!plugin) {
		return json({ error: 'Unknown game slug.' }, { status: 404 });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, runToken: null }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Authentication required to start a ranked run.' }, { status: 401 });
	}

	const nowMs = Date.now();
	const runToken = issueRunToken(
		locals.user.id,
		params.slug,
		getServerConfig().sessionSecret,
		nowMs
	);
	return json({
		online: true,
		gameSlug: params.slug,
		runToken,
		issuedAt: new Date(nowMs).toISOString()
	});
};
