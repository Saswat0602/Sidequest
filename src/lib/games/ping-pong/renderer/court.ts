import { COURT_HEIGHT, COURT_WIDTH, powerColors, powerSymbols, type Match } from '../game/match.js';

export class CourtPose {
	readonly pads: number[];
	readonly balls: { x: number; y: number; generation: number }[];

	constructor(match: Match) {
		this.pads = match.pads.map((pad) => pad.y);
		this.balls = match.balls.map(({ x, y, generation }) => ({ x, y, generation }));
	}

	capture(match: Match) {
		for (let i = 0; i < this.pads.length; i++) this.pads[i] = match.pads[i].y;
		for (let i = 0; i < this.balls.length; i++) {
			const previous = this.balls[i];
			const ball = match.balls[i];
			previous.x = ball.x;
			previous.y = ball.y;
			previous.generation = ball.generation;
		}
	}

	interpolate(previous: CourtPose, match: Match, alpha: number) {
		for (let i = 0; i < this.pads.length; i++) {
			const start = previous.pads[i];
			this.pads[i] = start + (match.pads[i].y - start) * alpha;
		}
		for (let i = 0; i < this.balls.length; i++) {
			const start = previous.balls[i];
			const ball = match.balls[i];
			const fraction = start.generation === ball.generation ? alpha : 1;
			this.balls[i].x = start.x + (ball.x - start.x) * fraction;
			this.balls[i].y = start.y + (ball.y - start.y) * fraction;
		}
	}
}

export function drawCourt(
	ctx: CanvasRenderingContext2D,
	match: Match,
	night: boolean,
	pose: CourtPose
): void {
	ctx.fillStyle = night ? '#16392e' : '#21533e';
	ctx.fillRect(0, 0, COURT_WIDTH, COURT_HEIGHT);
	ctx.fillStyle = night ? '#1a3f33' : '#255a43';
	for (let y = 20; y < 600; y += 80) ctx.fillRect(18, y, 964, 40);

	ctx.strokeStyle = '#b8cfb1';
	ctx.lineWidth = 3;
	ctx.strokeRect(17, 17, 966, 586);
	ctx.globalAlpha = 0.32;
	ctx.beginPath();
	ctx.arc(500, 310, 84, 0, 2 * Math.PI);
	ctx.moveTo(18, 310);
	ctx.lineTo(982, 310);
	ctx.stroke();
	ctx.globalAlpha = 0.85;
	ctx.setLineDash(netDashes);
	ctx.beginPath();
	ctx.moveTo(500, 19);
	ctx.lineTo(500, 601);
	ctx.stroke();
	ctx.setLineDash(solidLine);
	ctx.globalAlpha = 1;

	for (let side = 0; side < 2; side++) {
		const pad = match.pads[side];
		const x = side === 0 ? 29 : 956;
		ctx.fillStyle = pad.armed > 0 ? '#ffd284' : side === 0 ? '#f8f4e4' : '#ffad83';
		ctx.fillRect(x, pose.pads[side] - pad.height / 2, 15, pad.height);
		if (pad.shield) {
			ctx.fillStyle = powerColors[2];
			ctx.fillRect(side === 0 ? 5 : 991, 20, 4, 580);
		}
	}
	for (let i = 0; i < match.balls.length; i++) {
		const ball = match.balls[i];
		const { x, y } = pose.balls[i];
		if (!ball.active) continue;
		ctx.strokeStyle = ball.charged ? '#ffae7a' : '#ecd8a5';
		ctx.globalAlpha = ball.charged ? 0.65 : 0.22;
		ctx.lineWidth = ball.charged ? 7 : 4;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x - ball.vx * 0.037, y - ball.vy * 0.037);
		ctx.stroke();
		ctx.globalAlpha = 1;
		drawBall(ctx, x, y, ball.charged);
	}
	if (match.serve > 0) drawBall(ctx, 500, 310, false);
	for (const orb of match.orbs) if (orb.life > 0) drawPickup(ctx, orb);
}

const netDashes = [8, 10];
const solidLine: number[] = [];

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, charged: boolean): void {
	ctx.fillStyle = charged ? '#ffbf83' : '#fff0b9';
	ctx.beginPath();
	ctx.arc(x, y, 8, 0, 2 * Math.PI);
	ctx.fill();
}

function drawPickup(ctx: CanvasRenderingContext2D, orb: Match['orbs'][number]): void {
	const color = powerColors[orb.kind];
	ctx.strokeStyle = color;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.arc(orb.x, orb.y, 27 + 3 * Math.sin(orb.life * 8), 0, 2 * Math.PI);
	ctx.stroke();
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.arc(orb.x, orb.y, 22, 0, 2 * Math.PI);
	ctx.fill();
	ctx.fillStyle = '#142e23';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.font = 'bold 22px monospace';
	ctx.fillText(powerSymbols[orb.kind], orb.x, orb.y);
}
