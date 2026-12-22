import { expect, test } from '@playwright/test';

test('uses only the explicitly selected database mode', async ({ request }) => {
	const response = await request.get('/api/health');
	expect(response.ok()).toBe(true);
	expect(await response.json()).toMatchObject({
		ok: true,
		db: process.env.TEST_MONGODB_URI?.trim() ? 'connected' : 'disabled'
	});
});
