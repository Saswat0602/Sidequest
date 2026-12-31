import {
	TORQUE_PARTICLE_POOL_CAP,
	TORQUE_POPUP_POOL_CAP
} from '#lib/games/torque-trials/game/constants.js';
import type {
	SurfaceType,
	TorqueBiomeId,
	TorqueFrameEvents,
	TorqueParticleSlot,
	TorquePopupSlot,
	WheelRuntime
} from '#lib/games/torque-trials/game/types.js';

export function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

export function makeWheel(): WheelRuntime {
	return {
		compression: 0,
		worldX: 0,
		worldY: 0,
		prevWorldX: 0,
		prevWorldY: 0,
		rot: 0,
		prevRot: 0,
		grounded: false,
		surface: 'road',
		slipping: false
	};
}

export function createEvents(): TorqueFrameEvents {
	return {
		bottomOut: false,
		compress: false,
		scrape: false,
		bridgeCreak: false,
		bridgeSnap: false,
		seesawClank: false,
		crateSmash: false,
		barrelExplode: false,
		boostPad: false,
		checkpoint: false,
		flipComplete: false,
		airtimeWhoosh: false,
		coinCollected: false,
		coinValue: 0,
		fuelRefilled: false,
		lowFuel: false,
		powerupCollected: null,
		shieldSaved: false,
		milestone: false,
		bestDistanceCrossed: false,
		outOfFuel: false,
		crashed: false,
		finished: false,
		shakeMag: 0,
		shakeDuration: 0
	};
}

export function resetEvents(ev: TorqueFrameEvents): void {
	ev.bottomOut = false;
	ev.compress = false;
	ev.scrape = false;
	ev.bridgeCreak = false;
	ev.bridgeSnap = false;
	ev.seesawClank = false;
	ev.crateSmash = false;
	ev.barrelExplode = false;
	ev.boostPad = false;
	ev.checkpoint = false;
	ev.flipComplete = false;
	ev.airtimeWhoosh = false;
	ev.coinCollected = false;
	ev.coinValue = 0;
	ev.fuelRefilled = false;
	ev.lowFuel = false;
	ev.powerupCollected = null;
	ev.shieldSaved = false;
	ev.milestone = false;
	ev.bestDistanceCrossed = false;
	ev.outOfFuel = false;
	ev.crashed = false;
	ev.finished = false;
	ev.shakeMag = 0;
	ev.shakeDuration = 0;
}

export function surfaceParticleKind(
	surface: SurfaceType,
	biome: TorqueBiomeId
): TorqueParticleSlot['kind'] {
	if (surface === 'mud') return 'mud';
	if (surface === 'ice' || biome === 'arctic_ice') return 'snow';
	return 'dust';
}

export class TorqueFxPools {
	public readonly particles: TorqueParticleSlot[] = [];
	public readonly popups: TorquePopupSlot[] = [];
	private particleCursor = 0;
	private popupCursor = 0;

	constructor() {
		for (let i = 0; i < TORQUE_PARTICLE_POOL_CAP; i += 1) {
			this.particles.push({
				active: false,
				x: 0,
				y: 0,
				vx: 0,
				vy: 0,
				size: 4,
				life: 0,
				maxLife: 0.3,
				kind: 'dust'
			});
		}
		for (let i = 0; i < TORQUE_POPUP_POOL_CAP; i += 1) {
			this.popups.push({
				active: false,
				x: 0,
				y: 0,
				vy: -55,
				text: '',
				color: '#f4f4f1',
				life: 0,
				maxLife: 0.85
			});
		}
	}

	public clear(): void {
		for (let i = 0; i < this.particles.length; i += 1) this.particles[i].active = false;
		for (let i = 0; i < this.popups.length; i += 1) this.popups[i].active = false;
	}

	public spawnParticle(
		x: number,
		y: number,
		vx: number,
		vy: number,
		size: number,
		kind: TorqueParticleSlot['kind']
	): void {
		const p = this.particles[this.particleCursor];
		this.particleCursor = (this.particleCursor + 1) % this.particles.length;
		p.active = true;
		p.x = x;
		p.y = y;
		p.vx = vx;
		p.vy = vy;
		p.size = size;
		p.kind = kind;
		p.life = kind === 'ring' ? 0.42 : kind === 'mud' || kind === 'snow' ? 0.45 : 0.34;
		p.maxLife = p.life;
	}

	public spawnPopup(x: number, y: number, text: string, color: string): void {
		const pop = this.popups[this.popupCursor];
		this.popupCursor = (this.popupCursor + 1) % this.popups.length;
		pop.active = true;
		pop.x = x;
		pop.y = y;
		pop.vy = -64;
		pop.text = text;
		pop.color = color;
		pop.life = 0.9;
		pop.maxLife = 0.9;
	}

	public step(dt: number): void {
		for (let i = 0; i < this.particles.length; i += 1) {
			const p = this.particles[i];
			if (!p.active) continue;
			p.life -= dt;
			if (p.life <= 0) {
				p.active = false;
				continue;
			}
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			if (p.kind === 'spark' || p.kind === 'mud') p.vy += 420 * dt;
			else if (p.kind === 'snow') p.vy += 120 * dt;
		}
		for (let i = 0; i < this.popups.length; i += 1) {
			const pop = this.popups[i];
			if (!pop.active) continue;
			pop.life -= dt;
			if (pop.life <= 0) {
				pop.active = false;
				continue;
			}
			pop.y += pop.vy * dt;
		}
	}
}
