import { COURT_HEIGHT, COURT_WIDTH, powerColors, powerSymbols, type Match } from '../game/match.js';
import { DEFAULT_TABLE_THEME, type TableTheme } from '../progression/state.js';
import { TABLE_PALETTES, type TablePalette } from './court-themes.js';

export { TABLE_PALETTES, type TablePalette } from './court-themes.js';

export const BALL_SLOTS = 3;
export const TRAIL_POINTS = 12;
export const SPARK_CAP = 18;

const netDashes = [8, 10];
const solidLine: number[] = [];

export class CourtPose {
	readonly pads: number[];
	readonly balls: { x: number; y: number; generation: number }[];
	readonly recoilOffset: [number, number] = [0, 0];

	readonly trailX = new Float64Array(BALL_SLOTS * TRAIL_POINTS);
	readonly trailY = new Float64Array(BALL_SLOTS * TRAIL_POINTS);
	readonly trailHead = new Int32Array(BALL_SLOTS);
	readonly trailCount = new Int32Array(BALL_SLOTS);
	readonly trailGen = new Int32Array(BALL_SLOTS);

	readonly sparkX = new Float64Array(SPARK_CAP);
	readonly sparkY = new Float64Array(SPARK_CAP);
	readonly sparkVx = new Float64Array(SPARK_CAP);
	readonly sparkVy = new Float64Array(SPARK_CAP);
	readonly sparkLife = new Float64Array(SPARK_CAP);
	readonly sparkMaxLife = new Float64Array(SPARK_CAP);
	readonly sparkKind = new Uint8Array(SPARK_CAP);
	private sparkCursor = 0;

	constructor(match: Match) {
		this.pads = match.pads.map((pad) => pad.y);
		this.balls = match.balls.map(({ x, y, generation }) => ({ x, y, generation }));
		for (let i = 0; i < BALL_SLOTS; i++) {
			this.trailGen[i] = match.balls[i]?.generation ?? 0;
		}
	}

	capture(match: Match): void {
		for (let i = 0; i < this.pads.length; i++) this.pads[i] = match.pads[i].y;
		for (let i = 0; i < this.balls.length; i++) {
			const previous = this.balls[i];
			const ball = match.balls[i];
			previous.x = ball.x;
			previous.y = ball.y;
			previous.generation = ball.generation;
		}
	}

	resetPose(match?: Match): void {
		this.recoilOffset[0] = 0;
		this.recoilOffset[1] = 0;
		this.trailHead.fill(0);
		this.trailCount.fill(0);
		this.sparkLife.fill(0);
		this.sparkCursor = 0;
		if (!match) return;
		this.capture(match);
		for (let i = 0; i < BALL_SLOTS; i++) {
			this.trailGen[i] = match.balls[i]?.generation ?? 0;
		}
	}

	triggerRecoil(side: number, smashed: boolean): void {
		if (side !== 0 && side !== 1) return;
		const magnitude = smashed ? 10.5 : 6.5;
		this.recoilOffset[side] = side === 0 ? -magnitude : magnitude;
	}

	spawnSparks(x: number, y: number, dirX: number, count: number, kind: 0 | 1 | 2): void {
		const total = count > SPARK_CAP ? SPARK_CAP : count;
		const baseAngle = dirX >= 0 ? 0 : Math.PI;
		for (let n = 0; n < total; n++) {
			const slot = this.findSparkSlot();
			const spread = total > 1 ? (n / (total - 1) - 0.5) * 1.9 : 0;
			const angle = baseAngle + spread;
			const speed = (kind === 1 ? 340 : 230) + ((n * 53) % 140);
			const life = kind === 1 ? 0.28 : 0.22;
			this.sparkX[slot] = x;
			this.sparkY[slot] = y;
			this.sparkVx[slot] = Math.cos(angle) * speed;
			this.sparkVy[slot] = Math.sin(angle) * speed;
			this.sparkLife[slot] = life;
			this.sparkMaxLife[slot] = life;
			this.sparkKind[slot] = kind;
		}
	}

	stepEffects(dt: number): void {
		if (dt <= 0) return;
		const recoilDecay = Math.exp(-22 * dt);
		this.recoilOffset[0] *= recoilDecay;
		this.recoilOffset[1] *= recoilDecay;
		if (Math.abs(this.recoilOffset[0]) < 0.05) this.recoilOffset[0] = 0;
		if (Math.abs(this.recoilOffset[1]) < 0.05) this.recoilOffset[1] = 0;

		const drag = Math.exp(-6.5 * dt);
		for (let i = 0; i < SPARK_CAP; i++) {
			if (this.sparkLife[i] <= 0) continue;
			this.sparkX[i] += this.sparkVx[i] * dt;
			this.sparkY[i] += this.sparkVy[i] * dt;
			this.sparkVx[i] *= drag;
			this.sparkVy[i] *= drag;
			const next = this.sparkLife[i] - dt;
			this.sparkLife[i] = next > 0 ? next : 0;
		}
	}

