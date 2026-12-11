import { randomUUID } from 'node:crypto';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import { parseSupportCategory } from '#lib/platform/profile/types.js';
import { encryptSensitiveText, hmacBlindIndex } from '#lib/server/auth/crypto.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { MailSender } from '#lib/server/email/mailer.js';
import { buildSupportEmails } from '#lib/server/email/templates.js';
import type { SupportTicketRepository } from '#lib/server/repositories/types.js';
import { validateEmailAddress } from '#lib/server/services/auth-service.js';

export async function submitSupportTicket(input: {
	readonly supportRepo: SupportTicketRepository | null;
	readonly mailer: MailSender;
	readonly config: ServerAuthConfig;
	readonly user: PublicUser | null;
	readonly body: Record<string, unknown> | null;
}): Promise<
	| {
			readonly ok: true;
			readonly ticketId: string;
			readonly mailSent: boolean;
			readonly persisted: boolean;
	  }
	| { readonly ok: false; readonly status: 400 | 503; readonly error: string }
> {
	if (!input.body) {
		return { ok: false, status: 400, error: 'Invalid support request payload.' };
	}

	const category = parseSupportCategory(input.body.category);
	if (!category) {
		return { ok: false, status: 400, error: 'Select a valid support category.' };
	}

	const email =
		typeof input.body.replyEmail === 'string' ? validateEmailAddress(input.body.replyEmail) : null;
	if (!email) {
		return { ok: false, status: 400, error: 'Enter a valid reply email address.' };
	}

	const subject =
		typeof input.body.subject === 'string'
			? input.body.subject.replace(/[\r\n]+/g, ' ').trim()
			: '';
	if (subject.length < 3 || subject.length > 120) {
		return { ok: false, status: 400, error: 'Subject must be between 3 and 120 characters.' };
	}

	const message = typeof input.body.message === 'string' ? input.body.message.trim() : '';
	if (message.length < 10 || message.length > 2000) {
		return { ok: false, status: 400, error: 'Message must be between 10 and 2000 characters.' };
	}

	const ticketId = randomUUID();
	const now = new Date();
	const persisted = input.supportRepo !== null;
	if (input.supportRepo) {
		await input.supportRepo.createTicket({
			_id: ticketId,
			userId: input.user?.id ?? null,
			category,
			subject,
			replyEmailEncrypted: encryptSensitiveText(email, input.config.encryptionKey),
			replyEmailHash: hmacBlindIndex(email, input.config.encryptionKey),
			message,
			mailSent: false,
			createdAt: now
		});
	}

	const { adminEmail, receiptEmail } = buildSupportEmails({
		ticketId,
		handle: input.user?.handle ?? null,
		category,
		subject,
		message,
		replyEmail: email
	});

	const staffAddress = input.config.smtp?.from || input.config.smtp?.user || '';
	const adminResult = staffAddress
		? await input.mailer.send({ to: staffAddress, replyTo: email, ...adminEmail })
		: { sent: false };
	const receiptResult = await input.mailer.send({ to: email, ...receiptEmail });
	const mailSent = adminResult.sent || receiptResult.sent;

	if (!persisted && !mailSent) {
		return {
			ok: false,
			status: 503,
			error: 'Support service is temporarily unavailable. Please try again shortly.'
		};
	}

	if (input.supportRepo) {
		await input.supportRepo.markTicketMailSent(ticketId, mailSent);
	}
	return { ok: true, ticketId, mailSent, persisted };
}
