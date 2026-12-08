import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { AuthSessionResponse } from '#lib/platform/leaderboard/types.js';

export const GET: RequestHandler = ({ locals }) => {
	const payload: AuthSessionResponse = {
		online: locals.dbOnline,
		googleEnabled: locals.googleEnabled,
		user: locals.user
	};
	return json(payload);
};
