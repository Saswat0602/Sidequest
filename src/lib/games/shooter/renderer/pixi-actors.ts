import { CombatEffects } from './combat-effects.js';
import { Container, Sprite, Texture, type Renderer } from 'pixi.js';
import { clipRayToArenaAndCovers } from '#lib/games/shooter/game/collision.js';
import type { ShooterSnapshot } from '#lib/games/shooter/game/types.js';
import {
	BOMBER_RADIUS,
	CHARGE_DISTANCE,
	MAX_BARRELS,
	MAX_BEAMS,
	MAX_ENEMIES,
	MAX_EXPLOSIONS,
	MAX_PICKUPS,
	MAX_PROJECTILES
} from '#lib/games/shooter/game/weapons.js';
import {
	applyAtlasTexture,
	bakeShooterAtlas,
	projectileTextureKey
} from '#lib/games/shooter/renderer/pixi-atlas.js';
import {
	EXPLOSION_BASE_RADIUS,
	EXPLOSION_CORNERS
} from '#lib/games/shooter/renderer/pixi-entities.js';
import {
	MAX_SPARKS,
	ShooterSparkPool,
	type ShooterPalette
} from '#lib/games/shooter/renderer/pixi-palette.js';
import { ShooterPlayerSprites } from '#lib/games/shooter/renderer/pixi-player.js';
import { createLineSprite, positionLineSprite } from '#lib/platform/engine/pixi-line.js';

const sniperEndScratch = { x: 0, y: 0 };

function createSprite(): Sprite {
	const sprite = new Sprite(Texture.EMPTY);
	sprite.anchor.set(0.5);
	sprite.visible = false;
	return sprite;
}

function placeSprite(sprite: Sprite, texture: Texture, x: number, y: number): void {
	applyAtlasTexture(sprite, texture);
	sprite.position.set(x, y);
}

function createExplosionSprites() {
	const root = new Container();
	const fill = createSprite();
	fill.visible = true;
	const outline = EXPLOSION_CORNERS.map(() => {
		const line = createLineSprite();
		line.tint = 0xe05a55;
		line.alpha = 0.92;
		return line;
	});
	root.addChild(fill, ...outline);
	return { root, fill, outline };
}

export class ShooterActorSprites {
	readonly root = new Container();
	readonly effects = new CombatEffects();
	readonly sparks = new ShooterSparkPool();
	private readonly pickups = Array.from({ length: MAX_PICKUPS }, createSprite);
	private readonly barrels = Array.from({ length: MAX_BARRELS }, createSprite);
	private readonly explosions = Array.from({ length: MAX_EXPLOSIONS }, createExplosionSprites);
	private readonly beams = Array.from({ length: MAX_BEAMS }, () => ({
		edge: createLineSprite(),
		core: createLineSprite()
	}));
	private readonly enemies = Array.from({ length: MAX_ENEMIES }, () => ({
		body: createSprite(),
		warning: createLineSprite(),
		ring: createSprite(),
		hp: createLineSprite(),
		track: createLineSprite()
	}));
	private readonly bolts = Array.from({ length: MAX_PROJECTILES }, createSprite);
	private readonly sparkSprites = Array.from({ length: MAX_SPARKS }, createLineSprite);
	private readonly grenadeBody = createSprite();
	private readonly grenadeRing = createSprite();
	private readonly grenadeShadow = createSprite();
	private readonly player = new ShooterPlayerSprites();
	private atlas: ReturnType<typeof bakeShooterAtlas> | null = null;
	private sparkIndex = 0;
	private readonly drawSpark = (
		x: number,
		y: number,
		vx: number,
		vy: number,
		life: number,
		tint: number
	): void => {
		const sprite = this.sparkSprites[this.sparkIndex++];
		sprite.tint = tint;
		sprite.alpha = life;
		positionLineSprite(sprite, x, y, x - vx * 0.025, y - vy * 0.025, 2.2 * life + 0.8);
	};

