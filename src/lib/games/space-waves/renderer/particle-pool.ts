import { Particle, ParticleContainer, Rectangle, type Texture } from 'pixi.js';

const POOL_SIZE = 128;

/**
 * Pre-warmed fixed-capacity PixiJS v8 ParticleContainer pool.
 * Zero heap allocations or addChild/removeChild calls during gameplay.
 */
export class ParticlePool {
	public readonly container: ParticleContainer;
	private readonly items: Particle[] = [];
	private readonly active = new Uint8Array(POOL_SIZE);
	private readonly vx = new Float32Array(POOL_SIZE);
	private readonly vy = new Float32Array(POOL_SIZE);
	private readonly life = new Float32Array(POOL_SIZE);
	private readonly maxLife = new Float32Array(POOL_SIZE);
	private readonly baseScale = new Float32Array(POOL_SIZE);
	private readonly spin = new Float32Array(POOL_SIZE);
	private readonly gravity = new Float32Array(POOL_SIZE);

	private cursor = 0;
	private seed = 0x9e3779b9;
	private destroyed = false;

	constructor(texture: Texture, additive = true) {
		this.container = new ParticleContainer({
			texture,
			boundsArea: new Rectangle(-4096, -2048, 65536, 4096),
			dynamicProperties: {
				position: true,
				rotation: true,
				color: true,
				vertex: true,
				uvs: false
			}
		});
		this.container.eventMode = 'none';
		if (additive) this.container.blendMode = 'add';

		for (let i = 0; i < POOL_SIZE; i += 1) {
			const particle = new Particle({
				texture,
				x: -99999,
				y: -99999,
				scaleX: 0,
				scaleY: 0,
				anchorX: 0.5,
				anchorY: 0.5,
				alpha: 0,
				tint: 0xffffff
			});
			this.items.push(particle);
			this.container.addParticle(particle);
		}
	}

	private nextRand(): number {
		let s = this.seed;
		s ^= s << 13;
		s ^= s >>> 17;
		s ^= s << 5;
		this.seed = s >>> 0;
		return (this.seed & 0xfffffff) / 0x10000000;
	}

	private acquireSlot(): number {
		const idx = this.cursor;
		this.cursor = (idx + 1) % POOL_SIZE;
		return idx;
	}

	public spawnOne(
		x: number,
		y: number,
		velX: number,
		velY: number,
		lifeSec: number,
		scale: number,
		tint: number,
		gravityPx = 0,
		spinRad = 0
	): void {
		if (this.destroyed) return;
		const i = this.acquireSlot();
		const p = this.items[i];
		this.active[i] = 1;
		this.vx[i] = velX;
		this.vy[i] = velY;
		this.life[i] = lifeSec;
		this.maxLife[i] = Math.max(0.01, lifeSec);
		this.baseScale[i] = scale;
		this.gravity[i] = gravityPx;
		this.spin[i] = spinRad;

		p.x = x;
		p.y = y;
		p.scaleX = scale;
		p.scaleY = scale;
		p.rotation = this.nextRand() * Math.PI * 2;
		p.tint = tint;
		p.alpha = 1;
	}

	public emitCrashBurst(x: number, y: number, tint: number, count = 22): void {
		for (let n = 0; n < count; n += 1) {
			const angle = (n / count) * Math.PI * 2 + (this.nextRand() - 0.5) * 0.45;
			const speed = 110 + this.nextRand() * 240;
			const scale = 0.55 + this.nextRand() * 0.85;
			const lifeSec = 0.28 + this.nextRand() * 0.28;
			this.spawnOne(
				x,
				y,
				Math.cos(angle) * speed,
				Math.sin(angle) * speed,
				lifeSec,
				scale,
				n % 3 === 0 ? 0xffffff : tint,
				360,
				(this.nextRand() - 0.5) * 14
			);
		}
	}

	public emitSlideSpark(x: number, y: number, dirY: number, tint: number): void {
		const vx = -(75 + this.nextRand() * 110);
		const vy = dirY * (25 + this.nextRand() * 85);
		this.spawnOne(x, y, vx, vy, 0.14 + this.nextRand() * 0.12, 0.45 + this.nextRand() * 0.25, tint);
	}

	public emitDiamondBurst(x: number, y: number, tint: number): void {
		for (let n = 0; n < 10; n += 1) {
			const angle = (n / 10) * Math.PI * 2;
			const speed = 70 + this.nextRand() * 120;
			this.spawnOne(
				x,
				y,
				Math.cos(angle) * speed,
				Math.sin(angle) * speed,
				0.26 + this.nextRand() * 0.18,
				0.55,
				n % 2 === 0 ? 0xffffff : tint
			);
		}
	}

	public update(dt: number): void {
		if (this.destroyed) return;
		for (let i = 0; i < POOL_SIZE; i += 1) {
			if (this.active[i] === 0) continue;
			const remaining = this.life[i] - dt;
			const p = this.items[i];
			if (remaining <= 0) {
				this.active[i] = 0;
				p.alpha = 0;
				p.scaleX = 0;
				p.scaleY = 0;
				continue;
			}
			this.life[i] = remaining;
			const ratio = remaining / this.maxLife[i];
			this.vy[i] += this.gravity[i] * dt;
			p.x += this.vx[i] * dt;
			p.y += this.vy[i] * dt;
			p.rotation += this.spin[i] * dt;
			p.alpha = ratio;
			const s = this.baseScale[i] * (0.3 + 0.7 * ratio);
			p.scaleX = s;
			p.scaleY = s;
		}
		this.container.update();
	}

	public clear(): void {
		for (let i = 0; i < POOL_SIZE; i += 1) {
			this.active[i] = 0;
			const p = this.items[i];
			p.alpha = 0;
			p.scaleX = 0;
			p.scaleY = 0;
		}
		this.container.update();
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.container.destroy({ children: false });
	}
}
