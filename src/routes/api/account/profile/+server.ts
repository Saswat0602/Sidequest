import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { resolveTrustedAppOrigin } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import {
	loadAccountProfile,
	updateAccountProfileDetails
} from '#lib/server/services/profile-service.js';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json({ error: 'Sign in required.' }, { status: 401 });
	}
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database service is temporarily unavailable.' }, { status: 503 });
	}

	const profile = await loadAccountProfile(repos.users, locals.user.id, repos.config);
	if (!profile) {
		return json({ error: 'Account not found.' }, { status: 404 });
	}
	return json({ profile });
};

export const PUT: RequestHandler = async ({ locals, request, url }) => {
	if (!locals.user) {
		return json({ error: 'Sign in required.' }, { status: 401 });
	}
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database service is temporarily unavailable.' }, { status: 503 });
	}

	const body = await readJsonRecord(request);
	if (!body) {
		return json({ error: 'Invalid profile update payload.' }, { status: 400 });
	}

	const result = await updateAccountProfileDetails({
		userRepo: repos.users,
		profileRepo: repos.profiles,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		config: repos.config,
		userId: locals.user.id,
		origin: resolveTrustedAppOrigin(repos.config, url.origin),
		body
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	return json({
		profile: result.profile,
		verificationSent: result.verificationSent,
		handleChanged: result.handleChanged
	});
};
