import { describe, expect, it } from 'vitest';
import {
	buildPasswordResetEmail,
	buildSupportEmails,
	buildVerificationEmail,
	buildWelcomeEmail,
	escapeHtml
} from '#lib/server/email/templates.js';

describe('Transactional email templates (minimalist flat design & XSS safety)', () => {
	it('renders welcome, verification, and password reset emails with escaped HTML and plaintext fallbacks', () => {
		const maliciousHandle = '<script>alert("xss")</script>';
		const verify = buildVerificationEmail({
			handle: maliciousHandle,
			verifyUrl: 'https://sidequest.test/verify-email?token=abc&v=1',
			expiresMinutes: 60
		});

		expect(verify.subject).toBe('Verify your Side Quest email');
		expect(verify.html).not.toContain('<script>');
		expect(verify.html).toContain(escapeHtml(maliciousHandle));
		expect(verify.html).toContain('Verify Email Address');
		expect(verify.text).toContain('https://sidequest.test/verify-email?token=abc&v=1');
		expect(verify.text).toContain('60 minutes');

		const reset = buildPasswordResetEmail({
			handle: 'apex_driver',
			resetUrl: 'https://sidequest.test/reset-password?token=xyz',
			expiresMinutes: 45
		});
		expect(reset.subject).toBe('Reset your Side Quest password');
		expect(reset.html).toContain('Reset Password');
		expect(reset.text).toContain('45 minutes');

		const welcome = buildWelcomeEmail({
			handle: 'apex_driver',
			hubUrl: 'https://sidequest.test/'
		});
		expect(welcome.subject).toContain('apex_driver');
		expect(welcome.html).toContain('Open Side Quest Hub');
	});

	it('strips CRLF subject injection and formats paired admin + receipt support emails cleanly', () => {
		const { adminEmail, receiptEmail } = buildSupportEmails({
			ticketId: 'abcdef12-3456-7890',
			handle: 'racer_one',
			category: 'Bug Report',
			subject: 'Car stall\r\nBcc: attacker@evil.test',
			message: 'Testing steering reset with <tag> in body.',
			replyEmail: 'player@example.com'
		});

		expect(adminEmail.subject).not.toContain('\r');
		expect(adminEmail.subject).not.toContain('\n');
		expect(adminEmail.html).toContain('&lt;tag&gt;');
		expect(receiptEmail.subject).toContain('#abcdef12');
		expect(receiptEmail.text).toContain('player@example.com');
	});
});
