import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	auth: {
		user: locals.user,
		dbOnline: locals.dbOnline,
		googleEnabled: locals.googleEnabled
	}
});
