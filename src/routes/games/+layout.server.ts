import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getGameBySlug, isGameAvailableInCatalog } from '#lib/platform/game-catalog.js';
import { checkGameAvailability } from '#lib/server/games/availability.js';
import { isRegisteredGameSlug } from '#lib/server/games/registry.js';

export const load: LayoutServerLoad = async ({ params, url, setHeaders }) => {
	const pathSegments = url.pathname.split('/').filter(Boolean);
	const slug = (params.slug ?? pathSegments[1] ?? '').trim().toLowerCase();
	if (!slug) {
		return {};
	}

	const manifest = getGameBySlug(slug);
	if (manifest && !isGameAvailableInCatalog(manifest)) {
		setHeaders({ 'Cache-Control': 'no-store' });
		error(
			404,
			manifest.status === 'coming-soon'
				? 'This title is coming soon and is not available yet.'
				: 'This title is currently disabled.'
		);
	}

	if (!isRegisteredGameSlug(slug)) {
		return {};
	}

	const availability = await checkGameAvailability(slug);
	if (!availability.enabled) {
		setHeaders({ 'Cache-Control': 'no-store' });
		error(503, availability.reason);
	}

	return {};
};
