import type { PacmanSimulation } from '#lib/games/pacman/game/engine.js';
import {
	CELL_DOOR,
	CELL_DOT,
	CELL_POWER,
	CELL_WALL,
	getMazeCell,
	PACMAN_COLS,
	PACMAN_HEIGHT,
	PACMAN_ROWS,
	PACMAN_TILE,
	PACMAN_WIDTH
} from '#lib/games/pacman/game/maze.js';
import {
	drawAiVisualizerOverlay,
	drawFruitVector,
	drawGhostSprite,
	drawPacManSprite
} from '#lib/games/pacman/renderer/entity-draw.js';

export interface PacmanRenderOptions {
	readonly night: boolean;
	readonly aiDebug: boolean;
	readonly dpr: number;
}

/**
 * Offscreen wall cache + zero-GC 2D renderer for Pac-Man.
 * Rebuilds static maze walls only when DPR, theme, or level-clear flash state changes.
 */
export class PacmanCanvasRenderer {
	private wallCanvas: HTMLCanvasElement | null = null;
	private wallCtx: CanvasRenderingContext2D | null = null;
	private cachedDpr = 0;
	private cachedNight = false;
	private cachedFlashWhite = false;

	private ensureWallBuffer(
		sim: PacmanSimulation,
		dpr: number,
		night: boolean,
		flashWhite: boolean
	): HTMLCanvasElement | null {
		if (typeof document === 'undefined') return null;
		if (!this.wallCanvas) {
			this.wallCanvas = document.createElement('canvas');
			this.wallCtx = this.wallCanvas.getContext('2d');
		}
		if (!this.wallCtx) return null;

		const safeDpr = Math.max(1, Math.min(2, dpr));
		if (
			this.cachedDpr === safeDpr &&
			this.cachedNight === night &&
			this.cachedFlashWhite === flashWhite
		) {
			return this.wallCanvas;
		}

		this.cachedDpr = safeDpr;
		this.cachedNight = night;
		this.cachedFlashWhite = flashWhite;
		this.wallCanvas.width = Math.round(PACMAN_WIDTH * safeDpr);
		this.wallCanvas.height = Math.round(PACMAN_HEIGHT * safeDpr);

		const wCtx = this.wallCtx;
		wCtx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
		wCtx.fillStyle = night ? '#0b0e16' : '#121824';
		wCtx.fillRect(0, 0, PACMAN_WIDTH, PACMAN_HEIGHT);

		wCtx.fillStyle = flashWhite
			? 'rgba(244, 244, 241, 0.28)'
			: night
				? 'rgba(37, 83, 135, 0.24)'
				: 'rgba(56, 105, 184, 0.22)';
		for (let r = 0; r < PACMAN_ROWS; r += 1) {
			for (let c = 0; c < PACMAN_COLS; c += 1) {
				if (getMazeCell(sim.grid, c, r) === CELL_WALL) {
					wCtx.fillRect(c * PACMAN_TILE, r * PACMAN_TILE, PACMAN_TILE, PACMAN_TILE);
				}
			}
		}

		wCtx.strokeStyle = flashWhite ? '#f4f4f1' : night ? '#4380e3' : '#3568bd';
		wCtx.lineWidth = 2.2;
		wCtx.lineCap = 'round';
		wCtx.lineJoin = 'round';
		wCtx.beginPath();
		for (let r = 0; r < PACMAN_ROWS; r += 1) {
			for (let c = 0; c < PACMAN_COLS; c += 1) {
				const ch = getMazeCell(sim.grid, c, r);
				if (ch !== CELL_WALL) continue;
				const x = c * PACMAN_TILE;
				const y = r * PACMAN_TILE;
				if (getMazeCell(sim.grid, c, r - 1) !== CELL_WALL) {
					wCtx.moveTo(x, y + 2.5);
					wCtx.lineTo(x + PACMAN_TILE, y + 2.5);
				}
				if (getMazeCell(sim.grid, c, r + 1) !== CELL_WALL) {
					wCtx.moveTo(x, y + PACMAN_TILE - 2.5);
					wCtx.lineTo(x + PACMAN_TILE, y + PACMAN_TILE - 2.5);
				}
				if (getMazeCell(sim.grid, c - 1, r) !== CELL_WALL) {
					wCtx.moveTo(x + 2.5, y);
					wCtx.lineTo(x + 2.5, y + PACMAN_TILE);
				}
				if (getMazeCell(sim.grid, c + 1, r) !== CELL_WALL) {
					wCtx.moveTo(x + PACMAN_TILE - 2.5, y);
					wCtx.lineTo(x + PACMAN_TILE - 2.5, y + PACMAN_TILE);
				}
			}
		}
		wCtx.stroke();

		wCtx.fillStyle = '#e594d4';
		for (let r = 0; r < PACMAN_ROWS; r += 1) {
			for (let c = 0; c < PACMAN_COLS; c += 1) {
				if (getMazeCell(sim.grid, c, r) === CELL_DOOR) {
					wCtx.fillRect(c * PACMAN_TILE, r * PACMAN_TILE + PACMAN_TILE * 0.5 - 2, PACMAN_TILE, 4);
				}
			}
		}

		return this.wallCanvas;
	}

