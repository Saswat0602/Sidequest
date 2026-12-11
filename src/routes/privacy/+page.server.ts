import type { PageServerLoad } from './$types';
import { getLegalConfig } from '#lib/server/config/env.js';

export const load: PageServerLoad = () => {
	return {
		legal: getLegalConfig()
	};
};
