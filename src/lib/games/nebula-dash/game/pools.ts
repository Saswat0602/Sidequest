import type {
	AfterimageSlot,
	ArcSlot,
	BeamSlot,
	BulletSlot,
	EnemySlot,
	FloatingTextSlot,
	ParticleSlot,
	PickupSlot,
	ShockwaveSlot,
	TurretState
} from '#lib/games/nebula-dash/game/types.js';

export const PLAYER_BULLET_CAP = 260;
export const ENEMY_BULLET_CAP = 360;
export const ENEMY_CAP = 48;
export const PICKUP_CAP = 128;
export const PARTICLE_CAP = 360;
export const SHOCKWAVE_CAP = 36;
export const BEAM_CAP = 8;
export const ARC_CAP = 24;
export const AFTERIMAGE_CAP = 24;
export const FLOATING_TEXT_CAP = 48;

function createBulletSlot(): BulletSlot {
	return {
		active: false,
		x: 0,
		y: 0,
		prevX: 0,
		prevY: 0,
		vx: 0,
		vy: 0,
		damage: 10,
		radius: 4,
		color: '#68c3c9',
		pierce: 0,
		homing: false,
		cryo: 0,
		life: 0,
		isMine: false,
		grazed: false,
		spriteKey: undefined,
		specialTag: 'none',
		lastHitA: -1,
		lastHitB: -1,
		lastHitC: -1,
		lastHitD: -1
	};
}

function createTurretState(id: 0 | 1): TurretState {
	return {
		id,
		ox: id === 0 ? -78 : 78,
		oy: -4,
		hp: 0,
		maxHp: 0,
		radius: 22,
		fireTimer: 1.4,
		flashTimer: 0
	};
}

function createEnemySlot(): EnemySlot {
	return {
		active: false,
		uid: 0,
		kind: 'scout',
		bossId: null,
		sprite: 'enemy_scout',
		name: '',
		x: 0,
		y: 0,
		prevX: 0,
		prevY: 0,
		vx: 0,
		vy: 0,
		targetY: 160,
		size: 46,
		drawW: 46,
		drawH: 46,
		radius: 18,
		hp: 1,
		maxHp: 1,
		speed: 120,
		score: 100,
		scrap: 5,
		color: '#7caae0',
		fireTimer: 1,
		fireRate: 1.8,
		beamCooldown: 4.5,
		patternIndex: 0,
		phaseNum: 1,
		maxPhases: 1,
		phase: 0,
		prevAngle: 0,
		angle: 0,
		flashTimer: 0,
		chillTimer: 0,
		chillFactor: 0,
		stunTimer: 0,
		telegraphTimer: 0,
		aimAngle: Math.PI * 0.5,
		isElite: false,
		isBoss: false,
		pendingKill: false,
		turretCount: 0,
		turret0: createTurretState(0),
		turret1: createTurretState(1)
	};
}

function createPickupSlot(): PickupSlot {
	return {
		active: false,
		x: 0,
		y: 0,
		prevX: 0,
		prevY: 0,
		vx: 0,
		vy: 0,
		value: 0,
		kind: 'scrap',
		powerupId: 'overdrive',
		life: 0
	};
}

function createParticleSlot(): ParticleSlot {
	return {
		active: false,
		x: 0,
		y: 0,
		prevX: 0,
		prevY: 0,
		vx: 0,
		vy: 0,
		size: 2,
		color: '#f4f4f1',
		life: 0,
		maxLife: 0.4,
		dragRate: 4
	};
}

function createShockwaveSlot(): ShockwaveSlot {
	return {
		active: false,
		x: 0,
		y: 0,
		radius: 8,
		prevRadius: 8,
		maxRadius: 96,
		color: '#68c3c9',
		life: 0,
		maxLife: 0.3,
		lineWidth: 3.5
	};
}

function createBeamSlot(): BeamSlot {
	return {
		active: false,
		ox: 0,
		oy: 0,
		angle: Math.PI * 0.5,
		prevAngle: Math.PI * 0.5,
		sweepSpeed: 0,
		telegraph: 0,
		activeRemaining: 0,
		width: 22,
		color: '#c48cb8'
	};
}

function createArcSlot(): ArcSlot {
	return { active: false, x1: 0, y1: 0, x2: 0, y2: 0, life: 0, maxLife: 0.14 };
}

function createAfterimageSlot(): AfterimageSlot {
	return { active: false, x: 0, y: 0, sprite: 'player_valkyrie', alpha: 0, tilt: 0 };
}

