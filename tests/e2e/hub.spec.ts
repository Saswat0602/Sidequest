import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

test.describe('Multi-game Hub launcher', () => {
	test('renders Game Hub at /, toggles Day/Night mode, launches Kerb Racing, and returns cleanly', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const hydrationWarnings: string[] = [];
		const pageErrors: string[] = [];

		page.on('console', (msg) => {
			if (msg.type() === 'error') {
				consoleErrors.push(msg.text());
			} else if (msg.type() === 'warning' && msg.text().toLowerCase().includes('hydrat')) {
				hydrationWarnings.push(msg.text());
			}
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		const homeResponse = await page.goto('/');
		const headers = homeResponse?.headers() ?? {};
		expect(headers['x-frame-options']).toBe('DENY');
		expect(headers['x-content-type-options']).toBe('nosniff');
		expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
		expect(headers['cache-control']).toContain('s-maxage=60');
		expect(headers['vary']).toContain('Cookie');
		expect(headers['content-security-policy']).toContain("default-src 'self'");
		expect(headers['content-security-policy']).toContain("object-src 'none'");
		const resetResponse = await page.request.get('/reset-password');
		expect(resetResponse.headers()['referrer-policy']).toBe('no-referrer');
		await expect(page).toHaveTitle(/Side Quest/);
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
		await expect(page.getByTestId('game-card-kerb-racing')).toBeVisible();

		// Verify Night -> Day theme switch and FOUC-free reload persistence
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
		await page.getByTestId('theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.reload({ waitUntil: 'domcontentloaded' });
		expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('day');
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByTestId('theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');

		// Check zero horizontal overflow on hub (desktop & mobile)
		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);

		await page.setViewportSize({ width: 1280, height: 720 });
		await page.getByRole('link', { name: 'Leaderboards' }).first().click();
		await expect(page).toHaveURL(/\/leaderboards$/);
		await expect(page.getByTestId('leaderboard-section')).toBeVisible();
		await page.getByTestId('board-tab-kerb').click();
		await page.getByTestId('board-tab-global').click();
		await page.getByRole('link', { name: 'Back to Games' }).click();
		await expect(page).toHaveURL(/\/$/);

		const authTrigger = page.getByTestId('auth-button');
		await authTrigger.click();
		const authModal = page.getByTestId('auth-modal');
		await expect(authModal).toBeVisible();
		await expect(page.getByTestId('google-login-btn')).toBeVisible();
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						document
							.querySelector('[data-testid="auth-modal"]')
							?.contains(document.activeElement) ?? false
				)
			)
			.toBe(true);
		await page.keyboard.press('Shift+Tab');
		expect(
			await page.evaluate(
				() =>
					document.querySelector('[data-testid="auth-modal"]')?.contains(document.activeElement) ??
					false
			)
		).toBe(true);
		await page.keyboard.press('Tab');
		expect(
			await page.evaluate(
				() =>
					document.querySelector('[data-testid="auth-modal"]')?.contains(document.activeElement) ??
					false
			)
		).toBe(true);
		await page.keyboard.press('Escape');
		await expect(authModal).toBeHidden();
		await expect(authTrigger).toBeFocused();

		await page.getByTestId('play-game-kerb-racing').click();
		await expect(page.getByTestId('auth-modal')).toBeVisible();
		await expect(page.getByTestId('google-login-btn')).toBeVisible();
		await expect(page.getByTestId('guest-continue-btn')).toBeVisible();
		await page.getByTestId('guest-continue-btn').click();

		await expect(page).toHaveURL(/\/games\/kerb-racing$/);
		await expect(page).toHaveTitle(/Kerb Racing/);
		await expect(page.getByLabel('Kerb Racing 3D Viewport')).toBeVisible();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		// Verify theme toggle & atmosphere selector inside Kerb Racing
		await page.getByTestId('menu-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByTestId('open-select-btn').click();
		await page.getByTestId('atmosphere-night').click();
		await expect(page.getByTestId('car-card-v10')).toBeDisabled();
		await page.getByTestId('car-card-gt3').click();
		await page.getByTestId('select-back-btn').click();

		// Verify guest sessionStorage does NOT leak into a fresh browser context (ephemeral on session close)
		const freshContext = await page.context().browser()?.newContext();
		if (freshContext) {
			const freshPage = await freshContext.newPage();
			await freshPage.goto('/games/kerb-racing');
			await expect(freshPage.getByTestId('game-access-gate')).toBeVisible();
			const leakedGuestSave = await freshPage.evaluate(() =>
				window.sessionStorage.getItem('sq_game_v1_kerb-racing')
			);
			expect(leakedGuestSave).toBeNull();
			await freshContext.close();
		}

		// Return to Game Hub and verify persisted Day theme + clean teardown
		await page.getByTestId('back-to-hub-link').click();
		await expect(page).toHaveURL(/\/$/);
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');

		expect(consoleErrors).toEqual([]);
		expect(hydrationWarnings).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('mounts unknown dynamic route fallback, perf monitor, and passes 5x enter/exit leak stress cycle cleanly', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		const unknownRes = await page.goto('/games/nonexistent-arcade-slug');
		expect(unknownRes?.status()).toBe(404);
		await expect(page.getByTestId('game-route-error')).toBeVisible();
		await expect(page.getByTestId('game-route-error')).toContainText('HTTP 404');

		const readPerfSnapshot = async (): Promise<{
			geometries: number;
			textures: number;
			heapMb: number | null;
		}> => {
			const monitor = page.getByTestId('perf-monitor');
			await expect(monitor).toBeVisible();
			await expect(monitor).toHaveText(/[1-9]\d*\s+FPS[\s\S]*G:[1-9]\d*\s+T:[1-9]\d*/, {
				timeout: 8_000
			});
			const text = (await monitor.textContent()) ?? '';
			const gMatch = /G:(\d+)/.exec(text);
			const tMatch = /T:(\d+)/.exec(text);
			const mbMatch = /([\d.]+)\s+MB/.exec(text);
			if (!gMatch || !tMatch) {
				throw new Error(`PerfMonitor missing geometry/texture counters: "${text}"`);
			}
			return {
				geometries: Number(gMatch[1]),
				textures: Number(tMatch[1]),
				heapMb: mbMatch ? Number(mbMatch[1]) : null
			};
		};

		await page.goto('/games/kerb-racing?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('main-menu')).toBeVisible();
		const baselinePerf = await readPerfSnapshot();

		for (let i = 0; i < 4; i += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page.getByTestId('game-hub')).toBeVisible();
			await page.getByTestId('play-game-kerb-racing').click();
			await expect(page.getByLabel('Kerb Racing 3D Viewport')).toBeVisible();
			await expect(page.getByTestId('main-menu')).toBeVisible();
		}

		const finalPerf = await readPerfSnapshot();
		console.info(
			`[Perf Leak 5x] baseline(G=${baselinePerf.geometries}, T=${baselinePerf.textures}, MB=${baselinePerf.heapMb ?? 'n/a'}) -> final(G=${finalPerf.geometries}, T=${finalPerf.textures}, MB=${finalPerf.heapMb ?? 'n/a'})`
		);
		expect(finalPerf.geometries).toBeLessThanOrEqual(baselinePerf.geometries);
		expect(finalPerf.textures).toBeLessThanOrEqual(baselinePerf.textures);
		if (baselinePerf.heapMb !== null && finalPerf.heapMb !== null) {
			expect(finalPerf.heapMb).toBeLessThanOrEqual(baselinePerf.heapMb + 25);
		}

		expect(
			consoleErrors.filter((msg) => !msg.includes('the server responded with a status of 404'))
		).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('filters lobby categories, verifies OpenGraph tags, and stress-tests GameShell controls', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/');
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			/^https?:\/\/[^/]+\/og\/hub\.png$/
		);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			'href',
			/^https?:\/\/[^/]+\/$/
		);
		const sitemapRes = await page.request.get('/sitemap.xml');
		expect(sitemapRes.status()).toBe(200);
		expect(sitemapRes.headers()['content-type']).toContain('application/xml');
		expect(await sitemapRes.text()).toContain('/games/kerb-racing');
		await page.getByTestId('filter-cat-racing').click();
		await expect(page.getByTestId('game-card-kerb-racing')).toBeVisible();
		await expect(page.getByTestId('game-card-ping-pong')).toHaveCount(0);
		await page.getByTestId('filter-cat-all').click();
		await expect(page.getByTestId('game-card-ping-pong')).toBeVisible();

		// Enter Ping Pong and verify OG meta, GameShell top bar, rapid [R] x10 spam, resize & mute
		await page.getByTestId('play-game-ping-pong').click();
		await page.getByTestId('guest-continue-btn').click();
		await expect(page).toHaveURL(/\/games\/ping-pong$/);
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			/^https?:\/\/[^/]+\/og\/ping-pong\.png$/
		);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			'href',
			/^https?:\/\/[^/]+\/games\/ping-pong$/
		);
		await expect(page.getByTestId('game-shell-bar')).toBeVisible();

		await page.getByTestId('shell-controls-btn').click();
		await expect(page.getByTestId('shell-controls-overlay')).toBeVisible();
		await page.getByTestId('shell-shake-toggle').click();
		await expect(page.getByTestId('shell-shake-toggle')).toContainText('Off');
		await page.getByTestId('shell-shake-toggle').click();
		await page.getByTestId('shell-controls-btn').click();

		await page.getByRole('button', { name: 'Start match' }).click();
		for (let i = 0; i < 10; i += 1) {
			await page.keyboard.press('KeyR');
		}
		await expect(page.getByLabel('Ping Pong court')).toBeVisible();

		// Toggle mute mid-BGM via GameShell and resize mid-run desktop -> mobile -> desktop
		const muteBtn = page.getByTestId('shell-mute-btn');
		await muteBtn.click();
		await expect(muteBtn).toHaveAttribute('aria-pressed', 'true');
		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
		await page.setViewportSize({ width: 1280, height: 720 });

		// Return to Ping Pong setup and verify persistent mute carries across into Kerb Racing
		await page.keyboard.press('KeyP');
		await page.getByRole('button', { name: 'Match setup' }).click();
		await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();

		await page.goto('/games/kerb-racing');
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			/^https?:\/\/[^/]+\/og\/kerb-racing\.png$/
		);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			'href',
			/^https?:\/\/[^/]+\/games\/kerb-racing$/
		);
		await expect(page.getByTestId('shell-mute-btn')).toHaveAttribute('aria-pressed', 'true');
		await page.getByTestId('shell-mute-btn').click();
		await expect(page.getByTestId('shell-mute-btn')).toHaveAttribute('aria-pressed', 'false');

		await page.getByTestId('drive-now-btn').click();
		await expect(page.getByLabel('Club Circuit minimap')).toBeVisible();
		await page.evaluate(() => window.dispatchEvent(new Event('blur')));
		await expect(page.getByTestId('pause-modal')).toBeVisible();

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('requires confirmation modal before signing out when signed in', async ({ page }) => {
		let signedIn = true;
		let logoutCalls = 0;

		await page.route('**/api/auth/me', (route) =>
			route.fulfill({
				json: {
					online: true,
					googleEnabled: false,
					user: signedIn ? { id: 'u-test-1', handle: 'apex_driver' } : null
				}
			})
		);
		await page.route('**/api/account/overview', (route) =>
			route.fulfill({ json: { globalPoints: 0, summaries: {} } })
		);
		await page.route('**/api/auth/logout', (route) => {
			logoutCalls += 1;
			signedIn = false;
			return route.fulfill({ json: { ok: true } });
		});

		await page.goto('/');
		const authBtn = page.getByTestId('auth-button');
		await expect(authBtn).toContainText('apex_driver');

		// Clicking sign out opens confirmation modal instead of immediately logging out
		await authBtn.click();
		await expect(page.getByTestId('signout-modal')).toBeVisible();
		await expect(page.getByTestId('signout-modal')).toContainText('apex_driver');
		expect(logoutCalls).toBe(0);

		// Cancel keeps session active
		await page.getByTestId('signout-cancel-btn').click();
		await expect(page.getByTestId('signout-modal')).toBeHidden();
		await expect(authBtn).toContainText('apex_driver');
		expect(logoutCalls).toBe(0);

		// Escape keeps session active
		await authBtn.click();
		await expect(page.getByTestId('signout-modal')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('signout-modal')).toBeHidden();
		expect(logoutCalls).toBe(0);

		// Confirm logs out cleanly
		await authBtn.click();
		await page.getByTestId('signout-confirm-btn').click();
		await expect(page.getByTestId('signout-modal')).toBeHidden();
		await expect(authBtn).toHaveText('Sign In');
		expect(logoutCalls).toBe(1);
	});

	test('serves Privacy, Terms, Support form, Forgot Password flow, and Profile preferences', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/privacy', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
		await expect(page.getByRole('heading', { name: /Children's Privacy/i })).toBeVisible();
		await page.goto('/terms', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Terms & Conditions' })).toBeVisible();
		await expect(page.getByRole('heading', { name: /Account Eligibility/i })).toBeVisible();

		await page.route('**/api/support', (route) =>
			route.fulfill({
				status: 201,
				json: { ok: true, ticketId: 'ticket1234', mailSent: false, persisted: false }
			})
		);
		await page.goto('/support', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Help & Support' })).toBeVisible();
		await page.getByLabel('Reply Email').fill('player@example.com');
		await page.getByLabel('Subject').fill('Controller Question');
		await page.getByLabel('Details').fill('Testing keyboard controls and support submission flow.');
		await page.getByTestId('support-submit-btn').click();
		await expect(page.getByTestId('support-success')).toContainText('#ticket12');

		// Verify honest 503 error alert when both DB & SMTP fail on /support
		await page.route('**/api/support', (route) =>
			route.fulfill({
				status: 503,
				json: { error: 'Support service is temporarily unavailable. Please try again shortly.' }
			})
		);
		await page.getByLabel('Subject').fill('Offline Check');
		await page.getByLabel('Details').fill('Testing offline 503 handling when DB is unconfigured.');
		await page.getByTestId('support-submit-btn').click();
		await expect(page.getByRole('alert')).toContainText('temporarily unavailable');

		// Forgot password mode inside AuthModal
		await page.route('**/api/auth/forgot-password', (route) =>
			route.fulfill({
				json: {
					ok: true,
					message:
						'If an account with a verified or linked email exists, a reset link has been sent.'
				}
			})
		);
		await page.goto('/', { waitUntil: 'networkidle' });
		await page.getByTestId('auth-button').click();
		await page.getByTestId('forgot-password-link').click();
		await page.getByLabel('Handle or Email').fill('apex_driver');
		await page.getByTestId('forgot-submit-btn').click();
		await expect(page.getByTestId('auth-modal')).toContainText('reset link has been sent');

		// Signed-in Profile & Preferences sync
		await page.route('**/api/auth/me', (route) =>
			route.fulfill({
				json: {
					online: true,
					googleEnabled: false,
					user: {
						id: 'u-prof-1',
						handle: 'apex_driver',
						authProvider: 'local',
						hasEmail: true,
						emailVerified: true,
						avatarEmblem: 'apex',
						accentPreset: 'crimson'
					}
				}
			})
		);
		await page.route('**/api/account/overview', (route) =>
			route.fulfill({ json: { globalPoints: 450, summaries: {} } })
		);
		await page.route('**/api/account/profile', async (route) => {
			if (route.request().method() === 'GET') {
				return route.fulfill({
					json: {
						profile: {
							id: 'u-prof-1',
							handle: 'apex_driver',
							authProvider: 'local',
							hasEmail: true,
							emailVerified: true,
							maskedEmail: 'ap***@example.com',
							bio: 'Sim racer',
							avatarEmblem: 'apex',
							accentPreset: 'crimson',
							preferences: {
								theme: 'night',
								screenShake: true,
								audioMuted: false,
								bgmVolume: 1,
								sfxVolume: 1,
								touchControls: 'auto',
								controlHints: true
							},
							createdAt: '2026-12-09T00:00:00.000Z'
						}
					}
				});
			}
			const reqBody = route.request().postDataJSON() as Record<string, unknown>;
			return route.fulfill({
				json: {
					profile: {
						id: 'u-prof-1',
						handle: reqBody.handle ?? 'apex_driver',
						authProvider: 'local',
						hasEmail: true,
						emailVerified: true,
						maskedEmail: 'ap***@example.com',
						bio: reqBody.bio ?? '',
						avatarEmblem: reqBody.avatarEmblem ?? 'apex',
						accentPreset: reqBody.accentPreset ?? 'crimson',
						preferences: reqBody.preferences,
						createdAt: '2026-12-09T00:00:00.000Z'
					},
					verificationSent: false,
					handleChanged: false
				}
			});
		});

		await page.goto('/profile', { waitUntil: 'networkidle' });
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
			'content',
			'noindex, nofollow'
		);
		await expect(page.getByRole('heading', { name: 'apex_driver' })).toBeVisible();
		await page.getByLabel('Short Bio').fill('Clean lap hunter');
		await page.getByRole('button', { name: 'day', exact: true }).click();
		await page.getByTestId('save-profile-btn').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');

		// Switch back cleanly to night theme
		await page.getByRole('button', { name: 'night', exact: true }).click();
		await page.getByTestId('save-profile-btn').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');

		// Self-service GDPR export + handle-confirmed deletion modal check
		await page.route('**/api/account/export', (route) =>
			route.fulfill({
				status: 200,
				headers: {
					'Content-Type': 'application/json',
					'Content-Disposition': 'attachment; filename="sidequest-apex_driver-export.json"'
				},
				body: JSON.stringify({
					exportedAt: '2026-12-11T00:00:00.000Z',
					account: { handle: 'apex_driver' }
				})
			})
		);
		await page.getByTestId('export-account-btn').click();
		await expect(page.getByText('Downloaded your account data export.')).toBeVisible();

		let deletedCalled = false;
		await page.route('**/api/account', async (route) => {
			if (route.request().method() === 'DELETE') {
				deletedCalled = true;
				await page.unroute('**/api/auth/me');
				await page.route('**/api/auth/me', (meRoute) =>
					meRoute.fulfill({ json: { online: true, googleEnabled: false, user: null } })
				);
				return route.fulfill({ status: 200, json: { ok: true } });
			}
			return route.fallback();
		});
		await page.getByTestId('open-delete-account-btn').click();
		await page.getByTestId('delete-handle-input').fill('apex_driver');
		await page.getByTestId('confirm-delete-account-btn').click();
		await expect.poll(() => deletedCalled).toBe(true);
		await expect(page).toHaveURL('/');
		await expect(page.getByTestId('auth-button')).toContainText('Sign In');

		// Verify COPPA 13+ gate, under-13 guest redirect, and explicit Terms registration payload
		await page.route('**/api/auth/register', async (route) => {
			const body = route.request().postDataJSON() as Record<string, unknown>;
			expect(body.ageConfirmed).toBe(true);
			expect(body.termsAccepted).toBe(true);
			return route.fulfill({
				status: 201,
				json: {
					user: {
						id: 'u-reg-13',
						handle: typeof body.handle === 'string' ? body.handle : 'pilot_13',
						authProvider: 'local',
						hasEmail: false,
						emailVerified: false
					}
				}
			});
		});
		await page.getByTestId('auth-button').click();
		await page.getByTestId('auth-tab-register').click();
		await expect(page.getByTestId('auth-consent-checkbox')).toBeVisible();
		await page.getByTestId('under-13-guest-btn').click();
		await expect(page.getByTestId('auth-modal')).toBeHidden();

		await page.getByTestId('auth-button').click();
		await page.getByTestId('auth-tab-register').click();
		await page.getByLabel('Player Handle').fill('pilot_13');
		await page.getByLabel('Password').fill('SafeDriver13!');
		await page.getByTestId('auth-consent-checkbox').check();
		await page.getByTestId('auth-submit-btn').click();
		await expect(page.getByTestId('auth-modal')).toBeHidden();

		const healthRes = await page.request.get('/api/health');
		expect(healthRes.status()).toBe(200);
		expect(healthRes.headers()['cache-control']).toBe('no-store');
		expect(await healthRes.json()).toMatchObject({
			ok: true,
			db: 'disabled',
			version: '0.0.1'
		});

		expect(
			consoleErrors.filter((msg) => !msg.includes('the server responded with a status of 503'))
		).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('allows guest launch, SPA Hub return, and game re-entry when window.sessionStorage getter throws', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.addInitScript(() => {
			Object.defineProperty(window, 'sessionStorage', {
				configurable: true,
				get() {
					throw new DOMException('Blocked sessionStorage', 'SecurityError');
				}
			});
		});

		await page.goto('/games/ping-pong');
		await expect(page.getByTestId('game-access-gate')).toBeVisible();
		await expect(page.getByTestId('guest-continue-btn')).toBeVisible();
		await page.getByTestId('guest-continue-btn').click();

		await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();
		await page.getByRole('button', { name: 'Start match' }).click();
		await expect(page.getByLabel('Ping Pong court')).toBeVisible();

		// Return to Hub and re-enter via SPA navigation; guest session survives in tab memory
		await page.getByTestId('shell-hub-link').click();
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await page.getByTestId('play-game-ping-pong').click();
		await expect(page).toHaveURL(/\/games\/ping-pong$/);
		await expect(page.getByTestId('game-access-gate')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('cancels delayed game music and cache refills when exiting back to Hub mid-load', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.addInitScript(() => {
			const w = window as unknown as {
				__sqTrackAfterExit?: boolean;
				__sqStartedAfterExit?: number;
				__sqDecodedAfterExit?: number;
			};
			w.__sqTrackAfterExit = false;
			w.__sqStartedAfterExit = 0;
			w.__sqDecodedAfterExit = 0;
			const origCreateSource = Object.getOwnPropertyDescriptor(
				AudioContext.prototype,
				'createBufferSource'
			)?.value as ((this: AudioContext) => AudioBufferSourceNode) | undefined;
			if (origCreateSource) {
				AudioContext.prototype.createBufferSource = function (this: AudioContext) {
					const src = origCreateSource.call(this);
					const origStart = src.start.bind(src);
					src.start = function (...args: Parameters<AudioBufferSourceNode['start']>) {
						if (w.__sqTrackAfterExit && src.loop) {
							w.__sqStartedAfterExit = (w.__sqStartedAfterExit ?? 0) + 1;
						}
						return origStart(...args);
					};
					return src;
				};
			}
			const origDecode = Object.getOwnPropertyDescriptor(AudioContext.prototype, 'decodeAudioData')
				?.value as AudioContext['decodeAudioData'] | undefined;
			if (origDecode) {
				AudioContext.prototype.decodeAudioData = function (
					this: AudioContext,
					...args: Parameters<AudioContext['decodeAudioData']>
				) {
					if (w.__sqTrackAfterExit) {
						w.__sqDecodedAfterExit = (w.__sqDecodedAfterExit ?? 0) + 1;
					}
					return origDecode.apply(this, args);
				};
			}
		});

		let releaseMusic!: () => void;
		let musicRequested = false;
		const musicGate = new Promise<void>((resolve) => {
			releaseMusic = resolve;
		});

		await page.route('**/audio/pingpong/bgm_lofi.*', async (route) => {
			musicRequested = true;
			await musicGate;
			await route.continue();
		});

		await page.goto('/games/ping-pong');
		await page.getByTestId('guest-continue-btn').click();
		await page.getByRole('button', { name: 'Start match' }).click();
		await expect(page.getByLabel('Ping Pong court')).toBeVisible();
		await expect.poll(() => musicRequested).toBe(true);

		// Exit back to Hub while bgm_lofi is still pending, mark exit boundary, then release network response
		await page.getByTestId('shell-hub-link').click();
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await page.evaluate(() => {
			const w = window as unknown as { __sqTrackAfterExit?: boolean };
			w.__sqTrackAfterExit = true;
		});

		releaseMusic();
		await page.waitForTimeout(350);

		const postExitStats = await page.evaluate(() => {
			const w = window as unknown as {
				__sqStartedAfterExit?: number;
				__sqDecodedAfterExit?: number;
			};
			return {
				startedAfterExit: w.__sqStartedAfterExit ?? 0,
				decodedAfterExit: w.__sqDecodedAfterExit ?? 0
			};
		});
		expect(postExitStats.startedAfterExit).toBe(0);
		expect(postExitStats.decodedAfterExit).toBe(0);

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('isolates owner-scoped Hub card metrics and preserves zero vertical layout shift across cards', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 720 });
		await page.goto('/');
		await expect(page.getByTestId('game-hub')).toBeVisible();

		const slugs = ['kerb-racing', 'ping-pong', 'neon-dash'] as const;
		const beforeHeights: Record<string, number> = {};
		for (const slug of slugs) {
			const box = await page.getByTestId(`game-card-${slug}`).boundingBox();
			expect(box).not.toBeNull();
			beforeHeights[slug] = box?.height ?? 0;
		}

		// Seed guest raw saves (without cached metrics key) to verify ownerId isolation & legacy backfill
		await page.evaluate(() => {
			sessionStorage.setItem(
				'sq_game_v1_neon-dash/guest',
				JSON.stringify({
					schemaVersion: 1,
					records: { 'neon-pulse': 85, 'gravity-shift': 0 }
				})
			);
			sessionStorage.setItem(
				'sq_game_v1_kerb-racing/other-user',
				JSON.stringify({
					schemaVersion: 3,
					selectedCarId: 'apex-gt',
					selectedTrackId: 'club-circuit',
					records: {
						'club-circuit': { bestLapSeconds: 39.5, medal: 'gold', completedLaps: 3 }
					}
				})
			);
		});

		await page.reload();
		await expect(page.getByTestId('game-metrics-neon-dash')).toContainText('Best 85%');
		await expect(page.getByTestId('game-metrics-kerb-racing')).toHaveCount(0);
		await expect(page.getByTestId('game-metrics-empty-kerb-racing')).toBeAttached();

		for (const slug of slugs) {
			const afterBox = await page.getByTestId(`game-card-${slug}`).boundingBox();
			expect(afterBox).not.toBeNull();
			expect(Math.abs((afterBox?.height ?? 0) - beforeHeights[slug])).toBeLessThanOrEqual(1);
		}
	});

	test('keeps leaderboard API requests off / until navigating to /leaderboards and gates disabled slugs', async ({
		page
	}) => {
		let globalBoardRequests = 0;
		await page.route('**/api/leaderboards/global**', async (route) => {
			globalBoardRequests += 1;
			await route.continue();
		});

		await page.setViewportSize({ width: 390, height: 640 });
		await page.goto('/');
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await page.waitForTimeout(200);
		expect(globalBoardRequests).toBe(0);

		await page.goto('/leaderboards');
		await expect(page.getByTestId('leaderboard-section')).toBeVisible();
		await expect.poll(() => globalBoardRequests).toBeGreaterThanOrEqual(1);

		const disabledRes = await page.goto('/games/unshipped-arcade-test');
		expect(disabledRes?.status()).toBe(404);
		await expect(page.getByTestId('game-route-error')).toBeVisible();
		await expect(page.getByTestId('game-route-error')).toContainText('HTTP 404');

		const rootMissingRes = await page.goto('/missing-platform-route-check');
		expect(rootMissingRes?.status()).toBe(404);
		await expect(page.getByTestId('root-error-page')).toBeVisible();
		await expect(page.getByTestId('root-error-page')).toContainText('HTTP 404');
	});

	for (const [slug, earlyCue, music] of [
		['skyhook', 'hook_fire', 'bgm_skyhook'],
		['shooter', 'gun_pistol', 'bgm_combat']
	]) {
		test(`${slug} is playable while first-action audio loads and defers music until play`, async ({
			page
		}) => {
			const releaseAudio = Promise.withResolvers<void>();
			let audioRequested = false;
			const musicRequests: string[] = [];
			const musicPath = new RegExp(`/audio/${slug}/${music}\\.(ogg|mp3)[?]v=[a-f0-9]{16}$`);
			page.on('request', (request) => {
				if (musicPath.test(request.url())) musicRequests.push(request.url());
			});
			await page.route(
				new RegExp(`/audio/${slug}/${earlyCue}\\.(ogg|mp3)[?]v=[a-f0-9]{16}$`),
				async (route) => {
					audioRequested = true;
					await releaseAudio.promise;
					await route.continue();
				}
			);

			try {
				await page.goto(`/games/${slug}`);
				await page.getByTestId('guest-continue-btn').click();
				await expect(page.getByTestId(`${slug}-menu`)).toBeVisible({ timeout: 15_000 });
				await expect.poll(() => audioRequested).toBe(true);
				expect(musicRequests).toHaveLength(0);
				await page.getByTestId(`${slug}-start-btn`).click();
				await expect(page.getByTestId(`${slug}-menu`)).toHaveCount(0);
				await expect.poll(() => musicRequests.length).toBeGreaterThan(0);
				await page.getByTestId('shell-hub-link').click();
				await expect(page).toHaveURL('/');
			} finally {
				releaseAudio.resolve();
			}
		});
	}

	test('keeps Hub and game cold-load transfer budgets well under production targets', async ({
		browser
	}) => {
		const measureRouteTransfer = async (
			path: string,
			waitReady?: (p: Page) => Promise<void>
		): Promise<{ rawBytes: number; wireBytes: number; urls: string[] }> => {
			const context = await browser.newContext();
			const routePage = await context.newPage();
			let rawBytes = 0;
			let wireBytes = 0;
			const urls: string[] = [];
			const pending: Promise<void>[] = [];
			routePage.on('response', (response) => {
				urls.push(response.url());
				pending.push(
					(async () => {
						try {
							const headers = response.headers();
							const encoding = headers['content-encoding'];
							const contentType = headers['content-type'] ?? '';
							const lenHeader = Number(headers['content-length']) || 0;
							if (response.status() >= 300 && response.status() < 400) {
								return;
							}
							const buf = await response.body();
							rawBytes += buf.byteLength;
							const isCompressedMedia =
								contentType.startsWith('audio/') ||
								contentType.startsWith('image/png') ||
								contentType.startsWith('image/webp');
							const estimatedWireBytes = isCompressedMedia
								? buf.byteLength
								: gzipSync(buf).byteLength;
							wireBytes +=
								encoding && encoding !== 'identity' && lenHeader > 0
									? lenHeader
									: estimatedWireBytes;
						} catch {
							// Ignore aborted/redirected empty bodies during navigation teardown
						}
					})()
				);
			});
			await routePage.goto(path, { waitUntil: 'networkidle' });
			if (waitReady) {
				await routePage.getByTestId('guest-continue-btn').click();
				await waitReady(routePage);
				await routePage.waitForLoadState('networkidle');
			}
			await Promise.all(pending);
			await context.close();
			return { rawBytes, wireBytes, urls };
		};

		const hub = await measureRouteTransfer('/');
		const kerb = await measureRouteTransfer('/games/kerb-racing', async (p) => {
			await expect(p.getByTestId('main-menu')).toBeVisible();
		});
		const pong = await measureRouteTransfer('/games/ping-pong', async (p) => {
			await expect(p.getByRole('button', { name: 'Start match' })).toBeVisible();
		});
		const dash = await measureRouteTransfer('/games/neon-dash', async (p) => {
			await expect(p.getByRole('heading', { name: 'Choose a stage' })).toBeVisible();
		});
		const skyhook = await measureRouteTransfer('/games/skyhook', async (p) => {
			await expect(p.getByTestId('skyhook-menu')).toBeVisible({ timeout: 15_000 });
		});
		const pacman = await measureRouteTransfer('/games/pacman', async (p) => {
			await expect(p.getByTestId('pacman-menu')).toBeVisible({ timeout: 15_000 });
		});
		const shooter = await measureRouteTransfer('/games/shooter', async (p) => {
			await expect(p.getByTestId('shooter-menu')).toBeVisible({ timeout: 15_000 });
		});
		const nebula = await measureRouteTransfer('/games/nebula-dash', async (p) => {
			await expect(p.getByTestId('nebula-menu-overlay')).toBeVisible({ timeout: 15_000 });
		});

		console.info(
			`[Transfer Budget] hub=${(hub.wireBytes / 1024).toFixed(1)} kB gz (${(hub.rawBytes / 1024).toFixed(1)} kB raw), kerb=${(kerb.wireBytes / 1024).toFixed(1)} kB gz (${(kerb.rawBytes / 1024).toFixed(1)} kB raw), ping-pong=${(pong.wireBytes / 1024).toFixed(1)} kB gz (${(pong.rawBytes / 1024).toFixed(1)} kB raw), neon-dash=${(dash.wireBytes / 1024).toFixed(1)} kB gz (${(dash.rawBytes / 1024).toFixed(1)} kB raw), skyhook=${(skyhook.wireBytes / 1024).toFixed(1)} kB gz (${(skyhook.rawBytes / 1024).toFixed(1)} kB raw), pacman=${(pacman.wireBytes / 1024).toFixed(1)} kB gz (${(pacman.rawBytes / 1024).toFixed(1)} kB raw), shooter=${(shooter.wireBytes / 1024).toFixed(1)} kB gz (${(shooter.rawBytes / 1024).toFixed(1)} kB raw), nebula-dash=${(nebula.wireBytes / 1024).toFixed(1)} kB gz (${(nebula.rawBytes / 1024).toFixed(1)} kB raw)`
		);
		expect(hub.urls.some((u) => /pixi|rapier/i.test(u))).toBe(false);
		expect(kerb.urls.some((u) => /pixi|rapier/i.test(u))).toBe(false);
		expect(pong.urls.some((u) => /pixi|rapier|three/i.test(u))).toBe(false);
		expect(dash.urls.some((u) => /pixi|rapier|three/i.test(u))).toBe(false);
		expect(pacman.urls.some((u) => /pixi|rapier|three/i.test(u))).toBe(false);
		expect(shooter.urls.some((u) => /rapier|three/i.test(u))).toBe(false);
		expect(nebula.urls.some((u) => /rapier|three/i.test(u))).toBe(false);
		expect(skyhook.urls.filter((u) => new URL(u).pathname.endsWith('.wasm'))).toHaveLength(1);
		expect(hub.wireBytes).toBeLessThan(120 * 1024);
		expect(kerb.wireBytes).toBeLessThan(360 * 1024);
		expect(pong.wireBytes).toBeLessThan(260 * 1024);
		expect(dash.wireBytes).toBeLessThan(260 * 1024);
		expect(skyhook.wireBytes).toBeLessThan(1650 * 1024);
		expect(pacman.wireBytes).toBeLessThan(260 * 1024);
		expect(shooter.wireBytes).toBeLessThan(520 * 1024);
		// Includes preloaded SFX + menu BGM (~436 kB; heavy combat/boss BGM lazy-loaded) + ~325 kB gz app/PixiJS chunks
		expect(nebula.wireBytes).toBeLessThan(900 * 1024);
		expect(hub.rawBytes).toBeLessThan(380 * 1024);
		expect(kerb.rawBytes).toBeLessThan(1100 * 1024);
		expect(pong.rawBytes).toBeLessThan(480 * 1024);
		expect(dash.rawBytes).toBeLessThan(480 * 1024);
		expect(skyhook.rawBytes).toBeLessThan(3550 * 1024);
		expect(pacman.rawBytes).toBeLessThan(480 * 1024);
		expect(shooter.rawBytes).toBeLessThan(1300 * 1024);
		expect(nebula.rawBytes).toBeLessThan(1700 * 1024);
	});
});
