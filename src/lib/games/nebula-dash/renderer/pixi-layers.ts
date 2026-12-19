import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { SHIP_CLASSES } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import {
	AFTERIMAGE_CAP,
	ENEMY_BULLET_CAP,
	ENEMY_CAP,
	FLOATING_TEXT_CAP,
	PARTICLE_CAP,
	PICKUP_CAP,
	PLAYER_BULLET_CAP
} from '#lib/games/nebula-dash/game/pools.js';
import {
	createMulberry32,
	NEBULA_WORLD_H,
	NEBULA_WORLD_W
} from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor, type NebulaPalette } from '#lib/games/nebula-dash/renderer/palette.js';
import {
	drawVectorFx,
	lerpAngle,
	lerpNum,
	POWERUP_SPRITE_KEYS
} from '#lib/games/nebula-dash/renderer/pixi-fx.js';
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

interface FloatingTextNode {
	readonly node: Text;
	lastText: string;
	lastColor: string;
}

const STAR_COUNT = 110;
const DRONE_SPRITE_CAP = 4;

function makeSpritePool(cap: number, bank: NebulaTextureBank, parent: Container): Sprite[] {
	const pool: Sprite[] = [];
	for (let i = 0; i < cap; i += 1) {
		const sp = new Sprite(bank.sparkDot);
		sp.anchor.set(0.5);
		sp.visible = false;
		parent.addChild(sp);
		pool.push(sp);
	}
	return pool;
}

export class NebulaLayerRig {
	readonly bgLayer = new Container();
	readonly worldLayer = new Container();
	readonly corridorBg = new Graphics();
	readonly afterimageLayer = new Container();
	readonly pickupLayer = new Container();
	readonly enemyLayer = new Container();
	readonly actorLayer = new Container();
	readonly bulletLayer = new Container();
	readonly particleLayer = new Container();
	readonly fxGraphics = new Graphics();
	readonly textLayer = new Container();
	readonly flashOverlay = new Graphics();

	private readonly nebulaLeft: Sprite;
	private readonly nebulaRight: Sprite;
	private readonly nebulaCenter: Sprite;
	private readonly stars: StarData[] = [];
	private readonly afterimages: Sprite[];
	private readonly pickups: Sprite[];
	private readonly enemies: Sprite[];
	private readonly playerBullets: Sprite[];
	private readonly enemyBullets: Sprite[];
	private readonly particles: Sprite[];
	private readonly playerSprite: Sprite;
	private readonly playerThruster: Sprite;
	private readonly wingmen: [Sprite, Sprite];
	private readonly drones: Sprite[] = [];
	private readonly floatingTexts: FloatingTextNode[] = [];
	private readonly bank: NebulaTextureBank;
	private readonly rng = createMulberry32(0x9e3779b9);