	interpolate(previous: CourtPose, match: Match, alpha: number): void {
		for (let i = 0; i < this.pads.length; i++) {
			const start = previous.pads[i];
			this.pads[i] = start + (match.pads[i].y - start) * alpha;
		}
		for (let i = 0; i < this.balls.length; i++) {
			const start = previous.balls[i];
			const ball = match.balls[i];
			const fraction = start.generation === ball.generation ? alpha : 1;
			const x = start.x + (ball.x - start.x) * fraction;
			const y = start.y + (ball.y - start.y) * fraction;
			this.balls[i].x = x;
			this.balls[i].y = y;

			if (!ball.active || match.serve > 0) {
				this.trailHead[i] = 0;
				this.trailCount[i] = 0;
				this.trailGen[i] = ball.generation;
				continue;
			}
			if (this.trailGen[i] !== ball.generation) {
				this.trailHead[i] = 0;
				this.trailCount[i] = 0;
				this.trailGen[i] = ball.generation;
			}
			this.pushTrailPoint(i, x, y);
		}
	}

	private findSparkSlot(): number {
		for (let i = 0; i < SPARK_CAP; i++) {
			const idx = (this.sparkCursor + i) % SPARK_CAP;
			if (this.sparkLife[idx] <= 0) {
				this.sparkCursor = (idx + 1) % SPARK_CAP;
				return idx;
			}
		}
		const idx = this.sparkCursor;
		this.sparkCursor = (idx + 1) % SPARK_CAP;
		return idx;
	}

	private pushTrailPoint(ballIndex: number, x: number, y: number): void {
		const base = ballIndex * TRAIL_POINTS;
		const head = this.trailHead[ballIndex];
		const count = this.trailCount[ballIndex];
		if (count > 0) {
			const prevIdx = base + ((head - 1 + TRAIL_POINTS) % TRAIL_POINTS);
			const dx = x - this.trailX[prevIdx];
			const dy = y - this.trailY[prevIdx];
			if (dx * dx + dy * dy < 0.5) return;
		}
		this.trailX[base + head] = x;
		this.trailY[base + head] = y;
		this.trailHead[ballIndex] = (head + 1) % TRAIL_POINTS;
		if (count < TRAIL_POINTS) {
			this.trailCount[ballIndex] = count + 1;
		}
	}
}

export function drawCourt(
	ctx: CanvasRenderingContext2D,
	match: Match,
	night: boolean,
	pose: CourtPose,
	theme: TableTheme = DEFAULT_TABLE_THEME
): void {
	const palette = TABLE_PALETTES[theme][night ? 'night' : 'day'];
	drawSurface(ctx, palette);
	drawPaddles(ctx, match, pose, palette);
	drawBallsAndTrails(ctx, match, pose, palette);
	if (match.serve > 0) {
		drawBall(ctx, 500, 310, false, palette);
		drawServeArrow(ctx, match.direction, palette);
	}
	for (const orb of match.orbs) {
		if (orb.life > 0) drawPickup(ctx, orb, palette);
	}
	drawSparks(ctx, pose, palette);
}

function drawSurface(ctx: CanvasRenderingContext2D, palette: TablePalette): void {
	ctx.fillStyle = palette.base;
	ctx.fillRect(0, 0, COURT_WIDTH, COURT_HEIGHT);
	ctx.fillStyle = palette.stripe;
	for (let y = 20; y < 600; y += 80) ctx.fillRect(18, y, 964, 40);

	ctx.strokeStyle = palette.line;
	ctx.lineWidth = 3;
	ctx.strokeRect(17, 17, 966, 586);
	ctx.globalAlpha = 0.32;
	ctx.beginPath();
	ctx.arc(500, 310, 84, 0, 2 * Math.PI);
	ctx.moveTo(18, 310);
	ctx.lineTo(982, 310);
	ctx.stroke();
	ctx.globalAlpha = 0.85;
	ctx.strokeStyle = palette.net;
	ctx.setLineDash(netDashes);
	ctx.beginPath();
	ctx.moveTo(500, 19);
	ctx.lineTo(500, 601);
	ctx.stroke();
	ctx.setLineDash(solidLine);
	ctx.globalAlpha = 1;
}

