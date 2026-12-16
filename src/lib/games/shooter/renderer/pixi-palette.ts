export interface ShooterPalette {
	readonly background: number;
	readonly floor: number;
	readonly grid: number;
	readonly wallFill: number;
	readonly wallStroke: number;
	readonly spawnGate: number;
	readonly playerFill: number;
	readonly playerStroke: number;
	readonly reticle: number;
	readonly barrelFill: number;
	readonly barrelStripe: number;
	readonly ammoFill: number;
	readonly medkitFill: number;
	readonly enemyHpTrack: number;
}

export const DAY_SHOOTER_PALETTE: ShooterPalette = {
	background: 0xecece8,
	floor: 0xf5f5f2,
	grid: 0xdcdcd6,
	wallFill: 0x3b4d5e,
	wallStroke: 0x141413,
	spawnGate: 0x9f221f,
	playerFill: 0x3b4d5e,
	playerStroke: 0x141413,
	reticle: 0x141413,
	barrelFill: 0xb92b27,
	barrelStripe: 0xf5c948,
	ammoFill: 0x255387,
	medkitFill: 0x1f6e4a,
	enemyHpTrack: 0xd0d0c8
};

export const NIGHT_SHOOTER_PALETTE: ShooterPalette = {
	background: 0x121211,
	floor: 0x171d23,
	grid: 0x252f3a,
	wallFill: 0x2c3a47,
	wallStroke: 0x5c748a,
	spawnGate: 0xe05a55,
	playerFill: 0x3b4d5e,
	playerStroke: 0xf4f4f1,
	reticle: 0xf4f4f1,
	barrelFill: 0xb92b27,
	barrelStripe: 0xdb8c5a,
	ammoFill: 0x7caae0,
	medkitFill: 0x62b38a,
	enemyHpTrack: 0x2c2c28
};

const MAX_SPARKS = 48;
const SPARK_STRIDE = 6; // x, y, vx, vy, ttl, color

/** Fixed-capacity numeric particle ring buffer for zero-GC muzzle/impact/explosion sparks. */
export class ShooterSparkPool {
	private readonly data = new Float64Array(MAX_SPARKS * SPARK_STRIDE);
	private cursor = 0;

	clear(): void {
		this.data.fill(0);
		this.cursor = 0;
	}

	emitBurst(x: number, y: number, count: number, speed: number, colorHex: number): void {
		for (let i = 0; i < count; i++) {
			const idx = this.cursor * SPARK_STRIDE;
			this.cursor = (this.cursor + 1) % MAX_SPARKS;
			const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
			const mag = speed * (0.45 + Math.random() * 0.75);
			this.data[idx] = x;
			this.data[idx + 1] = y;
			this.data[idx + 2] = Math.cos(angle) * mag;
			this.data[idx + 3] = Math.sin(angle) * mag;
			this.data[idx + 4] = 0.22 + Math.random() * 0.14;
			this.data[idx + 5] = colorHex;
		}
	}

	stepAndDraw(
		dt: number,
		drawFn: (x: number, y: number, lifeRatio: number, colorHex: number) => void
	): void {
		for (let i = 0; i < MAX_SPARKS; i++) {
			const idx = i * SPARK_STRIDE;
			const ttl = this.data[idx + 4];
			if (ttl <= 0) continue;
			const nextTtl = Math.max(0, ttl - dt);
			this.data[idx] += this.data[idx + 2] * dt;
			this.data[idx + 1] += this.data[idx + 3] * dt;
			this.data[idx + 2] *= Math.max(0, 1 - dt * 6);
			this.data[idx + 3] *= Math.max(0, 1 - dt * 6);
			this.data[idx + 4] = nextTtl;
			if (nextTtl > 0) {
				drawFn(this.data[idx], this.data[idx + 1], Math.min(1, nextTtl / 0.36), this.data[idx + 5]);
			}
		}
	}
}
