import { Container, Particle, ParticleContainer, Sprite } from 'pixi.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { createMulberry32 } from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor, type NebulaPalette } from '#lib/games/nebula-dash/renderer/palette.js';
import type { NebulaTextureBank } from '#lib/games/nebula-dash/renderer/sprites.js';

interface StarData {
	readonly particle: Particle;
	nx: number;
	ny: number;
	speed: number;
	size: number;
	baseAlpha: number;
	colorIdx: number;
}

interface PropData {
	readonly sprite: Sprite;
	nx: number;
	ny: number;
	speed: number;
	size: number;
	rot: number;
	rotSpeed: number;
}

const STAR_COUNT = 110;
const PROP_COUNT = 14;
const SPEED_LINE_COUNT = 12;
const PARALLAX_BASE_SPEED = 0.24;

export class NebulaBackdrop {
	readonly layer = new Container();
	private readonly washLeft: Sprite;
	private readonly washRight: Sprite;
	private readonly riftA: Sprite;
	private readonly riftB: Sprite;
	private readonly planet: Sprite;
	private readonly station: Sprite;
	private readonly warpGate: Sprite;
	private readonly singularityOuter: Sprite;
	private readonly singularityInner: Sprite;
	private readonly starContainer: ParticleContainer;
	private readonly stars: StarData[] = [];
	private readonly props: PropData[] = [];
	private readonly speedLines: PropData[] = [];
	private readonly propLayer = new Container();
	private readonly speedLineLayer = new Container();
	private readonly bank: NebulaTextureBank;
	private readonly rng = createMulberry32(0x9e3779b9);

	constructor(bank: NebulaTextureBank, palette: NebulaPalette) {
		this.bank = bank;
		this.washLeft = new Sprite(bank.nebulaWash);
		this.washRight = new Sprite(bank.nebulaWash);
		this.washLeft.anchor.set(0.5);
		this.washRight.anchor.set(0.5);
		this.washLeft.tint = palette.nebulaInner;
		this.washRight.tint = palette.nebulaChrono;

		this.riftA = new Sprite(bank.sprites.env_nebula_rift);
		this.riftB = new Sprite(bank.sprites.env_nebula_rift);
		this.riftA.anchor.set(0.5);
		this.riftB.anchor.set(0.5);
		this.riftA.alpha = 0.24;
		this.riftB.alpha = 0.18;

		this.planet = new Sprite(bank.sprites.env_planet_ringed);
		this.planet.anchor.set(0.5);
		this.planet.alpha = 0.36;

		this.station = new Sprite(bank.sprites.env_orbital_station);
		this.station.anchor.set(0.5);
		this.station.alpha = 0.28;

		this.warpGate = new Sprite(bank.sprites.env_warp_gate);
		this.warpGate.anchor.set(0.5);
		this.warpGate.visible = false;

		this.singularityOuter = new Sprite(bank.sprites.vfx_emp_ring);
		this.singularityInner = new Sprite(bank.sprites.vfx_emp_ring);
		this.singularityOuter.anchor.set(0.5);
		this.singularityInner.anchor.set(0.5);
		this.singularityOuter.visible = false;
		this.singularityInner.visible = false;

		this.starContainer = new ParticleContainer({
			dynamicProperties: {
				position: true,
				scale: true,
				color: true,
				rotation: false,
				uvs: false
			}
		});

		this.layer.addChild(
			this.washLeft,
			this.washRight,
			this.riftA,
			this.riftB,
			this.planet,
			this.station,
			this.singularityOuter,
			this.singularityInner,
			this.starContainer,
			this.propLayer,
			this.speedLineLayer,
			this.warpGate
		);

		const dotTex = bank.sparkDot;
		const baseScaleDiv = Math.max(1, dotTex.width);
		for (let i = 0; i < STAR_COUNT; i += 1) {
			const tier = i % 3;
			const colorIdx = i % palette.starColors.length;
			const size = tier === 0 ? 1.8 : tier === 1 ? 2.6 : 3.6;
			const baseAlpha = tier === 0 ? 0.24 : tier === 1 ? 0.42 : 0.66;
			// Strict 3-layer parallax ratios: 0.2x distant, 0.5x mid dust, 1.2x foreground stars
			const speed = PARALLAX_BASE_SPEED * (tier === 0 ? 0.2 : tier === 1 ? 0.5 : 1.2);
			const particle = new Particle({
				texture: dotTex,
				anchorX: 0.5,
				anchorY: 0.5,
				scaleX: size / baseScaleDiv,
				scaleY: size / baseScaleDiv,
				tint: palette.starColors[colorIdx],
				alpha: baseAlpha
			});
			this.starContainer.addParticle(particle);
			this.stars.push({
				particle,
				nx: this.rng(),
				ny: this.rng(),
				speed,
				size,
				baseAlpha,
				colorIdx
			});
		}

		for (let i = 0; i < PROP_COUNT; i += 1) {
			const sprite = new Sprite(bank.sprites.haz_asteroid);
			sprite.anchor.set(0.5);
			sprite.visible = false;
			this.propLayer.addChild(sprite);
			this.props.push({
				sprite,
				nx: this.rng(),
				ny: this.rng(),
				speed: 0.045 + this.rng() * 0.065,
				size: 16 + this.rng() * 24,
				rot: this.rng() * Math.PI * 2,
				rotSpeed: (this.rng() - 0.5) * 0.65
			});
		}

		for (let i = 0; i < SPEED_LINE_COUNT; i += 1) {
			const sprite = new Sprite(bank.whitePixel);
			sprite.anchor.set(0.5);
			sprite.width = 1.4;
			sprite.height = 38 + this.rng() * 34;
			sprite.tint = palette.starColors[1];
			sprite.alpha = 0.09;
			this.speedLineLayer.addChild(sprite);
			this.speedLines.push({
				sprite,
				nx: this.rng(),
				ny: this.rng(),
				speed: PARALLAX_BASE_SPEED * 1.2 * (0.9 + this.rng() * 0.35),
				size: 38 + this.rng() * 34,
				rot: 0,
				rotSpeed: 0
			});
		}
	}