	constructor(bank: NebulaTextureBank, palette: NebulaPalette) {
		this.bank = bank;

		this.nebulaLeft = new Sprite(bank.glowHalo);
		this.nebulaRight = new Sprite(bank.glowHalo);
		this.nebulaCenter = new Sprite(bank.glowHalo);
		for (const n of [this.nebulaLeft, this.nebulaRight, this.nebulaCenter]) {
			n.anchor.set(0.5);
			n.blendMode = 'add';
			this.bgLayer.addChild(n);
		}
		this.nebulaLeft.tint = palette.nebulaInner;
		this.nebulaRight.tint = palette.nebulaChrono;
		this.nebulaCenter.tint = palette.nebulaInner;

		for (let i = 0; i < STAR_COUNT; i += 1) {
			const sp = new Sprite(bank.sparkDot);
			sp.anchor.set(0.5);
			const layer = i % 3;
			const colorIdx = i % palette.starColors.length;
			const size = layer === 0 ? 1.8 : layer === 1 ? 2.6 : 3.6;
			const baseAlpha = layer === 0 ? 0.25 : layer === 1 ? 0.45 : 0.7;
			const speed = layer === 0 ? 0.03 : layer === 1 ? 0.065 : 0.13;
			sp.tint = palette.starColors[colorIdx];
			sp.alpha = baseAlpha;
			this.bgLayer.addChild(sp);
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

		this.worldLayer.addChild(
			this.corridorBg,
			this.afterimageLayer,
			this.pickupLayer,
			this.enemyLayer,
			this.actorLayer,
			this.bulletLayer,
			this.particleLayer,
			this.fxGraphics,
			this.textLayer
		);

		this.afterimages = makeSpritePool(AFTERIMAGE_CAP, bank, this.afterimageLayer);
		this.pickups = makeSpritePool(PICKUP_CAP, bank, this.pickupLayer);
		this.enemies = makeSpritePool(ENEMY_CAP, bank, this.enemyLayer);
		this.playerBullets = makeSpritePool(PLAYER_BULLET_CAP, bank, this.bulletLayer);
		this.enemyBullets = makeSpritePool(ENEMY_BULLET_CAP, bank, this.bulletLayer);
		this.particles = makeSpritePool(PARTICLE_CAP, bank, this.particleLayer);

		for (let i = 0; i < this.playerBullets.length; i += 1) {
			this.playerBullets[i].texture = bank.bulletBolt;
			this.playerBullets[i].blendMode = 'add';
		}
		for (let i = 0; i < this.enemyBullets.length; i += 1) {
			this.enemyBullets[i].texture = bank.bulletOrb;
		}
		for (let i = 0; i < this.particles.length; i += 1) {
			this.particles[i].blendMode = 'add';
		}

		this.playerThruster = new Sprite(bank.glowHalo);
		this.playerThruster.anchor.set(0.5);
		this.playerThruster.blendMode = 'add';
		this.playerSprite = new Sprite(bank.sprites.player_valkyrie);
		this.playerSprite.anchor.set(0.5);

		const w0 = new Sprite(bank.sprites.ally_wingman);
		const w1 = new Sprite(bank.sprites.ally_wingman);
		w0.anchor.set(0.5);
		w1.anchor.set(0.5);
		w0.visible = false;
		w1.visible = false;
		this.wingmen = [w0, w1];
		this.actorLayer.addChild(this.playerThruster, w0, w1, this.playerSprite);

		for (let i = 0; i < DRONE_SPRITE_CAP; i += 1) {
			const d = new Sprite(bank.bulletOrb);
			d.anchor.set(0.5);
			d.tint = palette.shieldRing;
			d.scale.set(0.45);
			d.visible = false;
			this.actorLayer.addChild(d);
			this.drones.push(d);
		}

		const style = new TextStyle({
			fontFamily: 'system-ui, -apple-system, sans-serif',
			fontSize: 15,
			fontWeight: '700',
			fill: 0xf4f4f1,
			stroke: { color: 0x0b0e11, width: 3 }
		});
		for (let i = 0; i < FLOATING_TEXT_CAP; i += 1) {
			const node = new Text({ text: '', style });
			node.anchor.set(0.5);
			node.visible = false;
			this.textLayer.addChild(node);
			this.floatingTexts.push({ node, lastText: '', lastColor: '' });
		}

		this.drawCorridor(palette);
	}

	applyPalette(palette: NebulaPalette): void {
		for (let i = 0; i < this.stars.length; i += 1) {
			this.stars[i].sprite.tint = palette.starColors[this.stars[i].colorIdx];
		}
		this.nebulaLeft.tint = palette.nebulaInner;
		this.nebulaRight.tint = palette.nebulaChrono;
		this.nebulaCenter.tint = palette.nebulaInner;
		this.drawCorridor(palette);
	}

	drawCorridor(palette: NebulaPalette): void {
		const g = this.corridorBg;
		g.clear();
		g.rect(0, 0, NEBULA_WORLD_W, NEBULA_WORLD_H).fill({ color: palette.corridorBg, alpha: 0.72 });
		for (let x = 76; x < NEBULA_WORLD_W; x += 76) {
			g.moveTo(x, 0)
				.lineTo(x, NEBULA_WORLD_H)
				.stroke({ color: palette.gridLine, width: 1, alpha: 0.36 });
		}
		for (let y = 92; y < NEBULA_WORLD_H; y += 92) {
			g.moveTo(0, y)
				.lineTo(NEBULA_WORLD_W, y)
				.stroke({ color: palette.gridLine, width: 1, alpha: 0.32 });
		}
		g.rect(0, 0, NEBULA_WORLD_W, NEBULA_WORLD_H).stroke({
			color: palette.corridorBorder,
			width: 2,
			alpha: 0.85
		});
	}

	updateBackdrop(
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
	}

	syncSimulation(sim: NebulaSimulation, alpha: number, palette: NebulaPalette): number {
		let drawCount = 0;
		const pools = sim.pools;
		const p = sim.player;
		const px = lerpNum(p.prevX, p.x, alpha);
		const py = lerpNum(p.prevY, p.y, alpha);
		const pTilt = lerpNum(p.prevTilt, p.tilt, alpha);

		// Afterimages
		for (let i = 0; i < pools.afterimages.length; i += 1) {
			const slot = pools.afterimages[i];
			const sp = this.afterimages[i];
			if (!slot.active) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			sp.texture = this.bank.sprites[slot.sprite];
			sp.position.set(slot.x, slot.y);
			sp.rotation = slot.tilt * 0.18;
			sp.scale.set(0.88);
			sp.alpha = slot.alpha * 0.55;
			sp.tint = palette.shieldRing;
			drawCount += 1;
		}

		// Pickups
		for (let i = 0; i < pools.pickups.length; i += 1) {
			const slot = pools.pickups[i];
			const sp = this.pickups[i];
			if (!slot.active) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			const x = lerpNum(slot.prevX, slot.x, alpha);
			const y = lerpNum(slot.prevY, slot.y, alpha);
			sp.position.set(x, y);
			if (slot.kind === 'scrap') {
				sp.texture = this.bank.scrapDiamond;
				sp.tint = palette.scrapColor;
				const sz = 10 + Math.min(8, slot.value * 0.35);
				sp.width = sz;
				sp.height = sz;
				sp.rotation = Math.sin(sim.simTime * 5 + i) * 0.4;
			} else {
				sp.texture = this.bank.sprites[POWERUP_SPRITE_KEYS[slot.powerupId]];
				sp.tint = 0xffffff;
				sp.width = 34;
				sp.height = 34;
				sp.rotation = Math.sin(sim.simTime * 4 + i) * 0.1;
			}
			drawCount += 1;
		}

		// Enemies
		for (let i = 0; i < pools.enemies.length; i += 1) {
			const e = pools.enemies[i];
			const sp = this.enemies[i];
			if (!e.active || e.pendingKill) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			sp.texture = this.bank.sprites[e.sprite];
			sp.position.set(lerpNum(e.prevX, e.x, alpha), lerpNum(e.prevY, e.y, alpha));
			sp.width = e.drawW;
			sp.height = e.drawH;
			sp.rotation = lerpAngle(e.prevAngle, e.angle, alpha);
			sp.tint = e.flashTimer > 0 ? 0xffffff : e.chillTimer > 0 ? 0x9cd8e8 : 0xffffff;
			sp.alpha = e.flashTimer > 0 ? 0.96 : 1;
			drawCount += 1;
		}

		// Player & allies
		const shipSpec = SHIP_CLASSES[p.shipId];
		this.playerSprite.texture = this.bank.sprites[shipSpec.sprite];
		this.playerSprite.position.set(px, py);
		this.playerSprite.width = 56;
		this.playerSprite.height = 56;
		this.playerSprite.rotation = pTilt * 0.24;
		this.playerSprite.alpha =
			p.invulnTimer > 0 && Math.floor(sim.simTime * 22) % 2 === 0 ? 0.52 : 1;
		this.playerThruster.position.set(px, py + 24);
		this.playerThruster.width = 34;
		this.playerThruster.height = 34 + Math.sin(sim.simTime * 40) * 6;
		this.playerThruster.tint = hexToPixiColor(shipSpec.accent);
		this.playerThruster.alpha = 0.72;
		drawCount += 2;

		const wingOn = p.powerups.wingmen > 0;
		for (let i = 0; i < 2; i += 1) {
			const w = this.wingmen[i];
			w.visible = wingOn;
			if (wingOn) {
				w.position.set(px + (i === 0 ? -52 : 52), py + 12 + Math.sin(sim.simTime * 5 + i) * 4);
				w.width = 30;
				w.height = 30;
				w.rotation = pTilt * 0.16;
				drawCount += 1;
			}
		}

		const droneCount = Math.min(DRONE_SPRITE_CAP, p.modules.drone);
		const dAngle = lerpAngle(p.prevDroneAngle, p.droneAngle, alpha);
		for (let i = 0; i < DRONE_SPRITE_CAP; i += 1) {
			const d = this.drones[i];
			d.visible = i < droneCount;
			if (i < droneCount) {
				const a = dAngle + (i * Math.PI * 2) / Math.max(1, droneCount);
				d.position.set(px + Math.cos(a) * 46, py + Math.sin(a) * 46);
				d.width = 12;
				d.height = 12;
				drawCount += 1;
			}
		}

		// Player bullets
		for (let i = 0; i < pools.playerBullets.length; i += 1) {
			const b = pools.playerBullets[i];
			const sp = this.playerBullets[i];
			if (!b.active) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			sp.position.set(lerpNum(b.prevX, b.x, alpha), lerpNum(b.prevY, b.y, alpha));
			sp.rotation = Math.atan2(b.vy, b.vx) + Math.PI * 0.5;
			sp.width = Math.max(5, b.radius * 1.4);
			sp.height = Math.max(14, b.radius * 4.2);
			sp.tint = hexToPixiColor(b.color);
			drawCount += 1;
		}

		// Enemy bullets
		for (let i = 0; i < pools.enemyBullets.length; i += 1) {
			const b = pools.enemyBullets[i];
			const sp = this.enemyBullets[i];
			if (!b.active) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			sp.position.set(lerpNum(b.prevX, b.x, alpha), lerpNum(b.prevY, b.y, alpha));
			const sz = b.radius * (b.isMine ? 3.2 : 2.6);
			sp.width = sz;
			sp.height = sz;
			sp.tint = hexToPixiColor(b.color);
			drawCount += 1;
		}

		// Particles
		for (let i = 0; i < pools.particles.length; i += 1) {
			const pt = pools.particles[i];
			const sp = this.particles[i];
			if (!pt.active) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			sp.position.set(lerpNum(pt.prevX, pt.x, alpha), lerpNum(pt.prevY, pt.y, alpha));
			const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
			const sz = Math.max(2, pt.size * 2.2 * ratio);
			sp.width = sz;
			sp.height = sz;
			sp.alpha = ratio;
			sp.tint = hexToPixiColor(pt.color);
			drawCount += 1;
		}

		drawVectorFx(this.fxGraphics, sim, px, py, alpha, palette);
		this.syncFloatingTexts(sim, alpha);
		return drawCount;
	}

	private syncFloatingTexts(sim: NebulaSimulation, alpha: number): void {
		for (let i = 0; i < sim.pools.floatingTexts.length; i += 1) {
			const slot = sim.pools.floatingTexts[i];
			const entry = this.floatingTexts[i];
			if (!slot.active) {
				entry.node.visible = false;
				continue;
			}
			entry.node.visible = true;
			if (entry.lastText !== slot.text) {
				entry.node.text = slot.text;
				entry.lastText = slot.text;
			}
			if (entry.lastColor !== slot.color) {
				entry.node.style.fill = hexToPixiColor(slot.color);
				entry.lastColor = slot.color;
			}
			entry.node.position.set(slot.x, lerpNum(slot.prevY, slot.y, alpha));
			entry.node.scale.set(slot.scale);
			entry.node.alpha = Math.min(1, Math.max(0, (slot.life / Math.max(0.01, slot.maxLife)) * 1.4));
		}
	}
}
