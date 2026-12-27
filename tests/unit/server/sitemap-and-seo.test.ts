import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GAME_CATALOG } from '#lib/platform/game-catalog.js';

vi.mock('$app/env/private', () => ({
	NODE_ENV: 'development',
	VERCEL: '',
	VERCEL_ENV: '',
	ENABLE_RUNTIME_INDEX_SYNC: '',
	APP_ORIGIN: 'https://sidequest.example',
	MONGODB_URI: '',
	MONGODB_DB_NAME: 'side_quest_test',
	AUTH_SESSION_SECRET: 's'.repeat(32),
	AUTH_ENCRYPTION_KEY: 'e'.repeat(32),
	GOOGLE_CLIENT_ID: '',
	GOOGLE_CLIENT_SECRET: '',
	TURNSTILE_SECRET_KEY: '',
	SMTP_HOST: '',
	SMTP_PORT: '587',
	SMTP_USER: '',
	SMTP_PASS: '',
	SMTP_FROM: '',
	LEGAL_OPERATOR_NAME: '',
	LEGAL_CONTACT_EMAIL: '',
	LEGAL_GOVERNING_LAW: '',
	SENTRY_DSN: '',
	APP_VERSION: '0.0.1',
	DISABLED_GAMES: ''
}));

describe('dynamic sitemap, robots.txt & ASSET_LICENSES parity', () => {
	it('serves valid application/xml sitemap covering / and all playable catalog routes without private auth pages', async () => {
		const { GET } = await import('../../../src/routes/sitemap.xml/+server.js');
		const res = await GET({
			url: new URL('https://sidequest.example/sitemap.xml')
		} as Parameters<typeof GET>[0]);

		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toContain('application/xml');
		expect(res.headers.get('Cache-Control')).toContain('public');

		const xml = await res.text();
		expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
		expect(xml).toContain('<loc>https://sidequest.example/</loc>');
		expect(xml).toContain('<loc>https://sidequest.example/leaderboards</loc>');
		expect(xml).toContain('<loc>https://sidequest.example/privacy</loc>');
		expect(xml).toContain('<loc>https://sidequest.example/terms</loc>');
		expect(xml).toContain('<loc>https://sidequest.example/support</loc>');

		for (const game of GAME_CATALOG) {
			if (game.status === 'playable') {
				expect(xml).toContain(`<loc>https://sidequest.example${game.route}</loc>`);
			}
		}

		expect(xml).not.toContain('/profile');
		expect(xml).not.toContain('/verify-email');
		expect(xml).not.toContain('/reset-password');
		expect(xml).not.toContain('/api/');
	});

	it('disallows auth utility routes in robots.txt and catalogs every audio pack + OG image in ASSET_LICENSES.md', () => {
		const root = process.cwd();
		const robotsTxt = readFileSync(resolve(root, 'static/robots.txt'), 'utf8');
		expect(robotsTxt).toContain('Disallow: /api/');
		expect(robotsTxt).toContain('Disallow: /profile');
		expect(robotsTxt).toContain('Disallow: /verify-email');
		expect(robotsTxt).toContain('Disallow: /reset-password');
		expect(robotsTxt).toContain('Sitemap: /sitemap.xml');

		const ledger = readFileSync(resolve(root, 'ASSET_LICENSES.md'), 'utf8');
		const audioPacks = readdirSync(resolve(root, 'static/audio'), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name);
		for (const pack of audioPacks) {
			expect(ledger).toContain(`static/audio/${pack}/`);
		}

		const ogFiles = readdirSync(resolve(root, 'static/og')).filter((f) => f.endsWith('.png'));
		for (const file of ogFiles) {
			expect(ledger).toContain(`static/og/${file}`);
		}
	});
});
