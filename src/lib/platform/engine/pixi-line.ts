import { Sprite, Texture } from 'pixi.js';

export function createLineSprite(): Sprite {
	const sprite = new Sprite(Texture.WHITE);
	sprite.anchor.set(0, 0.5);
	sprite.visible = false;
	return sprite;
}

export function positionLineSprite(
	sprite: Sprite,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	width: number
): void {
	const dx = x2 - x1;
	const dy = y2 - y1;
	sprite.position.set(x1, y1);
	sprite.rotation = Math.atan2(dy, dx);
	sprite.width = Math.hypot(dx, dy);
	sprite.height = width;
	sprite.visible = true;
}