	constructor() {
		this.root.addChild(...this.pickups, ...this.barrels);
		for (const explosion of this.explosions) this.root.addChild(explosion.root);
		for (const beam of this.beams) this.root.addChild(beam.edge, beam.core);
		for (const enemy of this.enemies)
			this.root.addChild(enemy.warning, enemy.ring, enemy.body, enemy.track, enemy.hp);
		this.root.addChild(
			...this.bolts,
			this.grenadeRing,
			this.grenadeShadow,
			this.grenadeBody,
			...this.sparkSprites,
			this.player.root,
			this.effects.root
		);
	}

	refreshTextures(renderer: Renderer, palette: ShooterPalette): void {
		const next = bakeShooterAtlas(renderer, palette);
		this.clearAtlasTextures();
		this.atlas?.destroy();
		this.atlas = next;
	}

	destroyTextures(): void {
		this.clearAtlasTextures();
		this.atlas?.destroy();
		this.atlas = null;
	}

	private clearAtlasTextures(): void {
		for (const s of this.pickups) s.texture = Texture.EMPTY;
		for (const s of this.barrels) s.texture = Texture.EMPTY;
		for (const ex of this.explosions) ex.fill.texture = Texture.EMPTY;
		for (const enemy of this.enemies) {
			enemy.body.texture = Texture.EMPTY;
			enemy.ring.texture = Texture.EMPTY;
		}
		for (const bolt of this.bolts) bolt.texture = Texture.EMPTY;
		this.grenadeBody.texture =
			this.grenadeRing.texture =
			this.grenadeShadow.texture =
				Texture.EMPTY;
		this.effects.clearTextures();
		this.player.clearTextures();
	}

	getAtlas(): ReturnType<typeof bakeShooterAtlas> | null {
		return this.atlas;
	}

	update(
		snap: ShooterSnapshot,
		alpha: number,
		dt: number,
		x: number,
		y: number,
		palette: ShooterPalette,
		flash: number,
		recoilOffset = 0
	): number {
		const atlas = this.atlas;
		if (!atlas) return 0;
		let visible = 1;
		for (let i = 0; i < snap.pickups.length; i += 1) {
			const pickup = snap.pickups[i];
			const sprite = this.pickups[i];
			sprite.visible = pickup.active;
			if (!pickup.active) continue;
			placeSprite(
				sprite,
				atlas.tiles[atlas.pickups[pickup.kind]],
				pickup.x,
				pickup.y + Math.sin(pickup.pulsePhase) * 2.5
			);
			visible += 1;
		}
		for (let i = 0; i < snap.barrels.length; i += 1) {
			const barrel = snap.barrels[i];
			const sprite = this.barrels[i];
			sprite.visible = barrel.active;
			if (!barrel.active) continue;
			placeSprite(
				sprite,
				atlas.tiles[atlas.barrels[barrel.kind] + (barrel.fuseFlash > 0 ? 1 : 0)],
				barrel.x,
				barrel.y
			);
			visible += 1;
		}
		this.updateGrenade(snap, atlas);
		this.updateEffects(snap, atlas);
		this.effects.update(dt, atlas, palette);
		visible += this.updateEnemies(snap, atlas, alpha, palette);
		visible += this.updateProjectiles(snap, atlas, alpha);
		this.sparkIndex = 0;
		this.sparks.stepAndDraw(dt, this.drawSpark);
		for (let i = this.sparkIndex; i < this.sparkSprites.length; i += 1)
			this.sparkSprites[i].visible = false;
		this.player.update(
			atlas,
			snap.arena,
			snap.player,
			x,
			y,
			palette,
			flash,
			snap.summary.phase === 'playing' || snap.summary.phase === 'wave-clear',
			recoilOffset
		);
		return visible;
	}

