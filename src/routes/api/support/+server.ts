import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import type { SupportTicketRepository } from '#lib/server/repositories/types.js';
import { submitSupportTicket } from '#lib/server/services/support-service.js';

const NOOP_SUPPORT_REPO: SupportTicketRepository = {
	createTicket: () => Promise.resolve(),
	markTicketMailSent: () => Promise.resolve()
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const body = await readJsonRecord(request);
	const repos = await getServerRepositories();
	const config = repos?.config ?? getServerConfig();

	const result = await submitSupportTicket({
		supportRepo: repos?.support ?? NOOP_SUPPORT_REPO,
		mailer: createSmtpMailer(config),
		config,
		user: locals.user,
		body
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	return json(
		{
			ok: true,
			ticketId: result.ticketId,
			mailSent: result.mailSent,
			persisted: Boolean(repos)
		},
		{ status: 201 }
	);
};
