import { Container, Graphics, Sprite } from 'pixi.js';
import { FLEET_SHIPS } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import {
	AFTERIMAGE_CAP,
	ENEMY_BULLET_CAP,
	ENEMY_CAP,
	PARTICLE_CAP,
	PICKUP_CAP,
	PLAYER_BULLET_CAP
} from '#lib/games/nebula-dash/game/pools.js';
import { NEBULA_WORLD_H, NEBULA_WORLD_W } from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor, type NebulaPalette } from '#lib/games/nebula-dash/renderer/palette.js';
import { NebulaBackdrop } from '#lib/games/nebula-dash/renderer/pixi-backdrop.js';
import {
	lerpAngle,
	lerpNum,
	NebulaFxRig,
	POWERUP_SPRITE_KEYS
} from '#lib/games/nebula-dash/renderer/pixi-fx.js';
import type { NebulaTextureBank } from '#lib/games/nebula-dash/renderer/sprites.js';
import { NebulaCombatLabels } from '#lib/games/nebula-dash/renderer/pixi-labels.js';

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
	readonly bgLayer: Container;
	readonly worldLayer = new Container();
	readonly corridorBg = new Graphics();
	readonly afterimageLayer = new Container();
	readonly pickupLayer = new Container();
	readonly enemyLayer = new Container();
	readonly actorLayer = new Container();
	readonly bulletLayer = new Container();
	readonly particleLayer = new Container();
	readonly fxRig: NebulaFxRig;
	readonly flashOverlay: Sprite;

	private readonly backdrop: NebulaBackdrop;
	private readonly afterimages: Sprite[];
	private readonly pickups: Sprite[];
	private readonly enemies: Sprite[];
	private readonly enemyFlashes: Sprite[];
	private readonly playerBullets: Sprite[];
	private readonly enemyBullets: Sprite[];
	private readonly particles: Sprite[];
	private readonly ghostSprite: Sprite;
	private readonly playerSprite: Sprite;
	private readonly playerThruster: Sprite;
	private readonly wingmen: [Sprite, Sprite];
	private readonly drones: Sprite[] = [];
	private readonly labels = new NebulaCombatLabels();
	private readonly bank: NebulaTextureBank;

	constructor(bank: NebulaTextureBank, palette: NebulaPalette) {
		this.bank = bank;
		this.backdrop = new NebulaBackdrop(bank, palette);
		this.bgLayer = this.backdrop.layer;

		this.fxRig = new NebulaFxRig(bank);
		this.flashOverlay = new Sprite(bank.whitePixel);
		this.flashOverlay.visible = false;

		this.worldLayer.addChild(
			this.corridorBg,
			this.afterimageLayer,
			this.pickupLayer,
			this.enemyLayer,
			this.actorLayer,
			this.bulletLayer,
			this.particleLayer,
			this.fxRig.layer,
			this.labels.layer
		);

		this.afterimages = makeSpritePool(AFTERIMAGE_CAP, bank, this.afterimageLayer);
		this.pickups = makeSpritePool(PICKUP_CAP, bank, this.pickupLayer);
		this.enemies = makeSpritePool(ENEMY_CAP, bank, this.enemyLayer);
		this.enemyFlashes = makeSpritePool(ENEMY_CAP, bank, this.enemyLayer);
		for (let i = 0; i < this.enemyFlashes.length; i += 1) {
			this.enemyFlashes[i].blendMode = 'add';
		}
		this.playerBullets = makeSpritePool(PLAYER_BULLET_CAP, bank, this.bulletLayer);
		this.enemyBullets = makeSpritePool(ENEMY_BULLET_CAP, bank, this.bulletLayer);
		this.particles = makeSpritePool(PARTICLE_CAP, bank, this.particleLayer);

		for (let i = 0; i < this.playerBullets.length; i += 1) {
			this.playerBullets[i].texture = bank.bulletBolt;
			this.playerBullets[i].blendMode = 'add';
			this.playerBullets[i].alpha = 0.72;
		}
		for (let i = 0; i < this.enemyBullets.length; i += 1) {
			this.enemyBullets[i].texture = bank.bulletOrb;
		}
		for (let i = 0; i < this.particles.length; i += 1) {
			this.particles[i].blendMode = 'add';
		}

		this.playerThruster = new Sprite(bank.sprites.vfx_thruster_jet);
		this.playerThruster.anchor.set(0.5, 0.15);
		this.playerThruster.blendMode = 'add';
		this.ghostSprite = new Sprite(bank.sprites.player_valkyrie);
		this.ghostSprite.anchor.set(0.5);
		this.ghostSprite.visible = false;
		this.ghostSprite.alpha = 0.22;
		this.ghostSprite.tint = palette.shieldRing;
		this.playerSprite = new Sprite(bank.sprites.player_valkyrie);
		this.playerSprite.anchor.set(0.5);

		const w0 = new Sprite(bank.sprites.ally_wingman);
		const w1 = new Sprite(bank.sprites.ally_wingman);
		w0.anchor.set(0.5);
		w1.anchor.set(0.5);
		w0.visible = false;
		w1.visible = false;
		this.wingmen = [w0, w1];
		this.actorLayer.addChild(this.ghostSprite, this.playerThruster, w0, w1, this.playerSprite);

		for (let i = 0; i < DRONE_SPRITE_CAP; i += 1) {
			const d = new Sprite(bank.sprites.ally_wingman);
			d.anchor.set(0.5);
			d.tint = palette.shieldRing;
			d.visible = false;
			this.actorLayer.addChild(d);
			this.drones.push(d);
		}

		this.drawCorridor(palette);
	}

	applyPalette(palette: NebulaPalette): void {
		this.backdrop.applyPalette(palette);
		this.drawCorridor(palette);
	}

	/** Re-binds sprites away from replaced player textures before disposing old sources. */
	rebindPlayerTextures(): void {
		for (let i = 0; i < this.afterimages.length; i += 1) {
			this.afterimages[i].texture = this.bank.sparkDot;
			this.afterimages[i].visible = false;
		}
		this.ghostSprite.texture = this.bank.sprites.player_valkyrie;
		this.playerSprite.texture = this.bank.sprites.player_valkyrie;
	}

	syncGhost(
		active: boolean,
		x: number,
		y: number,
		tilt: number,
		spriteKey: keyof NebulaTextureBank['sprites']
	): void {
		this.ghostSprite.visible = active;
		if (!active) return;
		this.ghostSprite.texture = this.bank.sprites[spriteKey];
		this.ghostSprite.position.set(x, y);
		this.ghostSprite.width = 58;
		this.ghostSprite.height = 58;
		this.ghostSprite.rotation = tilt * 0.24;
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
		this.backdrop.update(viewW, viewH, dt, sim, palette);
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
			sp.texture =
				slot.alpha > 0.35 ? this.bank.sprites[slot.sprite] : this.bank.sprites.env_dash_afterimage;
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
			} else if (slot.kind === 'crystal') {
				sp.texture = this.bank.sprites.pu_star_crystal;
				sp.tint = 0xffffff;
				sp.width = 26;
				sp.height = 26;
				sp.rotation = Math.sin(sim.simTime * 6 + i) * 0.16;
			} else if (slot.kind === 'weapon') {
				sp.texture = this.bank.sprites.pu_weapon_power;
				sp.tint = 0xffffff;
				sp.width = 34;
				sp.height = 34;
				sp.rotation = Math.sin(sim.simTime * 4 + i) * 0.1;
			} else if (slot.kind === 'nuke') {
				sp.texture = this.bank.sprites.pu_mega_nuke;
				sp.tint = 0xffffff;
				sp.width = 34;
				sp.height = 34;
				sp.rotation = Math.sin(sim.simTime * 4 + i) * 0.1;
			} else if (slot.kind === 'magnet') {
				sp.texture = this.bank.sprites.pu_magnet;
				sp.tint = 0xffffff;
				sp.width = 34;
				sp.height = 34;
				sp.rotation = Math.sin(sim.simTime * 4 + i) * 0.1;
			} else if (slot.kind === 'spread') {
				sp.texture = this.bank.sprites.pu_spread_shot;
				sp.tint = 0xffffff;
				sp.width = 34;
				sp.height = 34;
				sp.rotation = Math.sin(sim.simTime * 4 + i) * 0.1;
			} else if (slot.kind === 'missile') {
				sp.texture = this.bank.sprites.pu_missile_pod;
				sp.tint = 0xffffff;
				sp.width = 34;
				sp.height = 34;
				sp.rotation = Math.sin(sim.simTime * 4 + i) * 0.1;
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
			const fl = this.enemyFlashes[i];
			if (!e.active || e.pendingKill) {
				sp.visible = false;
				fl.visible = false;
				continue;
			}
			sp.visible = true;
			sp.texture = this.bank.sprites[e.sprite];
			const ex = lerpNum(e.prevX, e.x, alpha);
			const ey = lerpNum(e.prevY, e.y, alpha);
			const rot = lerpAngle(e.prevAngle, e.angle, alpha);
			sp.position.set(ex, ey);
			sp.width = e.drawW;
			sp.height = e.drawH;
			sp.rotation = rot;
			sp.tint = e.chillTimer > 0 ? 0x9cd8e8 : 0xffffff;
			sp.alpha = 1;
			if (e.flashTimer > 0) {
				fl.visible = true;
				fl.texture = sp.texture;
				fl.position.set(ex, ey);
				fl.width = e.drawW;
				fl.height = e.drawH;
				fl.rotation = rot;
				fl.tint = 0xffffff;
				fl.alpha = Math.min(0.92, e.flashTimer * 16);
			} else {
				fl.visible = false;
			}
			drawCount += 1;
		}

		// Player & allies
		const fleetSpec = FLEET_SHIPS[sim.economy.activeFleetShip];
		this.playerSprite.texture = this.bank.sprites[fleetSpec.sprite];
		this.playerSprite.position.set(px, py);
		this.playerSprite.width = 58;
		this.playerSprite.height = 58;
		this.playerSprite.rotation = pTilt * 0.24;
		this.playerSprite.alpha =
			p.invulnTimer > 0 && Math.floor(sim.simTime * 22) % 2 === 0 ? 0.52 : 1;
		const thrustInput = Math.max(-0.35, Math.min(0.75, -p.vy / 470));
		const dashFlare = p.dashActiveTimer > 0 ? 1.55 : 1.0;
		this.playerThruster.position.set(px, py + 20);
		this.playerThruster.width = 22 * (p.dashActiveTimer > 0 ? 1.25 : 1 + thrustInput * 0.14);
		this.playerThruster.height =
			(30 + Math.sin(sim.simTime * 40) * 6 + thrustInput * 14) * dashFlare;
		this.playerThruster.tint = hexToPixiColor(fleetSpec.accent);
		this.playerThruster.alpha = 0.82 + Math.max(0, thrustInput) * 0.18;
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

		const bonusDrones = (sim.economy.weaponPowerLevel >= 3 ? 2 : 0) + fleetSpec.permanentDrones;
		const droneCount = Math.min(DRONE_SPRITE_CAP, p.modules.drone + bonusDrones);
		const dAngle = lerpAngle(p.prevDroneAngle, p.droneAngle, alpha);
		for (let i = 0; i < DRONE_SPRITE_CAP; i += 1) {
			const d = this.drones[i];
			d.visible = i < droneCount;
			if (i < droneCount) {
				const a = dAngle + (i * Math.PI * 2) / Math.max(1, droneCount);
				d.position.set(px + Math.cos(a) * 46, py + Math.sin(a) * 46);
				d.texture = this.bank.sprites.ally_wingman;
				d.width = 20;
				d.height = 20;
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
			const key = b.spriteKey;
			sp.texture = key ? this.bank.sprites[key] : this.bank.bulletBolt;
			sp.position.set(lerpNum(b.prevX, b.x, alpha), lerpNum(b.prevY, b.y, alpha));
			if (key === 'wpn_gravity_well' || key === 'wpn_nova_orb') {
				sp.rotation = sim.simTime * 6 + i;
				const sz = Math.max(18, b.radius * 3.2);
				sp.width = sz;
				sp.height = sz;
			} else if (key === 'wpn_sonic_wave') {
				sp.rotation = Math.atan2(b.vy, b.vx) + Math.PI * 0.5;
				sp.width = Math.max(30, b.radius * 3.2);
				sp.height = Math.max(18, b.radius * 1.8);
			} else {
				sp.rotation = Math.atan2(b.vy, b.vx) + Math.PI * 0.5;
				sp.width = Math.max(9, b.radius * 2.1);
				sp.height = Math.max(18, b.radius * 4.4);
			}
			sp.tint = 0xffffff;
			drawCount += 1;
		}

		// Enemy bullets & armed space mines
		for (let i = 0; i < pools.enemyBullets.length; i += 1) {
			const b = pools.enemyBullets[i];
			const sp = this.enemyBullets[i];
			if (!b.active) {
				sp.visible = false;
				continue;
			}
			sp.visible = true;
			sp.position.set(lerpNum(b.prevX, b.x, alpha), lerpNum(b.prevY, b.y, alpha));
			if (b.isMine) {
				sp.texture = this.bank.sprites.haz_space_mine;
				const sz = b.radius * 3.8;
				sp.width = sz;
				sp.height = sz;
				sp.rotation = sim.simTime * 1.6 + i;
				sp.tint = 0xffffff;
			} else if (b.spriteKey === 'wpn_enemy_chakram') {
				sp.texture = this.bank.sprites.wpn_enemy_chakram;
				const sz = Math.max(18, b.radius * 3.0);
				sp.width = sz;
				sp.height = sz;
				sp.rotation = sim.simTime * 7 + i;
				sp.tint = 0xffffff;
			} else if (b.spriteKey === 'wpn_enemy_needle') {
				sp.texture = this.bank.sprites.wpn_enemy_needle;
				sp.width = Math.max(10, b.radius * 2.2);
				sp.height = Math.max(22, b.radius * 4.6);
				sp.rotation = Math.atan2(b.vy, b.vx) + Math.PI * 0.5;
				sp.tint = 0xffffff;
			} else {
				sp.texture = this.bank.sprites.wpn_enemy_orb;
				const sz = Math.max(12, b.radius * 2.8);
				sp.width = sz;
				sp.height = sz;
				sp.rotation = 0;
				sp.tint = 0xffffff;
			}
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

		this.fxRig.sync(sim, px, py, alpha, palette);
		this.labels.update(sim.pools.floatingTexts, alpha);
		return drawCount;
	}
}
