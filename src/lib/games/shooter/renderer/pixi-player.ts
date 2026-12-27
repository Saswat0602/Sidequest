import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { clipRayToArenaAndCovers } from '#lib/games/shooter/game/collision.js';
import { ACTIVE_RELOAD_MAX, ACTIVE_RELOAD_MIN } from '#lib/games/shooter/game/player-step.js';
import type { PlayerSnapshot, ShooterArenaDef } from '#lib/games/shooter/game/types.js';
import { PLAYER_RADIUS, WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import {
	applyAtlasTexture,
	RELOAD_STEPS,
	type bakeShooterAtlas
} from '#lib/games/shooter/renderer/pixi-atlas.js';
import { MUZZLE_DISTANCE } from '#lib/games/shooter/renderer/pixi-entities.js';
import type { ShooterPalette } from '#lib/games/shooter/renderer/pixi-palette.js';
import { createLineSprite, positionLineSprite } from '#lib/platform/engine/pixi-line.js';

const sightEndScratch = { x: 0, y: 0 };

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
	private readonly reloadSweetSpot = new Graphics();
	private lastSweetSpotColor = -1;
	private readonly drone = new Graphics()
		.circle(0, 0, 7)
		.fill({ color: 0x3b4d5e })
		.stroke({ width: 1.5, color: 0x9cd2ff })
		.rect(4, -2, 8, 4)
		.fill({ color: 0x9cd2ff });

	constructor() {
		this.body.anchor.set(0.5);
		this.reticle.anchor.set(0.5);
		this.reload.anchor.set(0.5);
		this.reticleReload.anchor.set(0.5);
		this.reticleReload.scale.set(17 / 24);
		this.sight.alpha = 0.28;
		this.redrawSweetSpot(0xfef08a);
		this.reloadSweetSpot.visible = false;
		this.drone.visible = false;
		this.root.addChild(
			this.dodge,
			this.shield,
			this.sight,
			this.body,
			this.muzzle,
			this.drone,
			this.reload,
			this.reloadSweetSpot,
			this.reticle,
			this.reticleReload
		);
	}

	update(
		atlas: ReturnType<typeof bakeShooterAtlas>,
		arena: ShooterArenaDef,
		player: PlayerSnapshot,
		x: number,
		y: number,
		palette: ShooterPalette,
		flash: number,
		aiming: boolean,
		recoilOffset = 0
	): void {
		const hurt = player.hurtFlash > 0.25 ? 2 : 0;
		const ready = player.rollCooldownRatio >= 1 ? 1 : 0;
		const cos = Math.cos(player.aimAngle);
		const sin = Math.sin(player.aimAngle);
		applyAtlasTexture(this.body, atlas.tiles[atlas.player[player.activeWeapon] + hurt + ready]);
		this.body.position.set(x - cos * recoilOffset, y - sin * recoilOffset);
		this.body.rotation = player.aimAngle;
		this.body.tint = player.empoweredMag ? 0xffe49c : 0xffffff;

		this.dodge.visible = player.rolling;
		this.dodge.tint = this.shield.tint = palette.playerVisor;
		this.dodge.position.set(x, y);
		this.dodge.rotation = player.aimAngle;
		this.shield.visible = player.invulnerable;
		this.shield.position.set(x, y);
		this.drone.visible = player.droneActive;
		if (player.droneActive) {
			this.drone.position.set(player.droneX, player.droneY);
			this.drone.rotation = player.droneAngle;
		}
		this.updateWeaponEffects(arena, player, x, y, palette, flash);

		this.reticle.visible = aiming;
		applyAtlasTexture(this.reticle, atlas.tiles[atlas.reticle]);
		this.reticle.position.set(player.aimX, player.aimY);
		this.reload.visible = player.reloading && player.reloadProgress > 0;
		this.redrawSweetSpot(palette.reticle === 0x141413 ? 0xb45309 : 0xfef08a);
		this.reloadSweetSpot.visible = this.reload.visible && !player.activeReloadLocked;
		this.reticleReload.visible = aiming && this.reload.visible;
		if (!this.reload.visible) return;
		const step = Math.min(RELOAD_STEPS, Math.ceil(player.reloadProgress * RELOAD_STEPS));
		const ring = atlas.tiles[atlas.reload + step - 1];
		applyAtlasTexture(this.reload, ring);
		applyAtlasTexture(this.reticleReload, ring);
		this.reload.position.set(x, y);
		this.reload.tint = player.activeReloadLocked ? 0xe05a55 : 0xffffff;
		this.reloadSweetSpot.position.set(x, y);
		this.reticleReload.position.set(player.aimX, player.aimY);
		this.reticleReload.tint = player.activeReloadLocked ? 0xe05a55 : 0xffffff;
	}

	clearTextures(): void {
		this.body.texture =
			this.reticle.texture =
			this.reload.texture =
			this.reticleReload.texture =
				Texture.EMPTY;
	}

	private redrawSweetSpot(color: number): void {
		if (this.lastSweetSpotColor === color) return;
		this.lastSweetSpotColor = color;
		this.reloadSweetSpot
			.clear()
			.arc(
				0,
				0,
				24,
				Math.PI * 2 * ACTIVE_RELOAD_MIN - Math.PI / 2,
				Math.PI * 2 * ACTIVE_RELOAD_MAX - Math.PI / 2
			)
			.stroke({ width: 4.5, color, alpha: 0.95 });
	}

	private updateWeaponEffects(
		arena: ShooterArenaDef,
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
		const isBeam = WEAPON_SPECS[player.activeWeapon].hitscan;
		this.sight.visible =
			isBeam || player.activeWeapon === 'pistol' || player.activeWeapon === 'rifle';
		if (this.sight.visible) {
			if (isBeam) {
				const originX = x + cos * (PLAYER_RADIUS + 8);
				const originY = y + sin * (PLAYER_RADIUS + 8);
				clipRayToArenaAndCovers(
					originX,
					originY,
					cos,
					sin,
					WEAPON_SPECS[player.activeWeapon].range,
					arena,
					sightEndScratch
				);
				this.sight.tint = player.activeWeapon === 'plasma' ? 0xc084fc : 0x8cc2eb;
				this.sight.alpha = 0.42;
				positionLineSprite(this.sight, originX, originY, sightEndScratch.x, sightEndScratch.y, 1.6);
			} else {
				this.sight.tint = palette.spawnGate;
				this.sight.alpha = 0.24;
				positionLineSprite(
					this.sight,
					muzzleX,
					muzzleY,
					muzzleX + cos * 180,
					muzzleY + sin * 180,
					1
				);
			}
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
