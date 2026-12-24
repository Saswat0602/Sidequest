import { Container, Graphics, Sprite } from 'pixi.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { createMulberry32 } from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor, type NebulaPalette } from '#lib/games/nebula-dash/renderer/palette.js';
import type { NebulaTextureBank } from '#lib/games/nebula-dash/renderer/sprites.js';

interface StarData {
	readonly sprite: Sprite;
	nx: number;
	ny: number;
	speed: number;
	size: number;
	baseAlpha: number;
	colorIdx: number;
}

interface PropData {
	nx: number;
	ny: number;
	speed: number;
	size: number;
	rot: number;
	rotSpeed: number;
}

const STAR_COUNT = 110;
const PROP_COUNT = 14;

export class NebulaBackdrop {
	readonly layer = new Container();
	private readonly nebulaLeft: Sprite;
	private readonly nebulaRight: Sprite;
	private readonly nebulaCenter: Sprite;
	private readonly stars: StarData[] = [];
	private readonly props: PropData[] = [];
	private readonly sectorOverlay = new Graphics();
	private readonly rng = createMulberry32(0x9e3779b9);

	constructor(bank: NebulaTextureBank, palette: NebulaPalette) {
		this.nebulaLeft = new Sprite(bank.glowHalo);
		this.nebulaRight = new Sprite(bank.glowHalo);
		this.nebulaCenter = new Sprite(bank.glowHalo);
		for (const n of [this.nebulaLeft, this.nebulaRight, this.nebulaCenter]) {
			n.anchor.set(0.5);
			n.blendMode = 'add';
			this.layer.addChild(n);
		}
		this.nebulaLeft.tint = palette.nebulaInner;
		this.nebulaRight.tint = palette.nebulaChrono;
		this.nebulaCenter.tint = palette.nebulaInner;

		for (let i = 0; i < STAR_COUNT; i += 1) {
			const sp = new Sprite(bank.sparkDot);
			sp.anchor.set(0.5);
			const tier = i % 3;
			const colorIdx = i % palette.starColors.length;
			const size = tier === 0 ? 1.8 : tier === 1 ? 2.6 : 3.6;
			const baseAlpha = tier === 0 ? 0.25 : tier === 1 ? 0.45 : 0.7;
			const speed = tier === 0 ? 0.03 : tier === 1 ? 0.065 : 0.13;
			sp.tint = palette.starColors[colorIdx];
			sp.alpha = baseAlpha;
			this.layer.addChild(sp);
			this.stars.push({
				sprite: sp,
				nx: this.rng(),
				ny: this.rng(),
				speed,
				size,
				baseAlpha,
				colorIdx
			});
		}

		for (let i = 0; i < PROP_COUNT; i += 1) {
			this.props.push({
				nx: this.rng(),
				ny: this.rng(),
				speed: 0.045 + this.rng() * 0.065,
				size: 16 + this.rng() * 24,
				rot: this.rng() * Math.PI * 2,
				rotSpeed: (this.rng() - 0.5) * 0.65
			});
		}
		this.layer.addChild(this.sectorOverlay);
	}

	applyPalette(palette: NebulaPalette): void {
		for (let i = 0; i < this.stars.length; i += 1) {
			this.stars[i].sprite.tint = palette.starColors[this.stars[i].colorIdx];
		}
		this.nebulaLeft.tint = palette.nebulaInner;
		this.nebulaRight.tint = palette.nebulaChrono;
		this.nebulaCenter.tint = palette.nebulaInner;
	}

