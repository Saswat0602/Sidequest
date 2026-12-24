import {
	PACMAN_COLS,
	PACMAN_ROWS,
	PACMAN_TILE,
	RED_ZONE_COORDS
} from '#lib/games/pacman/game/maze.js';
import { DIR_DX, DIR_DY } from '#lib/games/pacman/game/rules.js';
import type {
	FruitId,
	GamePhase,
	GhostEntity,
	PacEntity,
	WaveMode
} from '#lib/games/pacman/game/types.js';

const DASH_PATTERN = [4, 4];
const SOLID_PATTERN: number[] = [];

function lerpWrap(prev: number, curr: number, alpha: number): number {
	if (Math.abs(curr - prev) > 2) return curr;
	return prev + (curr - prev) * alpha;
}

export function drawFruitVector(
	ctx: CanvasRenderingContext2D,
	id: FruitId,
	x: number,
	y: number,
	scale = 1
): void {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(scale, scale);
	if (id === 'cherry') {
		ctx.strokeStyle = '#38a169';
		ctx.lineWidth = 1.6;
		ctx.beginPath();
		ctx.moveTo(-4, 2);
		ctx.quadraticCurveTo(0, -8, 6, -6);
		ctx.moveTo(4, 3);
		ctx.quadraticCurveTo(3, -5, 6, -6);
		ctx.stroke();
		ctx.fillStyle = '#d94440';
		ctx.beginPath();
		ctx.arc(-4, 4, 4.1, 0, Math.PI * 2);
		ctx.arc(4, 5, 4.1, 0, Math.PI * 2);
		ctx.fill();
	} else if (id === 'strawberry') {
		ctx.fillStyle = '#d94466';
		ctx.beginPath();
		ctx.moveTo(-6, -3);
		ctx.lineTo(6, -3);
		ctx.lineTo(0, 8);
		ctx.closePath();
		ctx.fill();
		ctx.fillStyle = '#48bb78';
		ctx.fillRect(-5, -6, 10, 3);
	} else if (id === 'orange' || id === 'apple') {
		ctx.fillStyle = id === 'orange' ? '#d9843b' : '#c93430';
		ctx.beginPath();
		ctx.arc(0, 1, 6.8, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = '#48bb78';
		ctx.fillRect(id === 'orange' ? -1 : 0, -8, id === 'orange' ? 3 : 4, 3);
	} else if (id === 'melon') {
		ctx.fillStyle = '#2ea86a';
		ctx.beginPath();
		ctx.arc(0, 1, 7.2, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = '#175539';
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(-3, -6);
		ctx.lineTo(-3, 8);
		ctx.moveTo(3, -6);
		ctx.lineTo(3, 8);
		ctx.stroke();
	} else if (id === 'galaxian') {
		ctx.fillStyle = '#ecc94b';
		ctx.beginPath();
		ctx.moveTo(0, -8);
		ctx.lineTo(7, 6);
		ctx.lineTo(0, 2);
		ctx.lineTo(-7, 6);
		ctx.closePath();
		ctx.fill();
		ctx.fillStyle = '#d94440';
		ctx.fillRect(-2, -3, 4, 4);
	} else if (id === 'bell') {
		ctx.fillStyle = '#ecc94b';
		ctx.beginPath();
		ctx.arc(0, 0, 6, Math.PI, 0);
		ctx.lineTo(7, 6);
		ctx.lineTo(-7, 6);
		ctx.closePath();
		ctx.fill();
		ctx.fillStyle = '#4eaec9';
		ctx.fillRect(-2, 6, 4, 2.5);
	} else {
		ctx.strokeStyle = '#4eaec9';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.arc(0, -4, 4, 0, Math.PI * 2);
		ctx.moveTo(0, 0);
		ctx.lineTo(0, 8);
		ctx.moveTo(0, 4);
		ctx.lineTo(4, 4);
		ctx.moveTo(0, 7);
		ctx.lineTo(4, 7);
		ctx.stroke();
	}
	ctx.restore();
}

export function drawPacManSprite(
	ctx: CanvasRenderingContext2D,
	pac: PacEntity,
	phase: GamePhase,
	deathProgress: number,
	alpha: number
): void {
	const px = lerpWrap(pac.prevX, pac.x, alpha) * PACMAN_TILE;
	const py = lerpWrap(pac.prevY, pac.y, alpha) * PACMAN_TILE;

	ctx.save();
	ctx.translate(px, py);

	if (phase === 'DYING') {
		const prog = Math.min(1, deathProgress);
		if (prog < 0.95) {
			const open = prog * Math.PI;
			ctx.fillStyle = '#f5c948';
			ctx.beginPath();
			ctx.moveTo(0, 0);
			ctx.arc(0, 0, 9, -Math.PI / 2 + open, Math.PI * 1.5 - open);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		return;
	}

	let rot = 0;
	if (pac.dir === 'DOWN') rot = Math.PI / 2;
	else if (pac.dir === 'LEFT') rot = Math.PI;
	else if (pac.dir === 'UP') rot = -Math.PI / 2;

	const mouth = phase === 'PLAYING' ? Math.abs(Math.sin(pac.mouth)) * 0.55 : 0.22;
	ctx.rotate(rot);
	ctx.fillStyle = '#f5c948';
	ctx.beginPath();
	ctx.moveTo(0, 0);
	ctx.arc(0, 0, 9, mouth, Math.PI * 2 - mouth);
	ctx.closePath();
	ctx.fill();
	ctx.restore();
}

export function drawGhostSprite(
	ctx: CanvasRenderingContext2D,
	g: GhostEntity,
	time: number,
	frightTimer: number,
	alpha: number
): void {
	const px = lerpWrap(g.prevX, g.x, alpha) * PACMAN_TILE;
	const py = lerpWrap(g.prevY, g.y, alpha) * PACMAN_TILE;
	const isFright = g.state === 'FRIGHT';
	const isEyes = g.state === 'EATEN' || g.state === 'ENTERING';
	const flash = isFright && frightTimer <= 2.0 && Math.floor(time * 10) % 2 === 0;

	ctx.save();
	ctx.translate(px, py);

	if (!isEyes) {
		ctx.fillStyle = isFright ? (flash ? '#f4f4f1' : '#255387') : g.color;
		ctx.beginPath();
		ctx.arc(0, -2, 8.5, Math.PI, 0);
		const w = Math.floor(time * 10) % 2 === 0 ? 1.5 : -1.5;
		ctx.lineTo(8.5, 8.5);
		ctx.lineTo(4.2, 6 + w);
		ctx.lineTo(0, 8.5);
		ctx.lineTo(-4.2, 6 - w);
		ctx.lineTo(-8.5, 8.5);
		ctx.closePath();
		ctx.fill();
	}

	if (isFright) {
		const faceCol = flash ? '#d94440' : '#f2c6a0';
		ctx.fillStyle = faceCol;
		ctx.fillRect(-4, -3, 2.5, 2.5);
		ctx.fillRect(1.5, -3, 2.5, 2.5);
		ctx.strokeStyle = faceCol;
		ctx.lineWidth = 1.4;
		ctx.beginPath();
		ctx.moveTo(-5, 3);
		ctx.lineTo(-2.5, 1.5);
		ctx.lineTo(0, 3);
		ctx.lineTo(2.5, 1.5);
		ctx.lineTo(5, 3);
		ctx.stroke();
	} else {
		const dx = g.dir === 'NONE' ? -1 : DIR_DX[g.dir];
		const dy = g.dir === 'NONE' ? 0 : DIR_DY[g.dir];
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.ellipse(-3.2, -2.5, 2.6, 3.2, 0, 0, Math.PI * 2);
		ctx.ellipse(3.2, -2.5, 2.6, 3.2, 0, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = '#1d4675';
		ctx.beginPath();
		ctx.arc(-3.2 + dx * 1.3, -2.5 + dy * 1.5, 1.4, 0, Math.PI * 2);
		ctx.arc(3.2 + dx * 1.3, -2.5 + dy * 1.5, 1.4, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

export function drawAiVisualizerOverlay(
	ctx: CanvasRenderingContext2D,
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity],
	globalMode: WaveMode
): void {
	ctx.save();
	ctx.strokeStyle = 'rgba(217, 68, 64, 0.78)';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	for (let i = 0; i < RED_ZONE_COORDS.length; i += 1) {
		const [c, r] = RED_ZONE_COORDS[i];
		const cx = c * PACMAN_TILE + PACMAN_TILE * 0.5;
		const cy = r * PACMAN_TILE + PACMAN_TILE * 0.5;
		ctx.moveTo(cx - 4, cy - 4);
		ctx.lineTo(cx + 4, cy + 4);
		ctx.moveTo(cx + 4, cy - 4);
		ctx.lineTo(cx - 4, cy + 4);
	}
	ctx.stroke();

	const blinky = ghosts[0];
	const inky = ghosts[2];
	const clyde = ghosts[3];

	if (clyde.state === 'NORMAL') {
		ctx.strokeStyle = 'rgba(217, 132, 59, 0.42)';
		ctx.setLineDash(DASH_PATTERN);
		ctx.beginPath();
		ctx.arc(clyde.x * PACMAN_TILE, clyde.y * PACMAN_TILE, 8 * PACMAN_TILE, 0, Math.PI * 2);
		ctx.stroke();
		ctx.setLineDash(SOLID_PATTERN);
	}

	if (inky.state === 'NORMAL' && globalMode === 'CHASE') {
		ctx.strokeStyle = 'rgba(78, 174, 201, 0.55)';
		ctx.setLineDash(DASH_PATTERN);
		ctx.beginPath();
		ctx.moveTo(blinky.x * PACMAN_TILE, blinky.y * PACMAN_TILE);
		ctx.lineTo((inky.targetX + 0.5) * PACMAN_TILE, (inky.targetY + 0.5) * PACMAN_TILE);
		ctx.stroke();
		ctx.setLineDash(SOLID_PATTERN);
	}

	for (let i = 0; i < 4; i += 1) {
		const g = ghosts[i];
		if (g.state !== 'NORMAL' && g.state !== 'EATEN') continue;
		const tx = Math.max(0.5, Math.min(PACMAN_COLS - 0.5, g.targetX + 0.5)) * PACMAN_TILE;
		const ty = Math.max(0.5, Math.min(PACMAN_ROWS - 0.5, g.targetY + 0.5)) * PACMAN_TILE;
		ctx.strokeStyle = g.color;
		ctx.globalAlpha = 0.6;
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(g.x * PACMAN_TILE, g.y * PACMAN_TILE);
		ctx.lineTo(tx, ty);
		ctx.stroke();
		ctx.globalAlpha = 0.92;
		ctx.strokeRect(tx - 6, ty - 6, 12, 12);
	}
	ctx.restore();
}

export function drawScoreCallout(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	value: number,
	ink: string,
	bg: string,
	border: string
): void {
	const label = String(value);
	const halfW = label.length >= 4 ? 21 : 17;
	ctx.fillStyle = bg;
	ctx.strokeStyle = border;
	ctx.lineWidth = 1.25;
	ctx.beginPath();
	ctx.roundRect(x - halfW, y - 9, halfW * 2, 18, 4);
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = ink;
	ctx.font = 'bold 11px monospace';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(label, x, y + 0.5);
	ctx.textBaseline = 'alphabetic';
}
