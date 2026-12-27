export interface ShooterPalette {
	readonly background: number;
	readonly floor: number;
	readonly floorTileAlt: number;
	readonly grid: number;
	readonly wallFill: number;
	readonly wallHighlight: number;
	readonly wallShadow: number;
	readonly wallStroke: number;
	readonly spawnGate: number;
	readonly playerFill: number;
	readonly playerArmor: number;
	readonly playerVisor: number;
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
	floor: 0xf2f2ee,
	floorTileAlt: 0xe8e8e2,
	grid: 0xd8d8d0,
	wallFill: 0x3b4d5e,
	wallHighlight: 0x566e85,
	wallShadow: 0x222c36,
	wallStroke: 0x141413,
	spawnGate: 0x9f221f,
	playerFill: 0x3b4d5e,
	playerArmor: 0x55718a,
	playerVisor: 0x8cc2eb,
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
	floorTileAlt: 0x1b232b,
	grid: 0x252f3a,
	wallFill: 0x2b3946,
	wallHighlight: 0x455b70,
	wallShadow: 0x0e1217,
	wallStroke: 0x627c94,
	spawnGate: 0xe05a55,
	playerFill: 0x3f5870,
	playerArmor: 0x6384a3,
	playerVisor: 0x9cd2ff,
	playerStroke: 0xf4f4f1,
	reticle: 0xf4f4f1,
	barrelFill: 0xb92b27,
	barrelStripe: 0xe8a44a,
	ammoFill: 0x568fd1,
	medkitFill: 0x4ea87b,
	enemyHpTrack: 0x2c2c28
};

export const MAX_SPARKS = 96;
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

	emitDirectionalBurst(
		x: number,
		y: number,
		dirX: number,
		dirY: number,
		count: number,
		speed: number,
		colorHex: number
	): void {
		const hasDir = Math.hypot(dirX, dirY) > 0.1;
		const baseAngle = hasDir ? Math.atan2(dirY, dirX) : 0;
		for (let i = 0; i < count; i++) {
			const idx = this.cursor * SPARK_STRIDE;
			this.cursor = (this.cursor + 1) % MAX_SPARKS;
			const spread = hasDir ? (Math.random() - 0.5) * 1.65 : (Math.PI * 2 * i) / count;
			const angle = baseAngle + spread;
			const mag = speed * (0.45 + Math.random() * 0.85);
			this.data[idx] = x;
			this.data[idx + 1] = y;
			this.data[idx + 2] = Math.cos(angle) * mag;
			this.data[idx + 3] = Math.sin(angle) * mag;
			this.data[idx + 4] = 0.24 + Math.random() * 0.22;
			this.data[idx + 5] = colorHex;
		}
	}

	stepAndDraw(
		dt: number,
		drawFn: (
			x: number,
			y: number,
			vx: number,
			vy: number,
			lifeRatio: number,
			colorHex: number
		) => void
	): void {
		for (let i = 0; i < MAX_SPARKS; i++) {
			const idx = i * SPARK_STRIDE;
			const ttl = this.data[idx + 4];
			if (ttl <= 0) continue;
			const nextTtl = Math.max(0, ttl - dt);
			const vx = this.data[idx + 2];
			const vy = this.data[idx + 3];
			this.data[idx] += vx * dt;
			this.data[idx + 1] += vy * dt;
			this.data[idx + 2] = vx * Math.max(0, 1 - dt * 6);
			this.data[idx + 3] = vy * Math.max(0, 1 - dt * 6);
			this.data[idx + 4] = nextTtl;
			if (nextTtl > 0) {
				drawFn(
					this.data[idx],
					this.data[idx + 1],
					vx,
					vy,
					Math.min(1, nextTtl / 0.36),
					this.data[idx + 5]
				);
			}
		}
	}
}