	render(
		ctx: CanvasRenderingContext2D,
		sim: PacmanSimulation,
		alpha: number,
		opts: PacmanRenderOptions
	): void {
		const flashWhite = sim.phase === 'LEVEL_CLEAR' && Math.floor(sim.clearFlash) % 2 === 1;
		const wallBuf = this.ensureWallBuffer(sim, opts.dpr, opts.night, flashWhite);
		if (wallBuf) {
			ctx.drawImage(wallBuf, 0, 0, PACMAN_WIDTH, PACMAN_HEIGHT);
		} else {
			ctx.fillStyle = opts.night ? '#101319' : '#171c26';
			ctx.fillRect(0, 0, PACMAN_WIDTH, PACMAN_HEIGHT);
		}

		// Batch small dots
		ctx.fillStyle = '#f2c6a0';
		const grid = sim.grid;
		for (let r = 0; r < PACMAN_ROWS; r += 1) {
			const rowOffset = r * PACMAN_COLS;
			const py = r * PACMAN_TILE + PACMAN_TILE * 0.5 - 2;
			for (let c = 0; c < PACMAN_COLS; c += 1) {
				if (grid[rowOffset + c] === CELL_DOT) {
					ctx.fillRect(c * PACMAN_TILE + PACMAN_TILE * 0.5 - 2, py, 4, 4);
				}
			}
		}

		// Batch blinking power pellets
		const showPower = Math.floor(sim.time * 6) % 2 === 0 || sim.phase !== 'PLAYING';
		if (showPower) {
			ctx.beginPath();
			for (let r = 0; r < PACMAN_ROWS; r += 1) {
				const rowOffset = r * PACMAN_COLS;
				const py = r * PACMAN_TILE + PACMAN_TILE * 0.5;
				for (let c = 0; c < PACMAN_COLS; c += 1) {
					if (grid[rowOffset + c] === CELL_POWER) {
						const px = c * PACMAN_TILE + PACMAN_TILE * 0.5;
						ctx.moveTo(px + 6.5, py);
						ctx.arc(px, py, 6.5, 0, Math.PI * 2);
					}
				}
			}
			ctx.fill();
		}

		if (sim.fruit.active) {
			drawFruitVector(ctx, sim.fruit.id, 14.0 * PACMAN_TILE, 17.5 * PACMAN_TILE, 1.1);
		}
		if (sim.fruitPopup.active) {
			ctx.fillStyle = '#e594d4';
			ctx.font = 'bold 11px monospace';
			ctx.textAlign = 'center';
			ctx.fillText(String(sim.fruitPopup.pts), 14.0 * PACMAN_TILE, 17.8 * PACMAN_TILE);
		}
		if (sim.phase === 'INTRO' || sim.phase === 'READY') {
			ctx.fillStyle = '#f5c948';
			ctx.font = 'bold 15px monospace';
			ctx.textAlign = 'center';
			ctx.fillText('READY!', 14.0 * PACMAN_TILE, 17.85 * PACMAN_TILE);
		}

		if (opts.aiDebug) {
			drawAiVisualizerOverlay(ctx, sim.ghosts, sim.globalMode);
		}

		const renderAlpha = sim.phase === 'PLAYING' ? alpha : 1;
		if (!sim.freezeInfo.active) {
			drawPacManSprite(ctx, sim.pac, sim.phase, sim.deathProgress, renderAlpha);
		}
		if (sim.phase !== 'DYING') {
			for (let i = 0; i < 4; i += 1) {
				const g = sim.ghosts[i];
				if (sim.freezeInfo.active && sim.freezeInfo.ghostId === g.id) continue;
				drawGhostSprite(ctx, g, sim.time, sim.frightTimer, renderAlpha);
			}
		}

		if (sim.freezeInfo.active) {
			ctx.fillStyle = '#7cd7ef';
			ctx.font = 'bold 13px monospace';
			ctx.textAlign = 'center';
			ctx.fillText(String(sim.freezeInfo.pts), sim.freezeInfo.x, sim.freezeInfo.y + 4);
		}
	}

	dispose(): void {
		if (this.wallCanvas) {
			this.wallCanvas.width = 0;
			this.wallCanvas.height = 0;
			this.wallCanvas = null;
			this.wallCtx = null;
		}
		this.cachedDpr = 0;
	}
}
