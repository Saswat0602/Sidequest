import type { RequestHandler } from './$types';
import { getPlayableCatalog } from '#lib/platform/game-catalog.js';
import { getServerConfig, resolveTrustedAppOrigin } from '#lib/server/config/env.js';

interface SitemapEntry {
	readonly path: string;
	readonly changefreq: 'daily' | 'weekly' | 'monthly';
	readonly priority: string;
}

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

export const GET: RequestHandler = ({ url }) => {
	const baseOrigin = resolveTrustedAppOrigin(getServerConfig(), url.origin);
	const playableEntries: SitemapEntry[] = getPlayableCatalog().map((game) => ({
		path: game.route,
		changefreq: 'weekly',
		priority: '0.9'
	}));

	const entries: readonly SitemapEntry[] = [
		{ path: '/', changefreq: 'daily', priority: '1.0' },
		{ path: '/leaderboards', changefreq: 'daily', priority: '0.8' },
		...playableEntries,
		{ path: '/support', changefreq: 'monthly', priority: '0.5' },
		{ path: '/privacy', changefreq: 'monthly', priority: '0.4' },
		{ path: '/terms', changefreq: 'monthly', priority: '0.4' }
	];

	const urlsXml = entries
		.map(
			(entry) =>
				`\t<url>\n\t\t<loc>${escapeXml(`${baseOrigin}${entry.path}`)}</loc>\n\t\t<changefreq>${entry.changefreq}</changefreq>\n\t\t<priority>${entry.priority}</priority>\n\t</url>`
		)
		.join('\n');

	const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;

	return new Response(xml, {
		status: 200,
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
