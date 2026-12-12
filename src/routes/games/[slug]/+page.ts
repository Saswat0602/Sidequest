import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { getPlayableGameBySlug } from '#lib/platform/game-catalog.js';

export const load: PageLoad = ({ params }) => {
	const game = getPlayableGameBySlug(params.slug);
	if (!game) {
		error(404, `Game "${params.slug}" was not found.`);
	}
	return { game };
};