function createFloatingTextSlot(): FloatingTextSlot {
	return {
		active: false,
		x: 0,
		y: 0,
		prevY: 0,
		vy: -44,
		text: '',
		color: '#f4f4f1',
		life: 0,
		maxLife: 0.85,
		scale: 1
	};
}

function fillPool<T>(cap: number, factory: () => T): T[] {
	const arr: T[] = [];
	for (let i = 0; i < cap; i += 1) arr.push(factory());
	return arr;
}

export class NebulaPools {
	readonly playerBullets: BulletSlot[] = fillPool(PLAYER_BULLET_CAP, createBulletSlot);
	readonly enemyBullets: BulletSlot[] = fillPool(ENEMY_BULLET_CAP, createBulletSlot);
	readonly enemies: EnemySlot[] = fillPool(ENEMY_CAP, createEnemySlot);
	readonly pickups: PickupSlot[] = fillPool(PICKUP_CAP, createPickupSlot);
	readonly particles: ParticleSlot[] = fillPool(PARTICLE_CAP, createParticleSlot);
	readonly shockwaves: ShockwaveSlot[] = fillPool(SHOCKWAVE_CAP, createShockwaveSlot);
	readonly beams: BeamSlot[] = fillPool(BEAM_CAP, createBeamSlot);
	readonly arcs: ArcSlot[] = fillPool(ARC_CAP, createArcSlot);
	readonly afterimages: AfterimageSlot[] = fillPool(AFTERIMAGE_CAP, createAfterimageSlot);
	readonly floatingTexts: FloatingTextSlot[] = fillPool(FLOATING_TEXT_CAP, createFloatingTextSlot);
	private readonly cursorValues = new Int32Array(10);

	private cursorIndex(pool: unknown): number {
		if (pool === this.playerBullets) return 0;
		if (pool === this.enemyBullets) return 1;
		if (pool === this.enemies) return 2;
		if (pool === this.pickups) return 3;
		if (pool === this.particles) return 4;
		if (pool === this.shockwaves) return 5;
		if (pool === this.beams) return 6;
		if (pool === this.arcs) return 7;
		if (pool === this.afterimages) return 8;
		if (pool === this.floatingTexts) return 9;
		return -1;
	}

	acquire<T extends { active: boolean }>(pool: T[]): T | null {
		const len = pool.length;
		if (len === 0) return null;
		const cIdx = this.cursorIndex(pool);
		const start = cIdx >= 0 ? this.cursorValues[cIdx] % len : 0;
		for (let offset = 0; offset < len; offset += 1) {
			const idx = (start + offset) % len;
			const slot = pool[idx];
			if (!slot.active) {
				slot.active = true;
				if (cIdx >= 0) this.cursorValues[cIdx] = (idx + 1) % len;
				return slot;
			}
		}
		return null;
	}

	clearPool<T extends { active: boolean }>(pool: T[]): void {
		for (let i = 0; i < pool.length; i += 1) pool[i].active = false;
		const cIdx = this.cursorIndex(pool);
		if (cIdx >= 0) this.cursorValues[cIdx] = 0;
	}

	clearAll(): void {
		this.clearPool(this.playerBullets);
		this.clearPool(this.enemyBullets);
		this.clearPool(this.enemies);
		this.clearPool(this.pickups);
		this.clearPool(this.particles);
		this.clearPool(this.shockwaves);
		this.clearPool(this.beams);
		this.clearPool(this.arcs);
		this.clearPool(this.afterimages);
		this.clearPool(this.floatingTexts);
	}

	countActive<T extends { active: boolean }>(pool: T[]): number {
		let count = 0;
		for (let i = 0; i < pool.length; i += 1) {
			if (pool[i].active) count += 1;
		}
		return count;
	}

	countActiveEnemies(): number {
		let count = 0;
		for (let i = 0; i < this.enemies.length; i += 1) {
			const e = this.enemies[i];
			if (e.active && !e.pendingKill) count += 1;
		}
		return count;
	}
}

export function bulletAlreadyHit(b: BulletSlot, uid: number): boolean {
	return b.lastHitA === uid || b.lastHitB === uid || b.lastHitC === uid || b.lastHitD === uid;
}

export function markBulletHit(b: BulletSlot, uid: number): void {
	if (b.lastHitA === -1) b.lastHitA = uid;
	else if (b.lastHitB === -1) b.lastHitB = uid;
	else if (b.lastHitC === -1) b.lastHitC = uid;
	else b.lastHitD = uid;
}
