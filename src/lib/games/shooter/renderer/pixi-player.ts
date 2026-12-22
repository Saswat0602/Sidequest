import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { PlayerSnapshot } from '#lib/games/shooter/game/types.js';
import {
	applyAtlasTexture,
	RELOAD_STEPS,
	type bakeShooterAtlas
} from '#lib/games/shooter/renderer/pixi-atlas.js';
import { MUZZLE_DISTANCE } from '#lib/games/shooter/renderer/pixi-entities.js';
import type { ShooterPalette } from '#lib/games/shooter/renderer/pixi-palette.js';
import { createLineSprite, positionLineSprite } from '#lib/platform/engine/pixi-line.js';

export class ShooterPlayerSprites {
	readonly root = new Container();
	private readonly dodge = new Graphics()
		.moveTo(-10, -10)
		.lineTo(-22, 0)
		.lineTo(-10, 10)
		.stroke({ width: 2.5, color: 0xffffff, alpha: 0.8 });
	private readonly shield = new Graphics()
		.poly([-22, -14, 0, -24, 22, -14, 22, 14, 0, 24, -22, 14])
		.stroke({ width: 1.8, color: 0xffffff, alpha: 0.72 });
	private readonly body = new Sprite(Texture.EMPTY);
	private readonly sight = createLineSprite();
	private readonly muzzle = new Graphics().poly([0, -1, 1, 0, 0, 1]).fill(0xfef08a);
	private readonly reticle = new Sprite(Texture.EMPTY);
	private readonly reload = new Sprite(Texture.EMPTY);
	private readonly reticleReload = new Sprite(Texture.EMPTY);

	constructor() {
		this.body.anchor.set(0.5);
		this.reticle.anchor.set(0.5);
		this.reload.anchor.set(0.5);
		this.reticleReload.anchor.set(0.5);
		this.reticleReload.scale.set(17 / 24);
		this.sight.alpha = 0.26;
		this.root.addChild(
			this.dodge,
			this.shield,
			this.sight,
			this.body,
			this.muzzle,
			this.reload,
			this.reticle,
			this.reticleReload
		);
	}

	update(
		atlas: ReturnType<typeof bakeShooterAtlas>,
		player: PlayerSnapshot,
		x: number,
		y: number,
		palette: ShooterPalette,
		flash: number,
		aiming: boolean
	): void {
		const hurt = player.hurtFlash > 0.25 ? 2 : 0;
		const ready = player.rollCooldownRatio >= 1 ? 1 : 0;
		applyAtlasTexture(this.body, atlas.tiles[atlas.player[player.activeWeapon] + hurt + ready]);
		this.body.position.set(x, y);
		this.body.rotation = player.aimAngle;

		this.dodge.visible = player.rolling;
		this.dodge.tint = this.shield.tint = palette.playerVisor;
		this.dodge.position.set(x, y);
		this.dodge.rotation = player.aimAngle;
		this.shield.visible = player.invulnerable;
		this.shield.position.set(x, y);
		this.updateWeaponEffects(player, x, y, palette, flash);

		this.reticle.visible = aiming;
		applyAtlasTexture(this.reticle, atlas.tiles[atlas.reticle]);
		this.reticle.position.set(player.aimX, player.aimY);
		this.reload.visible = player.reloading && player.reloadProgress > 0;
		this.reticleReload.visible = aiming && this.reload.visible;
		if (!this.reload.visible) return;
		const step = Math.min(RELOAD_STEPS, Math.ceil(player.reloadProgress * RELOAD_STEPS));
		const ring = atlas.tiles[atlas.reload + step - 1];
		applyAtlasTexture(this.reload, ring);
		applyAtlasTexture(this.reticleReload, ring);
		this.reload.position.set(x, y);
		this.reticleReload.position.set(player.aimX, player.aimY);
	}

	private updateWeaponEffects(
		player: PlayerSnapshot,
		x: number,
		y: number,
		palette: ShooterPalette,
		flash: number
	): void {
		const cos = Math.cos(player.aimAngle);
		const sin = Math.sin(player.aimAngle);
		const distance = MUZZLE_DISTANCE[player.activeWeapon];
		const muzzleX = x + cos * distance;
		const muzzleY = y + sin * distance;
		this.sight.visible = player.activeWeapon === 'railgun' || player.activeWeapon === 'pistol';
		if (this.sight.visible) {
			this.sight.tint = palette.spawnGate;
			positionLineSprite(this.sight, muzzleX, muzzleY, muzzleX + cos * 180, muzzleY + sin * 180, 1);
		}
		this.muzzle.visible = flash > 0;
		if (this.muzzle.visible) {
			this.muzzle.position.set(muzzleX, muzzleY);
			this.muzzle.rotation = player.aimAngle;
			this.muzzle.scale.set(14 * flash + 5, 4.5 * flash + 1.5);
			this.muzzle.alpha = flash;
		}
	}
}