	update(
		viewW: number,
		viewH: number,
		dt: number,
		sim: NebulaSimulation,
		palette: NebulaPalette
	): void {
		const warpBoost = sim.phase === 'warping' ? 6.5 : sim.bossSlot ? 1.55 : 1.0;
		const chrono = sim.player.powerups.chrono > 0 ? 0.4 : 1.0;
		const sectorTint = hexToPixiColor(sim.currentSector.accent);

		this.nebulaLeft.position.set(viewW * 0.16, viewH * 0.36);
		this.nebulaLeft.scale.set(Math.max(viewW, viewH) / 72);
		this.nebulaLeft.alpha = 0.22;
		this.nebulaLeft.tint = sectorTint;

		this.nebulaRight.position.set(viewW * 0.84, viewH * 0.64);
		this.nebulaRight.scale.set(Math.max(viewW, viewH) / 76);
		this.nebulaRight.alpha = sim.player.powerups.chrono > 0 ? 0.34 : 0.18;
		this.nebulaRight.tint = sim.player.powerups.chrono > 0 ? palette.nebulaChrono : sectorTint;

		this.nebulaCenter.position.set(viewW * 0.5, viewH * 0.5);
		this.nebulaCenter.scale.set(Math.max(viewW, viewH) / 96);
		this.nebulaCenter.alpha = sim.phase === 'warping' ? 0.28 : 0.08;

		for (let i = 0; i < this.stars.length; i += 1) {
			const s = this.stars[i];
			s.ny += s.speed * warpBoost * chrono * dt;
			if (s.ny > 1.02) {
				s.ny -= 1.04;
				s.nx = this.rng();
			}
			s.sprite.position.set(s.nx * viewW, s.ny * viewH);
			s.sprite.width = s.size;
			s.sprite.height = s.size * (sim.phase === 'warping' ? 4.2 : 1.0);
			s.sprite.alpha = s.baseAlpha * (sim.phase === 'warping' ? 1.2 : 1.0);
		}

		this.drawSectorProps(viewW, viewH, dt * chrono * warpBoost, sim, sectorTint);
	}

	private drawSectorProps(
		viewW: number,
		viewH: number,
		effDt: number,
		sim: NebulaSimulation,
		sectorTint: number
	): void {
		const g = this.sectorOverlay;
		g.clear();
		const sNum = sim.currentSector.backdropTier ?? sim.currentSector.num;
		if (sNum <= 2 && !sim.endlessMode) return;

		if (sNum === 3) {
			// Drifting silhouette asteroid polygons in Asteroid Killzone
			for (let i = 0; i < this.props.length; i += 1) {
				const p = this.props[i];
				p.ny += p.speed * effDt;
				p.rot += p.rotSpeed * effDt;
				if (p.ny > 1.1) {
					p.ny = -0.1;
					p.nx = this.rng();
				}
				const cx = p.nx * viewW;
				const cy = p.ny * viewH;
				const r = p.size;
				g.moveTo(cx + Math.cos(p.rot) * r, cy + Math.sin(p.rot) * r);
				for (let k = 1; k < 6; k += 1) {
					const a = p.rot + (k / 6) * Math.PI * 2;
					const rad = r * (k % 2 === 0 ? 1 : 0.72);
					g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
				}
				g.closePath().fill({ color: 0x161412, alpha: 0.42 });
				g.stroke({ color: sectorTint, width: 1, alpha: 0.14 });
			}
			return;
		}

		if (sNum === 5) {
			// Vertical ion storm streaks in Ion Storm Gauntlet
			for (let i = 0; i < this.props.length; i += 1) {
				const p = this.props[i];
				p.ny += p.speed * 2.4 * effDt;
				if (p.ny > 1.15) {
					p.ny = -0.15;
					p.nx = this.rng();
				}
				const cx = p.nx * viewW;
				const cy = p.ny * viewH;
				g.moveTo(cx, cy)
					.lineTo(cx, cy + p.size * 2.4)
					.stroke({ color: sectorTint, width: 1.5, alpha: 0.22 });
			}
			return;
		}

		if (sNum >= 6) {
			// Subtle orbital singularity rings in Sector 6 / Endless Void
			const cx = viewW * 0.5;
			const cy = viewH * 0.38;
			const pulse = 1 + Math.sin(sim.simTime * 1.4) * 0.04;
			const baseR = Math.min(viewW, viewH) * 0.32 * pulse;
			g.circle(cx, cy, baseR).stroke({ color: sectorTint, width: 1.2, alpha: 0.12 });
			g.circle(cx, cy, baseR * 0.68).stroke({ color: sectorTint, width: 1, alpha: 0.09 });
		}
	}
}
