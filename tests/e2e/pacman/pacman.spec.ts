import { expect, test } from '@playwright/test';

test.describe('Pac-Man (Game #5 — 1980 Canvas 2D Arcade)', () => {
	test('launches via GameShell, runs 60 Hz maze gameplay, AI Telemetry [T], Day/Night theme, pause (P), wheel guard, and 5x leak check', async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(err.message));

		await page.goto('/games/pacman?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('pacman-menu')).toBeVisible();
		await expect(page.getByLabel('Pac-Man arcade maze')).toBeVisible();

		// Desktop pointer should NOT show touch D-pad automatically
		await expect(page.getByTestId('pacman-touch-dpad')).toHaveCount(0);

		await page.getByTestId('pacman-start-btn').click();
		await expect(page.getByTestId('pacman-menu')).toHaveCount(0);

		// Toggle 1980 AI Telemetry panel via [T]
		await page.keyboard.press('KeyT');
		await expect(page.getByTestId('pacman-telemetry-panel')).toBeVisible();
		await expect(page.getByTestId('pacman-telemetry-panel')).toContainText('BLINKY');
		await expect(page.getByTestId('pacman-telemetry-panel')).toContainText('CLYDE');

		// Wait past 3.8s intro jingle for live pellet consumption
		await page.keyboard.press('ArrowLeft');
		await expect
			.poll(async () => Number((await page.getByTestId('pacman-score').textContent()) ?? '0'), {
				timeout: 10_000
			})
			.toBeGreaterThan(0);

		// Verify play-surface wheel/contextmenu cancellation and zero scroll
		const stageBox = await page.getByLabel('Pac-Man arcade maze').boundingBox();
		if (stageBox) {
			await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2);
			await page.mouse.wheel(0, 120);
		}
		expect(await page.evaluate(() => window.scrollY)).toBe(0);

		// Pause cleanly via P and verify gameplay simulation stops advancing while paused
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('pacman-pause-modal')).toBeVisible();
		const scoreBeforePause = await page.getByTestId('pacman-score').textContent();
		await page.waitForTimeout(220);
		expect(await page.getByTestId('pacman-score').textContent()).toBe(scoreBeforePause);

		// Switch theme Night -> Day while paused
		await page.getByTestId('shell-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');

		await page.getByTestId('pacman-resume-btn').click();
		await expect(page.getByTestId('pacman-pause-modal')).toHaveCount(0);

		// Verify ?perf=1 telemetry updates
		await expect(page.getByTestId('perf-monitor')).toBeVisible();
		await expect
			.poll(async () => (await page.getByTestId('perf-monitor').textContent()) ?? '')
			.toContain('FPS');

		// 5x enter/exit leak check back to Hub and into Pac-Man
		for (let i = 0; i < 4; i += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await page.getByTestId('play-game-pacman').click();
			await expect(page.getByTestId('pacman-menu')).toBeVisible();
		}

		await page.getByTestId('pacman-start-btn').click();
		await expect(page.getByTestId('pacman-menu')).toHaveCount(0);
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('pacman-pause-modal')).toBeVisible();

		expect(errors).toEqual([]);
	});

	test('reveals touch D-pad only after real touch event, caps mobile DPR <= 1.5, and fits 390x844 & 844x390', async ({
		browser
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			hasTouch: true,
			isMobile: true,
			deviceScaleFactor: 3
		});
		try {
			const page = await context.newPage();
			const errors: string[] = [];
			page.on('console', (msg) => {
				if (msg.type() === 'error') errors.push(msg.text());
			});
			page.on('pageerror', (err) => errors.push(err.message));

			await page.goto('/games/pacman');
			await page.getByTestId('guest-continue-btn').click();
			await expect(page.getByTestId('pacman-start-btn')).toBeVisible();

			// Before any pointerType === 'touch' event, touch D-pad stays hidden
			await expect(page.getByTestId('pacman-touch-dpad')).toHaveCount(0);

			// Real touch tap reveals the D-pad and launches gameplay
			await page.getByTestId('pacman-start-btn').tap();
			await expect(page.getByTestId('pacman-touch-dpad')).toBeVisible();
			await page.getByTestId('pacman-dpad-left').tap();

			// Verify zero RAF callbacks when paused without ?perf=1 overlay
			await page.keyboard.press('KeyP');
			await expect(page.getByTestId('pacman-pause-modal')).toBeVisible();
			const pausedRafCount = await page.evaluate(async () => {
				const origRaf = window.requestAnimationFrame.bind(window);
				let count = 0;
				window.requestAnimationFrame = (cb) => {
					count += 1;
					return origRaf(cb);
				};
				await new Promise((resolve) => setTimeout(resolve, 140));
				window.requestAnimationFrame = origRaf;
				return count;
			});
			expect(pausedRafCount).toBe(0);
			await page.getByTestId('pacman-resume-btn').tap();
			await expect(page.getByTestId('pacman-pause-modal')).toHaveCount(0);

			const portraitMetrics = await page.evaluate(() => {
				const canvas = document.querySelector('canvas');
				const rect = canvas?.getBoundingClientRect();
				return {
					scrollWidth: document.documentElement.scrollWidth,
					innerWidth: window.innerWidth,
					canvasWidthPx: canvas?.width ?? 0,
					clientWidth: rect?.width ?? 0
				};
			});
			expect(portraitMetrics.scrollWidth).toBeLessThanOrEqual(portraitMetrics.innerWidth + 1);
			if (portraitMetrics.clientWidth > 0) {
				expect(portraitMetrics.canvasWidthPx / portraitMetrics.clientWidth).toBeLessThanOrEqual(
					1.65
				);
			}

			// Verify landscape 844x390 fit and DPR cap
			await page.setViewportSize({ width: 844, height: 390 });
			await expect(page.getByTestId('pacman-touch-dpad')).toBeVisible();
			const landscapeMetrics = await page.evaluate(() => {
				const canvas = document.querySelector('canvas');
				const rect = canvas?.getBoundingClientRect();
				return {
					scrollWidth: document.documentElement.scrollWidth,
					innerWidth: window.innerWidth,
					canvasWidthPx: canvas?.width ?? 0,
					clientWidth: rect?.width ?? 0
				};
			});
			expect(landscapeMetrics.scrollWidth).toBeLessThanOrEqual(landscapeMetrics.innerWidth + 1);
			if (landscapeMetrics.clientWidth > 0) {
				expect(landscapeMetrics.canvasWidthPx / landscapeMetrics.clientWidth).toBeLessThanOrEqual(
					1.65
				);
			}

			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});

	test('cancels delayed Pac-Man audio decode/playback cleanly when exiting back to Hub', async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(err.message));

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
			)?.value as (() => AudioBufferSourceNode) | undefined;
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

		let releaseSiren!: () => void;
		let sirenRequested = false;
		const sirenGate = new Promise<void>((resolve) => {
			releaseSiren = resolve;
		});

		await page.route('**/audio/pacman/siren_tier1.*', async (route) => {
			sirenRequested = true;
			await sirenGate;
			await route.continue();
		});

		await page.goto('/games/pacman');
		await page.getByTestId('guest-continue-btn').click();
		await expect.poll(() => sirenRequested).toBe(true);

		await page.getByTestId('shell-hub-link').click();
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await page.evaluate(() => {
			const w = window as unknown as { __sqTrackAfterExit?: boolean };
			w.__sqTrackAfterExit = true;
		});

		releaseSiren();
		await page.waitForTimeout(350);

		const stats = await page.evaluate(() => {
			const w = window as unknown as {
				__sqStartedAfterExit?: number;
				__sqDecodedAfterExit?: number;
			};
			return {
				startedAfterExit: w.__sqStartedAfterExit ?? 0,
				decodedAfterExit: w.__sqDecodedAfterExit ?? 0
			};
		});
		expect(stats.startedAfterExit).toBe(0);
		expect(stats.decodedAfterExit).toBe(0);
		expect(errors).toEqual([]);
	});

	test('supports optional Remix/Speed mazes and Blueprint/Amber palettes without affecting Classic board', async ({
		page
	}) => {
		const errors: string[] = [];
		const tokenOrScoreReqs: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(err.message));
		page.on('request', (req) => {
			if (req.url().includes('/scores') || req.url().includes('/runs')) {
				tokenOrScoreReqs.push(`${req.method()} ${req.url()}`);
			}
		});

		await page.goto('/games/pacman');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('pacman-menu')).toBeVisible();

		await page.getByTestId('pacman-theme-blueprint').click();
		await expect(page.getByTestId('pacman-theme-blueprint')).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await page.getByTestId('pacman-theme-amber').click();
		await expect(page.getByTestId('pacman-theme-amber')).toHaveAttribute('aria-pressed', 'true');

		await page.getByTestId('pacman-maze-remix').click();
		await expect(page.getByTestId('pacman-maze-remix')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('pacman-start-btn')).toContainText('Remix');

		await page.getByTestId('pacman-maze-speed').click();
		await expect(page.getByTestId('pacman-start-btn')).toContainText('Speed');
		await page.getByTestId('pacman-start-btn').click();
		await expect(page.getByTestId('pacman-menu')).toHaveCount(0);
		await expect(page.getByTestId('pacman-hud')).toContainText('speed Best');
		expect(tokenOrScoreReqs).toEqual([]);
		expect(errors).toEqual([]);
	});
});
