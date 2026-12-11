import nodemailer, { type Transporter } from 'nodemailer';
import {
	getServerConfig,
	isSmtpConfigured,
	type ServerSmtpConfig
} from '#lib/server/config/env.js';

export interface MailMessage {
	readonly to: string;
	readonly subject: string;
	readonly html: string;
	readonly text: string;
	readonly replyTo?: string;
}

export interface MailSendResult {
	readonly sent: boolean;
	readonly reason?: string;
}

export interface MailSender {
	readonly send: (message: MailMessage) => Promise<MailSendResult>;
}

const TRANSPORTER_SYM = Symbol.for('side_quest_smtp_transporter');

interface CachedTransport {
	key: string;
	transporter: Transporter;
}

function getOrCreateTransport(smtp: ServerSmtpConfig): Transporter {
	const cacheKey = `${smtp.host}:${smtp.port}:${smtp.user}`;
	const g = globalThis as Record<symbol, CachedTransport | undefined>;
	const cached = g[TRANSPORTER_SYM];
	if (cached && cached.key === cacheKey) {
		return cached.transporter;
	}

	const transporter = nodemailer.createTransport({
		host: smtp.host,
		port: smtp.port,
		secure: smtp.port === 465,
		connectionTimeout: 3_000,
		greetingTimeout: 3_000,
		socketTimeout: 5_000,
		auth: {
			user: smtp.user,
			pass: smtp.pass
		}
	});
	g[TRANSPORTER_SYM] = { key: cacheKey, transporter };
	return transporter;
}

/**
 * Creates a safe SMTP mail sender using ServerSmtpConfig.
 * Never crashes requests when SMTP is unconfigured or offline; returns { sent: false }.
 */
export function createSmtpMailer(config = getServerConfig()): MailSender {
	return {
		send: async (message: MailMessage): Promise<MailSendResult> => {
			const smtp = config.smtp;
			if (!smtp || !isSmtpConfigured(config)) {
				return { sent: false, reason: 'smtp_unconfigured' };
			}
			try {
				const transporter = getOrCreateTransport(smtp);
				await transporter.sendMail({
					from: smtp.from,
					to: message.to,
					replyTo: message.replyTo,
					subject: message.subject,
					html: message.html,
					text: message.text
				});
				return { sent: true };
			} catch (err: unknown) {
				const reason = err instanceof Error ? err.message : 'mail_send_failed';
				console.error('[SideQuest Mail] Unable to send email:', reason);
				return { sent: false, reason };
			}
		}
	};
}
