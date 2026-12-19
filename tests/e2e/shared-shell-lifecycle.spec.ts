import { expect, test, type Page } from '@playwright/test';

interface ShellGameFixture {
	readonly slug: string;
	readonly startPlay: (page: Page) => Promise<void>;
	readonly sendActiveInput: (page: Page) => Promise<void>;
	readonly assertPaused: (page: Page) => Promise<void>;
	readonly assertResumed: (page: Page) => Promise<void>;
	readonly assertRestarted: (page: Page) => Promise<void>;
}

const SHELL_GAMES: readonly ShellGameFixture[] = [
	{
		slug: 'kerb-racing',
		startPlay: async (page) => {
			await page.getByTestId('drive-now-btn').click();
			await expect(page.getByTestId('speed-value')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.press('KeyW');
		},
		assertPaused: async (page) => {
			await expect(page.getByTestId('pause-modal')).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByTestId('pause-modal')).toBeHidden();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByTestId('pause-modal')).toBeHidden();
			await expect(page.getByTestId('speed-value')).toHaveText('0');
		}
	},
	{
		slug: 'ping-pong',
		startPlay: async (page) => {
			await page.getByRole('button', { name: 'Start match' }).click();
			await expect(page.getByLabel('Ping Pong court')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.press('KeyW');
		},
		assertPaused: async (page) => {
			await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
			await expect(page.getByLabel('Scoreboard')).toBeVisible();
		}
	},
	{
		slug: 'neon-dash',
		startPlay: async (page) => {
			await page.getByRole('button', { name: /Neon Pulse/ }).click();
			await expect(page.getByLabel('Neon Dash playfield')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.press('Space');
		},
		assertPaused: async (page) => {
			await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
			await expect(page.getByLabel('Neon Dash playfield')).toBeVisible();
		}
	},
	{
		slug: 'skyhook',
		startPlay: async (page) => {
			await page.getByTestId('skyhook-start-btn').click();
			await expect(page.getByTestId('skyhook-menu')).toHaveCount(0);
			await expect(page.getByLabel('Skyhook Physics Arena')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.down('Space');
			await page.waitForTimeout(180);
			await page.keyboard.up('Space');
		},
		assertPaused: async (page) => {
			await expect(page.getByTestId('skyhook-pause-modal')).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByTestId('skyhook-pause-modal')).toHaveCount(0);
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByTestId('skyhook-pause-modal')).toHaveCount(0);
			await expect(page.getByTestId('skyhook-arena')).toBeVisible();
		}
	},
	{
		slug: 'pacman',
		startPlay: async (page) => {
			await page.getByTestId('pacman-start-btn').click();
			await expect(page.getByTestId('pacman-menu')).toHaveCount(0);
			await expect(page.getByLabel('Pac-Man arcade maze')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.press('ArrowLeft');
		},
		assertPaused: async (page) => {
			await expect(page.getByTestId('pacman-pause-modal')).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByTestId('pacman-pause-modal')).toHaveCount(0);
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByTestId('pacman-pause-modal')).toHaveCount(0);
			await expect(page.getByTestId('pacman-score')).toHaveText('00');
		}
	},
	{
		slug: 'shooter',
		startPlay: async (page) => {
			await page.getByTestId('shooter-start-btn').click();
			await expect(page.getByTestId('shooter-menu')).toHaveCount(0);
			await expect(page.getByLabel('Shooter Tactical Arena')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.press('Digit2');
			await page.keyboard.press('Space');
		},
		assertPaused: async (page) => {
			await expect(page.getByTestId('shooter-pause-modal')).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByTestId('shooter-pause-modal')).toHaveCount(0);
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByTestId('shooter-pause-modal')).toHaveCount(0);
			await expect(page.getByTestId('shooter-score')).toHaveText('0');
		}
	},
	{
		slug: 'nebula-dash',
		startPlay: async (page) => {
			await page.getByTestId('nebula-deploy-btn').click();
			await expect(page.getByTestId('nebula-menu-overlay')).toBeHidden();
			await expect(page.getByLabel('Nebula Dash Tactical Flight Corridor')).toBeVisible();
		},
		sendActiveInput: async (page) => {
			await page.keyboard.press('Digit2');
			await page.keyboard.press('Space');
		},
		assertPaused: async (page) => {
			await expect(page.getByTestId('nebula-pause-overlay')).toBeVisible();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Resume');
		},
		assertResumed: async (page) => {
			await expect(page.getByTestId('nebula-pause-overlay')).toBeHidden();
			await expect(page.getByTestId('shell-pause-btn')).toContainText('Pause');
		},
		assertRestarted: async (page) => {
			await expect(page.getByTestId('nebula-pause-overlay')).toBeHidden();
			await expect(page.getByTestId('nebula-upper-hud')).toBeVisible();
		}
	}
];

test.describe('Shared GameShell lifecycle adapter across all registered games', () => {
	for (const game of SHELL_GAMES) {
		test(`${game.slug} handles launch, input, pause (P), resume, restart, mute (M) & hub exit`, async ({
			page
		}) => {
			const consoleErrors: string[] = [];
			const pageErrors: string[] = [];
			page.on('console', (msg) => {
				if (msg.type() === 'error') consoleErrors.push(msg.text());
			});
			page.on('pageerror', (err) => {
				pageErrors.push(err.message);
			});

			await page.goto(`/games/${game.slug}`);
			await page.getByTestId('guest-continue-btn').click();
			await expect(page.getByTestId('game-shell-bar')).toBeVisible();

			await game.startPlay(page);
			await game.sendActiveInput(page);

			// Shared P key pause & shell-pause-btn resume
			await page.keyboard.press('KeyP');
			await game.assertPaused(page);
			await page.getByTestId('shell-pause-btn').click();
			await game.assertResumed(page);

			// Pause again, trigger shared shell-restart-btn & verify clean resume
			await page.keyboard.press('KeyP');
			await game.assertPaused(page);
			await page.getByTestId('shell-restart-btn').click();
			await game.assertRestarted(page);

			// Shared M mute toggle & visibilitychange silence hook
			const muteBtn = page.getByTestId('shell-mute-btn');
			const initialMuted = await muteBtn.getAttribute('aria-pressed');
			await page.keyboard.press('KeyM');
			await expect(muteBtn).toHaveAttribute(
				'aria-pressed',
				initialMuted === 'true' ? 'false' : 'true'
			);
			await page.keyboard.press('KeyM');

			// Shared return to Hub link
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL(/\/$/);
			await expect(page.getByTestId('game-hub')).toBeVisible();

			expect(consoleErrors).toEqual([]);
			expect(pageErrors).toEqual([]);
		});
	}
});