	applyPalette(palette: NebulaPalette): void {
		for (let i = 0; i < this.stars.length; i += 1) {
			this.stars[i].particle.tint = palette.starColors[this.stars[i].colorIdx];
		}
		this.washLeft.tint = palette.nebulaInner;
		this.washRight.tint = palette.nebulaChrono;
	}

	update(
		viewW: number,
		viewH: number,
		dt: number,
		sim: NebulaSimulation,
		palette: NebulaPalette
	): void {
		const isWarping = sim.phase === 'warping';
		const isDashing = sim.player.dashActiveTimer > 0;
		const waveTransitionBoost = sim.waveClearDelay > 0.25 ? 1.45 : 1.0;
		const warpBoost = isWarping ? 6.5 : isDashing ? 2.8 : sim.bossSlot ? 1.55 : waveTransitionBoost;
		const chrono = sim.player.powerups.chrono > 0 ? 0.4 : 1.0;
		const sectorTint = hexToPixiColor(sim.currentSector.accent);
		const minDim = Math.min(viewW, viewH);

		// Moderate pre-baked nebula washes (normal blend, zero triple full-viewport additive overdraw)
		this.washLeft.position.set(viewW * 0.14, viewH * 0.34);
		this.washLeft.width = minDim * 0.78;
		this.washLeft.height = minDim * 0.78;
		this.washLeft.alpha = 0.2;
		this.washLeft.tint = sectorTint;

		this.washRight.position.set(viewW * 0.86, viewH * 0.66);
		this.washRight.width = minDim * 0.74;
		this.washRight.height = minDim * 0.74;
		this.washRight.alpha = sim.player.powerups.chrono > 0 ? 0.28 : 0.14;
		this.washRight.tint = sim.player.powerups.chrono > 0 ? palette.nebulaChrono : sectorTint;

		this.riftA.position.set(viewW * 0.12, ((sim.simTime * 10) % (viewH + 220)) - 110);
		this.riftA.scale.set(Math.max(0.7, viewW / 1280));
		this.riftB.position.set(viewW * 0.88, ((sim.simTime * 7 + viewH * 0.5) % (viewH + 220)) - 110);
		this.riftB.scale.set(Math.max(0.65, viewW / 1380));

		const sNum = sim.currentSector.backdropTier ?? sim.currentSector.num;
		this.planet.visible = sNum === 1 || sNum === 2 || sNum === 4;
		if (this.planet.visible) {
			this.planet.position.set(viewW * 0.11, viewH * 0.28);
			this.planet.scale.set(Math.max(0.55, Math.min(1.15, viewW / 1280)));
		}
		this.station.visible = sNum === 2 || sNum === 5;
		if (this.station.visible) {
			this.station.position.set(viewW * 0.89, viewH * 0.34);
			this.station.scale.set(Math.max(0.5, Math.min(0.95, viewW / 1280)));
			this.station.rotation = sim.simTime * 0.08;
		}
		this.warpGate.visible = isWarping;
		if (isWarping) {
			this.warpGate.position.set(viewW * 0.5, viewH * 0.45);
			const grow = 1.4 + (1 - Math.max(0, sim.warpTimer / 0.85)) * 2.2;
			this.warpGate.scale.set(grow);
			this.warpGate.rotation = sim.simTime * 2.4;
			this.warpGate.alpha = 0.65;
		}

		const dotDiv = Math.max(1, this.bank.sparkDot.width);
		const stretch = isWarping ? 4.2 : isDashing ? 2.1 : 1.0;
		const warpAlpha = isWarping ? 1.2 : 1.0;
		for (let i = 0; i < this.stars.length; i += 1) {
			const s = this.stars[i];
			s.ny += s.speed * warpBoost * chrono * dt;
			if (s.ny > 1.02) {
				s.ny -= 1.04;
				s.nx = this.rng();
			}
			const pt = s.particle;
			pt.x = s.nx * viewW;
			pt.y = s.ny * viewH;
			pt.scaleX = s.size / dotDiv;
			pt.scaleY = (s.size * stretch) / dotDiv;
			pt.alpha = Math.min(1, s.baseAlpha * warpAlpha);
		}

		const lineAlpha = isWarping ? 0.24 : isDashing ? 0.2 : 0.085;
		const lineStretch = isWarping ? 2.4 : isDashing ? 1.75 : 1.0;
		for (let i = 0; i < this.speedLines.length; i += 1) {
			const sl = this.speedLines[i];
			sl.ny += sl.speed * warpBoost * chrono * dt;
			if (sl.ny > 1.15) {
				sl.ny -= 1.3;
				sl.nx = this.rng();
			}
			sl.sprite.position.set(sl.nx * viewW, sl.ny * viewH);
			sl.sprite.height = sl.size * lineStretch;
			sl.sprite.alpha = lineAlpha;
			sl.sprite.tint = isWarping || isDashing ? sectorTint : palette.starColors[1];
		}

		this.syncSectorProps(viewW, viewH, dt * chrono * warpBoost, sim, sNum, sectorTint);
	}

