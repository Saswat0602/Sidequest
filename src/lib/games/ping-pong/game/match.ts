import type { Settings } from '../progression/state.js';
export const COURT_WIDTH = 1000;
export const COURT_HEIGHT = 620;
export const SMASH_COOLDOWN = 2.2;
export const powerSymbols = ['2×', '↕', '◇', '»'] as const;
export const powerColors = ['#ffd284', '#a6ddd1', '#c5e58b', '#ff9d78'] as const;
export const powerDescriptions = [
	'Split the ball',
	'Extend your paddle',
	'Block one goal',
	'Accelerate the ball'
] as const;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const paddle = () => ({
	y: 310,
	vy: 0,
	height: 108,
	cooldown: 0,
	armed: 0,
	mega: 0,
	shield: false,
	score: 0
});
const ball = () => ({
	x: 500,
	y: 310,
	vx: 0,
	vy: 0,
	spin: 0,
	owner: 0,
	generation: 0,
	active: false,
	charged: false
});
const pickup = () => ({ x: 0, y: 0, kind: 0, life: 0 });
export const powers = ['Multiball', 'Mega paddle', 'Goal shield', 'Hyper surge'] as const;
const profiles = {
	rookie: [430, 0.22, 58, 0.14],
	pro: [640, 0.11, 24, 0.36],
	overlord: [860, 0.04, 7, 0.62]
};
export class Match {
	readonly pads = [paddle(), paddle()];
	readonly balls = [ball(), ball(), ball()];
	readonly axis = [0, 0];
	readonly pointer = [NaN, NaN];
	readonly orbs = [pickup(), pickup()];
	powerLabel = '';
	powerOwner = 0;
	powerTimer = 0;
	powerHits = 0;
	smashHits = 0;
	smashAces = 0;
	shieldSaves = 0;
	rally = 0;
	best = 0;
	winner = -1;
	serve = 0.85;
	direction = 1;
	hits = 0;
	lastHitSide = 0;
	lastHitX = 500;
	lastHitY = 310;
	lastShieldSide = 0;
	lastShieldY = 310;
	private spawn = 5;
	private reaction = 0;
	private aim = 310;
	constructor(
		readonly settings: Settings,
		private random: () => number = Math.random
	) {
		this.direction = random() < 0.5 ? -1 : 1;
	}
	smash(side: number): boolean {
		const p = this.pads[side];
		if (this.winner >= 0 || p.cooldown > 0) return false;
		p.armed = 0.24;
		p.cooldown = SMASH_COOLDOWN;
		return true;
	}
	private move(side: number, dt: number) {
		const p = this.pads[side];
		p.armed = Math.max(0, p.armed - dt);
		p.cooldown = Math.max(0, p.cooldown - dt);
		p.mega = Math.max(0, p.mega - dt);
		p.height = p.mega > 0 ? 160 : 108;
		let target = this.pointer[side],
			speed = 1500;
		if (side === 1 && this.settings.mode === 'solo') {
			const [max, delay, error, chance] = profiles[this.settings.ai];
			speed = max;
			this.reaction -= dt;
			if (this.reaction <= 0) {
				this.reaction = delay;
				let b = this.balls[0];
				for (const next of this.balls) if (next.active && (!b.active || next.x > b.x)) b = next;
				const t = b.active && b.vx > 0 ? Math.max(0, (950 - b.x) / b.vx) : 0;
				const projected = (b.y + b.vy * t - 24) % 1144;
				this.aim =
					b.vx > 0
						? 24 + 572 - Math.abs(Math.abs(projected) - 572) + (this.random() - 0.5) * 2 * error
						: 310;
				if (b.x > 800 && this.random() < chance) this.smash(1);
			}
			target = this.aim;
		}
		const delta = Number.isFinite(target)
			? clamp(target - p.y, -speed * dt, speed * dt)
			: this.axis[side] * 700 * dt;
		const y = clamp(p.y + delta, 16 + p.height / 2, 604 - p.height / 2);
		p.vy = (y - p.y) / dt;
		p.y = y;
	}
	private power(b: ReturnType<typeof ball>, o: ReturnType<typeof pickup>) {
		const p = this.pads[b.owner];
		o.life = 0;
		this.powerLabel = powers[o.kind];
		this.powerOwner = b.owner;
		this.powerTimer = 1.9;
		this.powerHits++;
		if (o.kind === 0) {
			const clone = this.balls.find((item) => !item.active);
			if (clone) {
				clone.x = b.x;
				clone.y = b.y;
				clone.vx = Math.sign(b.vx) * Math.max(540, Math.abs(b.vx) * 0.9);
				clone.vy = -b.vy + (this.random() - 0.5) * 220;
				clone.spin = 0;
				clone.owner = b.owner;
				clone.charged = false;
				clone.generation++;
				clone.active = true;
			}
		}
		if (o.kind === 1) p.mega = 9;
		if (o.kind === 2) p.shield = true;
		if (o.kind === 3) {
			const scale = clamp(1320 / Math.hypot(b.vx, b.vy), 1, 1.28);
			b.vx *= scale;
			b.vy *= scale;
			b.spin += this.random() < 0.5 ? -380 : 380;
			b.charged = true;
		}
	}
	private advance(b: ReturnType<typeof ball>, dt: number) {
		const side = b.vx < 0 ? 0 : 1,
			sign = side === 0 ? 1 : -1,
			p = this.pads[side];
		const old = b.x,
			oldY = b.y;
		b.vy = clamp(b.vy + b.spin * dt, -1100, 1100);
		b.spin *= Math.exp(-1.3 * dt);
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		if (b.y < 24 || b.y > 596) {
			b.y = clamp(b.y, 24, 596);
			b.vy = b.y === 24 ? Math.abs(b.vy) : -Math.abs(b.vy);
		}
		const face = side === 0 ? 52 : 948;
		const crosses = (old - face) * sign >= 0 && (b.x - face) * sign <= 0;
		const contactY = crosses ? oldY + ((b.y - oldY) * (face - old)) / (b.x - old) : b.y;
		if (crosses && Math.abs(contactY - p.y) <= p.height / 2 + 8) {
			const angle = clamp((contactY - p.y) / (p.height / 2), -1, 1) * 1.02;
			const normalSpeed = Math.min(1220, Math.max(580, Math.hypot(b.vx, b.vy) * 1.065 + 18));
			b.charged = p.armed > 0;
			if (b.charged) this.smashHits++;
			const speed = b.charged ? Math.min(1420, Math.max(960, normalSpeed * 1.32)) : normalSpeed;
			b.x = face + sign;
			b.vx = sign * speed * Math.cos(angle);
			b.vy = speed * Math.sin(angle);
			b.spin = b.spin * 0.25 + clamp(p.vy * 0.42, -520, 520);
			b.owner = side;
			p.armed = 0;
			this.rally++;
			this.best = Math.max(this.best, this.rally);
			this.hits++;
			this.lastHitSide = side;
			this.lastHitX = face;
			this.lastHitY = clamp(contactY, 24, 596);
		}
		for (const orb of this.orbs) {
			if (orb.life > 0 && Math.hypot(b.x - orb.x, b.y - orb.y) < 30) this.power(b, orb);
		}
		if (b.x >= -8 && b.x <= 1008) return;
		if (p.shield) {
			this.shieldSaves++;
			this.lastShieldSide = side;
			this.lastShieldY = clamp(b.y, 24, 596);
			p.shield = false;
			b.vx = sign * Math.abs(b.vx);
			b.x = side === 0 ? 9 : 991;
			return;
		}
		b.active = false;
		const scorer = 1 - side;
		if (b.charged) this.smashAces++;
		if (++this.pads[scorer].score >= this.settings.target) {
			this.winner = scorer;
			return;
		}
		if (!this.balls.some((item) => item.active)) {
			this.direction = scorer === 0 ? 1 : -1;
			this.serve = 0.85;
			this.rally = 0;
			for (const orb of this.orbs) orb.life = 0;
		}
	}
	step(dt: number) {
		if (this.winner >= 0) return;
		this.powerTimer = Math.max(0, this.powerTimer - dt);
		this.move(0, dt);
		this.move(1, dt);
		if (this.serve > 0) {
			this.serve -= dt;
			if (this.serve <= 0) {
				const b = this.balls[0];
				b.generation++;
				b.active = true;
				b.x = 500;
				b.y = 310;
				b.vx = this.direction * 430;
				b.vy = (this.random() - 0.5) * 300;
				b.spin = 0;
				b.charged = false;
				b.owner = this.direction > 0 ? 0 : 1;
			}
			return;
		}
		if (this.settings.rules === 'overdrive') {
			for (const orb of this.orbs) orb.life = Math.max(0, orb.life - dt);
			this.spawn -= dt;
			const available = this.orbs[0].life <= 0 ? this.orbs[0] : this.orbs[1];
			if (this.spawn <= 0 && available.life <= 0) {
				this.spawn = 6.2 + this.random() * 3.5;
				available.x = 340 + 320 * this.random();
				available.y = 95 + 430 * this.random();
				available.kind = Math.floor(this.random() * 4);
				available.life = 11;
			}
		}
		for (const b of this.balls) if (b.active && this.winner < 0) this.advance(b, dt);
	}
}