	private updateEffects(snap: ShooterSnapshot, atlas: ReturnType<typeof bakeShooterAtlas>): void {
		for (let i = 0; i < snap.explosions.length; i += 1) {
			const explosion = snap.explosions[i];
			const { root, fill, outline } = this.explosions[i];
			root.visible = explosion.active;
			if (!explosion.active) continue;
			const radius = EXPLOSION_BASE_RADIUS + (1 - explosion.lifeRatio) * explosion.maxRadius;
			root.position.set(explosion.x, explosion.y);
			root.alpha = explosion.lifeRatio;
			applyAtlasTexture(fill, atlas.tiles[atlas.explosion]);
			fill.scale.set(radius / EXPLOSION_BASE_RADIUS);
			for (let edge = 0; edge < outline.length; edge += 1) {
				const start = EXPLOSION_CORNERS[edge];
				const end = EXPLOSION_CORNERS[(edge + 1) % outline.length];
				positionLineSprite(
					outline[edge],
					start[0] * radius,
					start[1] * radius,
					end[0] * radius,
					end[1] * radius,
					4
				);
			}
		}
		for (let i = 0; i < snap.beams.length; i += 1) {
			const beam = snap.beams[i];
			const { edge, core } = this.beams[i];
			edge.visible = core.visible = beam.active;
			if (!beam.active) continue;
			edge.tint = beam.colorHex;
			edge.alpha = beam.lifeRatio * 0.95;
			core.alpha = beam.lifeRatio;
			positionLineSprite(edge, beam.x1, beam.y1, beam.x2, beam.y2, 7 * beam.lifeRatio);
			positionLineSprite(core, beam.x1, beam.y1, beam.x2, beam.y2, 2.2);
		}
	}

	private updateEnemies(
		snap: ShooterSnapshot,
		atlas: ReturnType<typeof bakeShooterAtlas>,
		alpha: number,
		palette: ShooterPalette
	): number {
		let visible = 0;
		for (let i = 0; i < snap.enemies.length; i += 1) {
			const enemy = snap.enemies[i];
			const { body, hp, track, warning, ring } = this.enemies[i];
			if (!enemy.active) {
				body.visible = false;
				hp.visible = track.visible = false;
				ring.visible = false;
				warning.visible = false;
				continue;
			}
			const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
			const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
			if (enemy.spawnRatio > 0) {
				body.visible = true;
				body.tint = 0xffffff;
				const tile = atlas.enemies[enemy.kind];
				placeSprite(body, atlas.tiles[tile], x, y);
				body.rotation = enemy.aimAngle;
				body.alpha = 0.22 + (1 - enemy.spawnRatio) * 0.28;
				body.scale.set(0.7 + (1 - enemy.spawnRatio) * 0.3);
				hp.visible = track.visible = warning.visible = false;
				ring.visible = true;
				placeSprite(ring, atlas.tiles[atlas.warningRing], x, y);
				const pulse = 0.55 + enemy.spawnRatio * 0.85;
				ring.scale.set(pulse * (enemy.radius / 18));
				ring.tint = palette.spawnGate;
				ring.alpha = 0.45 + (1 - enemy.spawnRatio) * 0.5;
				visible += 1;
				continue;
			}
			body.alpha = 1;
			body.scale.set(1);
			body.visible = true;
			body.tint =
				enemy.chillRatio > 0
					? 0x8dd3ff
					: enemy.kind === 'juggernaut' && enemy.bossPhase === 2
						? 0xffb8b4
						: 0xffffff;
			hp.visible = track.visible = enemy.hpRatio < 1;
			const alert = enemy.telegraphRatio > 0;
			ring.visible = alert && enemy.kind === 'bomber';
			warning.visible = alert && !ring.visible;
			const tile = atlas.enemies[enemy.kind] + (enemy.hitFlash > 0.25 ? 1 : 0);
			placeSprite(body, atlas.tiles[tile], x, y);
			body.rotation = enemy.aimAngle;
			visible += 1;
			if (hp.visible) {
				const radius = enemy.radius * 1.1;
				const barY = y - enemy.radius - 9;
				track.tint = palette.enemyHpTrack;
				hp.tint = 0xe05a55;
				positionLineSprite(track, x - radius, barY, x + radius, barY, 4);
				positionLineSprite(hp, x - radius, barY, x - radius + 2 * radius * enemy.hpRatio, barY, 4);
			}
			if (ring.visible) {
				placeSprite(ring, atlas.tiles[atlas.warningRing], x, y);
				ring.scale.set(BOMBER_RADIUS / 30);
				ring.tint = 0xe05a55;
				ring.alpha = 0.5 + enemy.telegraphRatio * 0.5;
			}
			if (warning.visible) {
				if (enemy.kind === 'sniper') {
					clipRayToArenaAndCovers(
						x,
						y,
						Math.cos(enemy.aimAngle),
						Math.sin(enemy.aimAngle),
						1200,
						snap.arena,
						sniperEndScratch
					);
					const locked = enemy.telegraphRatio >= 0.55;
					warning.tint = locked ? 0xff4545 : 0xe05a55;
					warning.alpha = locked ? 0.92 : 0.35 + enemy.telegraphRatio * 0.45;
					positionLineSprite(
						warning,
						x,
						y,
						sniperEndScratch.x,
						sniperEndScratch.y,
						locked ? 2.6 : 1.4
					);
				} else {
					const length = enemy.kind === 'juggernaut' ? CHARGE_DISTANCE : 170;
					warning.tint = 0xe05a55;
					warning.alpha = 0.35 + enemy.telegraphRatio * 0.6;
					positionLineSprite(
						warning,
						x,
						y,
						x + Math.cos(enemy.aimAngle) * length,
						y + Math.sin(enemy.aimAngle) * length,
						1.8
					);
				}
			}
		}
		return visible;
	}

