import type { RequestHandler } from './$types';
import { getServerRepositories } from '#lib/server/db/container.js';
import { exportUserAccountData } from '#lib/server/services/profile-service.js';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return new Response(JSON.stringify({ error: 'Sign in required.' }), {
			status: 401,
			headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
		});
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return new Response(JSON.stringify({ error: 'Database service is temporarily unavailable.' }), {
			status: 503,
			headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
		});
	}

	const archive = await exportUserAccountData({
		profileRepo: repos.profiles,
		config: repos.config,
		userId: locals.user.id
	});
	if (!archive) {
		return new Response(JSON.stringify({ error: 'Account not found.' }), {
			status: 404,
			headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
		});
	}

	const safeHandle = locals.user.handle.replace(/[^a-zA-Z0-9_-]/g, '_');
	return new Response(JSON.stringify(archive, null, 2), {
		status: 200,
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Content-Disposition': `attachment; filename="sidequest-${safeHandle}-export.json"`,
			'Cache-Control': 'no-store'
		}
	});
};