function drawPaddles(
	ctx: CanvasRenderingContext2D,
	match: Match,
	pose: CourtPose,
	palette: TablePalette
): void {
	for (let side = 0; side < 2; side++) {
		const pad = match.pads[side];
		const x = (side === 0 ? 29 : 956) + pose.recoilOffset[side];
		ctx.fillStyle =
			pad.armed > 0 ? palette.paddleArmed : side === 0 ? palette.paddleLeft : palette.paddleRight;
		ctx.fillRect(x, pose.pads[side] - pad.height / 2, 15, pad.height);
		if (pad.shield) {
			ctx.fillStyle = powerColors[2];
			ctx.fillRect(side === 0 ? 5 : 991, 20, 4, 580);
		}
	}
}

function drawBallsAndTrails(
	ctx: CanvasRenderingContext2D,
	match: Match,
	pose: CourtPose,
	palette: TablePalette
): void {
	for (let i = 0; i < match.balls.length; i++) {
		const ball = match.balls[i];
		if (!ball.active) continue;
		const { x, y } = pose.balls[i];
		drawSpinTrail(ctx, pose, i, ball.charged, Math.abs(ball.spin) > 65, palette);
		drawBall(ctx, x, y, ball.charged, palette);
	}
}

function drawSpinTrail(
	ctx: CanvasRenderingContext2D,
	pose: CourtPose,
	ballIndex: number,
	charged: boolean,
	highSpin: boolean,
	palette: TablePalette
): void {
	const count = pose.trailCount[ballIndex];
	if (count < 2) return;
	const base = ballIndex * TRAIL_POINTS;
	const head = pose.trailHead[ballIndex];
	ctx.strokeStyle = charged ? palette.trailCharged : highSpin ? palette.net : palette.trail;
	ctx.lineCap = 'round';
	for (let k = 1; k < count; k++) {
		const prevIdx = base + ((head - count + k - 1 + TRAIL_POINTS) % TRAIL_POINTS);
		const currIdx = base + ((head - count + k + TRAIL_POINTS) % TRAIL_POINTS);
		const progress = k / (count - 1);
		ctx.globalAlpha = progress * (charged ? 0.68 : highSpin ? 0.45 : 0.3);
		ctx.lineWidth = (charged ? 7.5 : 4.5) * progress;
		ctx.beginPath();
		ctx.moveTo(pose.trailX[prevIdx], pose.trailY[prevIdx]);
		ctx.lineTo(pose.trailX[currIdx], pose.trailY[currIdx]);
		ctx.stroke();
	}
	ctx.globalAlpha = 1;
	ctx.lineCap = 'butt';
}

function drawServeArrow(
	ctx: CanvasRenderingContext2D,
	direction: number,
	palette: TablePalette
): void {
	const startX = 500 + direction * 22;
	const tipX = 500 + direction * 76;
	const wingX = 500 + direction * 61;
	ctx.strokeStyle = palette.serveArrow;
	ctx.fillStyle = palette.serveArrow;
	ctx.lineWidth = 3;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.globalAlpha = 0.92;
	ctx.beginPath();
	ctx.moveTo(startX, 310);
	ctx.lineTo(tipX - direction * 4, 310);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(tipX, 310);
	ctx.lineTo(wingX, 301);
	ctx.lineTo(wingX, 319);
	ctx.closePath();
	ctx.fill();
	ctx.globalAlpha = 1;
	ctx.lineCap = 'butt';
	ctx.lineJoin = 'miter';
}

function drawBall(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	charged: boolean,
	palette: TablePalette
): void {
	ctx.fillStyle = charged ? palette.ballCharged : palette.ball;
	ctx.beginPath();
	ctx.arc(x, y, 8, 0, 2 * Math.PI);
	ctx.fill();
}

function drawPickup(
	ctx: CanvasRenderingContext2D,
	orb: Match['orbs'][number],
	palette: TablePalette
): void {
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
	ctx.fillStyle = palette.base;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.font = 'bold 22px monospace';
	ctx.fillText(powerSymbols[orb.kind], orb.x, orb.y);
}

function drawSparks(ctx: CanvasRenderingContext2D, pose: CourtPose, palette: TablePalette): void {
	for (let i = 0; i < SPARK_CAP; i++) {
		const life = pose.sparkLife[i];
		if (life <= 0) continue;
		const ratio = life / pose.sparkMaxLife[i];
		const kind = pose.sparkKind[i];
		ctx.strokeStyle =
			kind === 1 ? palette.trailCharged : kind === 2 ? powerColors[2] : palette.ball;
		ctx.globalAlpha = ratio * 0.92;
		ctx.lineWidth = kind === 1 ? 2.8 : 2;
		ctx.beginPath();
		ctx.moveTo(pose.sparkX[i], pose.sparkY[i]);
		ctx.lineTo(pose.sparkX[i] - pose.sparkVx[i] * 0.022, pose.sparkY[i] - pose.sparkVy[i] * 0.022);
		ctx.stroke();
	}
	ctx.globalAlpha = 1;
}