	private updateGrenade(snap: ShooterSnapshot, atlas: ReturnType<typeof bakeShooterAtlas>): void {
		const g = snap.grenade;
		this.grenadeBody.visible = this.grenadeRing.visible = this.grenadeShadow.visible = g.active;
		if (!g.active) return;
		placeSprite(this.grenadeRing, atlas.tiles[atlas.warningRing], g.x, g.y);
		const pulse = 0.85 + Math.sin((1 - g.fuseRatio) * Math.PI * 10) * 0.12;
		this.grenadeRing.scale.set((g.blastRadius / 30) * pulse);
		this.grenadeRing.tint = 0xe05a55;
		this.grenadeRing.alpha = 0.35 + (1 - g.fuseRatio) * 0.55;
		placeSprite(this.grenadeShadow, atlas.tiles[atlas.scorch], g.x, g.y + 4);
		this.grenadeShadow.scale.set(0.28);
		this.grenadeShadow.alpha = 0.4;
		placeSprite(this.grenadeBody, atlas.tiles[atlas.grenade], g.x, g.y - g.z);
		this.grenadeBody.rotation = (1 - g.fuseRatio) * Math.PI * 5;
	}

	private updateProjectiles(
		snap: ShooterSnapshot,
		atlas: ReturnType<typeof bakeShooterAtlas>,
		alpha: number
	): number {
		let visible = 0;
		for (let i = 0; i < snap.projectiles.length; i += 1) {
			const bullet = snap.projectiles[i];
			const sprite = this.bolts[i];
			sprite.visible = bullet.active;
			if (!bullet.active) continue;
			const key = projectileTextureKey(bullet.fromPlayer, bullet.colorHex);
			const tile = atlas.projectiles.get(key);
			const x = bullet.prevX + (bullet.x - bullet.prevX) * alpha;
			const y = bullet.prevY + (bullet.y - bullet.prevY) * alpha;
			placeSprite(sprite, tile === undefined ? Texture.WHITE : atlas.tiles[tile], x, y);
			sprite.tint = tile === undefined ? bullet.colorHex : 0xffffff;
			sprite.scale.set(tile === undefined ? bullet.radius * 2 : 1);
			sprite.rotation = Math.atan2(bullet.vy, bullet.vx);
			visible += 1;
		}
		return visible;
	}
}
