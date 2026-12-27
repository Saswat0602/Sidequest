import { Container, Sprite, Texture } from 'pixi.js';
import { WEAPON_SPECS } from '../game/weapons.js';
import type { PlayerSnapshot, ShooterStepEvents } from '../game/types.js';
import { applyAtlasTexture, type bakeShooterAtlas } from './pixi-atlas.js';
import type { ShooterPalette } from './pixi-palette.js';

function createPopup() {
	const root = new Container();
	const digits = Array.from({ length: 3 }, () => new Sprite(Texture.EMPTY));
	root.addChild(...digits);
	root.visible = false;
	return { root, digits, value: 0, critical: false, life: 0 };
}

function createCasing() {
	const sprite = new Sprite(Texture.WHITE);
	sprite.anchor.set(0.5);
	sprite.width = 7;
	sprite.height = 3;
	sprite.tint = 0xc68a3c;
	sprite.visible = false;
	return { sprite, vx: 0, vy: 0, life: 0 };
}

export class CombatEffects {
	readonly root = new Container();
	private readonly pops = Array.from({ length: 24 }, createPopup);
	private readonly brass = Array.from({ length: 10 }, createCasing);
	private nextPop = 0;
	private nextShell = 0;

	constructor() {
		for (const shell of this.brass) this.root.addChild(shell.sprite);
		for (const pop of this.pops) this.root.addChild(pop.root);
	}

	clear(): void {
		for (const pop of this.pops) {
			pop.life = 0;
			pop.root.visible = false;
		}
		for (const shell of this.brass) {
			shell.life = 0;
			shell.sprite.visible = false;
		}
	}

	clearTextures(): void {
		for (const pop of this.pops) {
			for (const digit of pop.digits) {
				digit.texture = Texture.EMPTY;
			}
		}
	}

	emit(events: ShooterStepEvents, player: PlayerSnapshot): void {
		if (events.firedWeapon && !WEAPON_SPECS[events.firedWeapon].hitscan) {
			const shell = this.brass[this.nextShell];
			this.nextShell = (this.nextShell + 1) % this.brass.length;
			shell.sprite.position.set(player.x, player.y);
			shell.sprite.rotation = player.aimAngle;
			shell.vx = -Math.sin(player.aimAngle) * 120;
			shell.vy = Math.cos(player.aimAngle) * 120 - 65;
			shell.life = 0.34;
			shell.sprite.visible = true;
		}
		if (!events.hitEnemy) return;
		for (let i = 0; i < events.hits.length; i++) {
			const hit = events.hits[i];
			if (!hit.damage) continue;
			const pop = this.pops[this.nextPop];
			this.nextPop = (this.nextPop + 1) % this.pops.length;
			pop.value = Math.min(999, Math.round(hit.damage));
			pop.critical = hit.critical;
			pop.root.position.set(hit.x, hit.y - 32);
			pop.life = 0.55;
			pop.root.visible = true;
			pop.root.scale.set(hit.critical ? 1.25 : 1);
		}
	}

	update(dt: number, atlas: ReturnType<typeof bakeShooterAtlas>, palette: ShooterPalette): void {
		for (let i = 0; i < this.brass.length; i++) {
			const shell = this.brass[i];
			if (!shell.sprite.visible) continue;
			shell.life -= dt;
			shell.sprite.visible = shell.life > 0;
			shell.sprite.x += shell.vx * dt;
			shell.sprite.y += shell.vy * dt;
			shell.vy += 360 * dt;
			shell.sprite.rotation += dt * 14;
			shell.sprite.alpha = Math.min(1, Math.max(0, shell.life * 6));
		}
		for (let i = 0; i < this.pops.length; i++) {
			const pop = this.pops[i];
			if (!pop.root.visible) continue;
			pop.life -= dt;
			pop.root.visible = pop.life > 0;
			pop.root.alpha = Math.min(1, Math.max(0, pop.life * 5));
			pop.root.y -= dt * 52;
			let value = pop.value;
			const count = value >= 100 ? 3 : value >= 10 ? 2 : 1;
			for (let j = 0; j < 3; j++) {
				const glyph = pop.digits[j];
				glyph.visible = j < count;
				if (!glyph.visible) continue;
				applyAtlasTexture(glyph, atlas.tiles[atlas.digits + (value % 10)]);
				glyph.x = ((count - 1) * 0.5 - j) * 10;
				glyph.tint = pop.critical ? palette.spawnGate : palette.reticle;
				value = Math.floor(value / 10);
			}
		}
	}
}