	private syncSectorProps(
		viewW: number,
		viewH: number,
		effDt: number,
		sim: NebulaSimulation,
		sNum: number,
		sectorTint: number
	): void {
		const showAsteroids = sNum === 3;
		const showStorm = sNum === 5;
		const showSingularity = sNum >= 6 || sim.endlessMode;

		this.singularityOuter.visible = showSingularity;
		this.singularityInner.visible = showSingularity;
		if (showSingularity) {
			const cx = viewW * 0.5;
			const cy = viewH * 0.38;
			const pulse = 1 + Math.sin(sim.simTime * 1.4) * 0.04;
			const baseD = Math.min(viewW, viewH) * 0.64 * pulse;
			this.singularityOuter.position.set(cx, cy);
			this.singularityOuter.width = baseD;
			this.singularityOuter.height = baseD;
			this.singularityOuter.rotation = sim.simTime * 0.14;
			this.singularityOuter.tint = sectorTint;
			this.singularityOuter.alpha = 0.14;

			this.singularityInner.position.set(cx, cy);
			this.singularityInner.width = baseD * 0.68;
			this.singularityInner.height = baseD * 0.68;
			this.singularityInner.rotation = -sim.simTime * 0.22;
			this.singularityInner.tint = sectorTint;
			this.singularityInner.alpha = 0.11;
		}

		if (!showAsteroids && !showStorm) {
			for (let i = 0; i < this.props.length; i += 1) this.props[i].sprite.visible = false;
			return;
		}

		for (let i = 0; i < this.props.length; i += 1) {
			const p = this.props[i];
			const sp = p.sprite;
			sp.visible = true;
			if (showAsteroids) {
				p.ny += p.speed * effDt;
				p.rot += p.rotSpeed * effDt;
				if (p.ny > 1.1) {
					p.ny = -0.1;
					p.nx = this.rng();
				}
				sp.texture = this.bank.sprites.haz_asteroid;
				sp.position.set(p.nx * viewW, p.ny * viewH);
				sp.width = p.size * 2;
				sp.height = p.size * 2;
				sp.rotation = p.rot;
				sp.tint = 0xdad8d0;
				sp.alpha = 0.42;
			} else {
				p.ny += p.speed * 2.4 * effDt;
				if (p.ny > 1.15) {
					p.ny = -0.15;
					p.nx = this.rng();
				}
				sp.texture = this.bank.whitePixel;
				sp.position.set(p.nx * viewW, p.ny * viewH);
				sp.width = 1.6;
				sp.height = p.size * 2.4;
				sp.rotation = 0;
				sp.tint = sectorTint;
				sp.alpha = 0.24;
			}
		}
	}
}
