import { Container, Sprite, Texture } from 'pixi.js';
import {
	applyAtlasTexture,
	type bakeShooterAtlas
} from '#lib/games/shooter/renderer/pixi-atlas.js';

export const MAX_DECALS = 96;

/**
 * Fixed ring-buffered floor decal layer (scorch marks, elimination splatters,
 * spent brass casings). Zero allocations per tick and strictly bounded to 96 sprites.
 */
export class ShooterDecalPool {
	readonly root = new Container();
	private readonly sprites: Sprite[] = [];
	private cursor = 0;
	private activeCount = 0;

	constructor() {
		for (let i = 0; i < MAX_DECALS; i++) {
			const sprite = new Sprite(Texture.EMPTY);
			sprite.anchor.set(0.5);
			sprite.visible = false;
			this.sprites.push(sprite);
			this.root.addChild(sprite);
		}
	}

	getActiveCount(): number {
		return this.activeCount;
	}

	clear(): void {
		for (let i = 0; i < MAX_DECALS; i++) {
			this.sprites[i].visible = false;
		}
		this.cursor = 0;
		this.activeCount = 0;
	}

	stampScorch(atlas: ReturnType<typeof bakeShooterAtlas>, x: number, y: number, scale = 1.4): void {
		const s = this.nextSlot();
		applyAtlasTexture(s, atlas.tiles[atlas.scorch]);
		s.position.set(x, y);
		s.rotation = ((this.cursor * 47) % 360) * (Math.PI / 180);
		s.scale.set(scale);
		s.tint = 0xffffff;
		s.alpha = 0.72;
		s.visible = true;
	}

	stampSplatter(
		atlas: ReturnType<typeof bakeShooterAtlas>,
		x: number,
		y: number,
		angle: number,
		colorHex: number,
		scale = 1
	): void {
		const s = this.nextSlot();
		applyAtlasTexture(s, atlas.tiles[atlas.splatter]);
		s.position.set(x, y);
		s.rotation = angle;
		s.scale.set(scale);
		s.tint = colorHex;
		s.alpha = 0.62;
		s.visible = true;
	}

	stampCasing(
		atlas: ReturnType<typeof bakeShooterAtlas>,
		x: number,
		y: number,
		angle: number
	): void {
		const s = this.nextSlot();
		applyAtlasTexture(s, atlas.tiles[atlas.casing]);
		s.position.set(x, y);
		s.rotation = angle;
		s.scale.set(1);
		s.tint = 0xffffff;
		s.alpha = 0.68;
		s.visible = true;
	}

	private nextSlot(): Sprite {
		const s = this.sprites[this.cursor];
		if (!s.visible) this.activeCount += 1;
		this.cursor = (this.cursor + 1) % MAX_DECALS;
		return s;
	}
}
