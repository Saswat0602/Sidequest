import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { checkGameAvailability } from '#lib/server/games/availability.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';

export const load: LayoutServerLoad = async ({ params, url, setHeaders }) => {
	const pathSegments = url.pathname.split('/').filter(Boolean);
	const slug = (params.slug ?? pathSegments[1] ?? '').trim().toLowerCase();
	if (!slug || !getGameServerPlugin(slug)) {
		return {};
	}

	const availability = await checkGameAvailability(slug);
	if (!availability.enabled) {
		setHeaders({ 'Cache-Control': 'no-store' });
		error(503, availability.reason);
	}

	return {};
};
