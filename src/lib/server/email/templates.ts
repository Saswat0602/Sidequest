export interface RenderedEmail {
	readonly subject: string;
	readonly html: string;
	readonly text: string;
}

export function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function cleanSubjectLine(raw: string): string {
	return raw.replace(/[\r\n]+/g, ' ').trim();
}

interface SimpleEmailOptions {
	readonly subject: string;
	readonly greeting: string;
	readonly paragraphs: readonly string[];
	readonly ctaLabel?: string;
	readonly ctaUrl?: string;
	readonly footnote?: string;
}

/**
 * Renders a clean, flat single-column transactional email without nested box-in-box clutter.
 */
export function renderSimpleEmail(opts: SimpleEmailOptions): RenderedEmail {
	const subject = cleanSubjectLine(opts.subject);
	const ctaHref = opts.ctaUrl ? escapeHtml(opts.ctaUrl) : '';
	const paragraphHtml = opts.paragraphs
		.map(
			(p) =>
				`<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2c2c28;">${escapeHtml(p)}</p>`
		)
		.join('');

	const ctaHtml =
		opts.ctaLabel && opts.ctaUrl
			? `<p style="margin:22px 0;">
<a href="${ctaHref}" style="display:inline-block;padding:11px 20px;background-color:#141413;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:6px;">${escapeHtml(opts.ctaLabel)}</a>
</p>
<p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:#72726c;word-break:break-all;">
Direct link: <a href="${ctaHref}" style="color:#141413;">${ctaHref}</a>
</p>`
			: '';

	const footnoteHtml = opts.footnote
		? `<p style="margin:0;font-size:12px;line-height:1.5;color:#72726c;">${escapeHtml(opts.footnote)}</p>`
		: '';

	const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:28px 16px;background-color:#ffffff;color:#141413;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:540px;margin:0 auto;">
<p style="margin:0 0 20px;padding-bottom:12px;border-bottom:1px solid #dcdcd6;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#141413;">Side Quest</p>
<p style="margin:0 0 14px;font-size:16px;font-weight:600;color:#141413;">${escapeHtml(opts.greeting)}</p>
${paragraphHtml}
${ctaHtml}
<div style="margin-top:26px;padding-top:14px;border-top:1px solid #dcdcd6;">
${footnoteHtml}
<p style="margin:6px 0 0;font-size:12px;color:#72726c;">Side Quest Browser Arcade</p>
</div>
</div>
</body>
</html>`;

	const textLines = [
		'SIDE QUEST',
		'',
		opts.greeting,
		'',
		...opts.paragraphs,
		...(opts.ctaLabel && opts.ctaUrl ? ['', `${opts.ctaLabel}: ${opts.ctaUrl}`] : []),
		...(opts.footnote ? ['', opts.footnote] : []),
		'',
		'Side Quest Browser Arcade'
	];

	return {
		subject,
		html,
		text: textLines.join('\n')
	};
}

export function buildWelcomeEmail(input: {
	readonly handle: string;
	readonly hubUrl: string;
}): RenderedEmail {
	return renderSimpleEmail({
		subject: `Welcome to Side Quest, ${input.handle}`,
		greeting: `Hi ${input.handle},`,
		paragraphs: [
			'Your Side Quest handle is ready. Your cloud saves, leaderboard runs, and display preferences will sync automatically whenever you sign in.',
			'Head to the hub anytime to race, switch tracks, or customize your player profile.'
		],
		ctaLabel: 'Open Side Quest Hub',
		ctaUrl: input.hubUrl,
		footnote: 'You received this note because you created an account on Side Quest.'
	});
}

export function buildVerificationEmail(input: {
	readonly handle: string;
	readonly verifyUrl: string;
	readonly expiresMinutes: number;
}): RenderedEmail {
	return renderSimpleEmail({
		subject: 'Verify your Side Quest email',
		greeting: `Hi ${input.handle},`,
		paragraphs: [
			'Please confirm this email address so you can recover your password or receive account support updates.',
			`This verification link expires in ${input.expiresMinutes} minutes.`
		],
		ctaLabel: 'Verify Email Address',
		ctaUrl: input.verifyUrl,
		footnote: 'If you did not request this check, you can safely ignore this email.'
	});
}

export function buildPasswordResetEmail(input: {
	readonly handle: string;
	readonly resetUrl: string;
	readonly expiresMinutes: number;
}): RenderedEmail {
	return renderSimpleEmail({
		subject: 'Reset your Side Quest password',
		greeting: `Hi ${input.handle},`,
		paragraphs: [
			'We received a request to reset the password for your Side Quest handle.',
			`Use the link below within ${input.expiresMinutes} minutes to set a new password.`
		],
		ctaLabel: 'Reset Password',
		ctaUrl: input.resetUrl,
		footnote:
			'If you did not ask for a password reset, ignore this email — your password has not changed.'
	});
}

export function buildSupportEmails(input: {
	readonly ticketId: string;
	readonly handle: string | null;
	readonly category: string;
	readonly subject: string;
	readonly message: string;
	readonly replyEmail: string;
}): { readonly adminEmail: RenderedEmail; readonly receiptEmail: RenderedEmail } {
	const safeSubject = cleanSubjectLine(input.subject);
	const who = input.handle ? `${input.handle} (${input.replyEmail})` : input.replyEmail;
	const adminEmail = renderSimpleEmail({
		subject: `[Support · ${input.category}] ${safeSubject}`,
		greeting: `Support request #${input.ticketId.slice(0, 8)}`,
		paragraphs: [`From: ${who}`, `Category: ${input.category}`, `Message: ${input.message}`],
		footnote: `Reply directly to ${input.replyEmail}.`
	});

	const receiptEmail = renderSimpleEmail({
		subject: `We received your Side Quest request (#${input.ticketId.slice(0, 8)})`,
		greeting: input.handle ? `Hi ${input.handle},` : 'Hi there,',
		paragraphs: [
			`Thanks for reaching out under "${input.category}". Our team received your note regarding "${safeSubject}" and will reply to ${input.replyEmail} soon.`,
			`Reference ID: #${input.ticketId.slice(0, 8)}`
		],
		footnote: 'Do not share passwords or secret tokens over email.'
	});

	return { adminEmail, receiptEmail };
}
