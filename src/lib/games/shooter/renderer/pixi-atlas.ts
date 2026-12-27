import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Container, Graphics, Rectangle, Texture, type Renderer, type Sprite } from 'pixi.js';
import type { EnemyKind, WeaponId } from '#lib/games/shooter/game/types.js';
import { ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';
import {
	drawBarrelEntity,
	drawEnemyActor,
	drawExplosionFill,
	drawPickupEntity,
	drawPlayerBody,
	drawProjectileBolt,
	drawReticle
} from '#lib/games/shooter/renderer/pixi-entities.js';
import type { ShooterPalette } from '#lib/games/shooter/renderer/pixi-palette.js';

const TILE_SIZE = 72;
const DIGITS = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
function drawDigit(g: Graphics, mask: number): void {
	const segments = [
		[-3, -6, 6, 2],
		[2, -5, 2, 5],
		[2, 0, 2, 5],
		[-3, 4, 6, 2],
		[-4, 0, 2, 5],
		[-4, -5, 2, 5],
		[-3, -1, 6, 2]
	];
	for (let i = 0; i < segments.length; i++) {
		if (!(mask & (1 << i))) continue;
		const [x, y, w, h] = segments[i];
		g.rect(x, y, w, h).fill(0xffffff);
	}
}
const ATLAS_COLUMNS = 8;
export const RELOAD_STEPS = 24;
const PLAYER_PROJECTILE_OFFSET = 0x1000000;

export function projectileTextureKey(fromPlayer: boolean, color: number): number {
	return color + (fromPlayer ? PLAYER_PROJECTILE_OFFSET : 0);
}

export function applyAtlasTexture(sprite: Sprite, texture: Texture): void {
	if (sprite.texture === texture) return;
	sprite.texture = texture;
	sprite.anchor.set(texture.defaultAnchor?.x ?? 0.5, texture.defaultAnchor?.y ?? 0.5);
}

export function bakeShooterAtlas(renderer: Renderer, palette: ShooterPalette) {
	const target = new Container();
	const frames: { frame: Rectangle; anchor: { x: number; y: number } }[] = [];
	const drawTile = (draw: (graphics: Graphics) => void): number => {
		const index = frames.length;
		const x = (index % ATLAS_COLUMNS) * TILE_SIZE + TILE_SIZE * 0.5;
		const y = Math.floor(index / ATLAS_COLUMNS) * TILE_SIZE + TILE_SIZE * 0.5;
		const graphics = new Graphics();
		target.addChild(graphics);
		draw(graphics);
		const bounds = graphics.getLocalBounds();
		const left = Math.floor(bounds.minX) - 1;
		const top = Math.floor(bounds.minY) - 1;
		const width = Math.ceil(bounds.maxX) + 1 - left;
		const height = Math.ceil(bounds.maxY) + 1 - top;
		graphics.position.set(x, y);
		frames.push({
			frame: new Rectangle(x + left, y + top, width, height),
			anchor: { x: -left / width, y: -top / height }
		});
		return index;
	};
	const drawEnemies = (kind: EnemyKind): number => {
		const radius = ENEMY_SPECS[kind].radius;
		const first = drawTile((g) => drawEnemyActor(g, { kind, radius, hitFlash: 0 }, 0, 0, palette));
		drawTile((g) => drawEnemyActor(g, { kind, radius, hitFlash: 1 }, 0, 0, palette));
		return first;
	};
	const drawPlayer = (activeWeapon: WeaponId): number => {
		const first = frames.length;
		for (let hit = 0; hit <= 1; hit += 1) {
			for (let ready = 0; ready <= 1; ready += 1) {
				drawTile((g) =>
					drawPlayerBody(g, { activeWeapon, hurtFlash: hit, rollCooldownRatio: ready }, palette)
				);
			}
		}
		return first;
	};

	try {
		const enemies = {
			rusher: drawEnemies('rusher'),
			trooper: drawEnemies('trooper'),
			sniper: drawEnemies('sniper'),
			bruiser: drawEnemies('bruiser'),
			shielder: drawEnemies('shielder'),
			bomber: drawEnemies('bomber'),
			juggernaut: drawEnemies('juggernaut')
		};
		const player: Record<WeaponId, number> = {
			pistol: drawPlayer('pistol'),
			smg: drawPlayer('smg'),
			shotgun: drawPlayer('shotgun'),
			railgun: drawPlayer('railgun'),
			rifle: drawPlayer('rifle'),
			flamer: drawPlayer('flamer'),
			minigun: drawPlayer('minigun'),
			plasma: drawPlayer('plasma')
		};
		const pickups = {
			medkit: drawTile((g) =>
				drawPickupEntity(g, { active: true, kind: 'medkit', x: 0, y: 0, pulsePhase: 0 }, palette)
			),
			ammo: drawTile((g) =>
				drawPickupEntity(g, { active: true, kind: 'ammo', x: 0, y: 0, pulsePhase: 0 }, palette)
			)
		};
		const drawBarrelPair = (kind: 'fuel' | 'cryo' | 'shock'): number => {
			const first = drawTile((g) =>
				drawBarrelEntity(g, { active: true, kind, x: 0, y: 0, hpRatio: 1, fuseFlash: 0 }, palette)
			);
			drawTile((g) =>
				drawBarrelEntity(g, { active: true, kind, x: 0, y: 0, hpRatio: 1, fuseFlash: 1 }, palette)
			);
			return first;
		};
		const barrels = {
			fuel: drawBarrelPair('fuel'),
			cryo: drawBarrelPair('cryo'),
			shock: drawBarrelPair('shock')
		};
		const grenade = drawTile((g) => {
			g.circle(0, 0, 7)
				.fill({ color: 0x3b4d3f })
				.stroke({ width: 1.8, color: palette.playerStroke });
			g.rect(-3, -9, 6, 4).fill({ color: 0x1f2421 });
			g.circle(0, 0, 2.5).fill({ color: 0xe05a55 });
		});
		const projectiles = new Map<number, number>();
		for (const [fromPlayer, radius, colorHex] of [
			[true, 4.2, 0xf5c948],
			[true, 4.2, 0x94adc2],
			[true, 3.8, 0xe05a55],
			[true, 4.2, 0x63b3ed],
			[true, 4.8, 0xf97316],
			[true, 4.2, 0xeab308],
			[true, 6.2, 0xc084fc],
			[false, 5.2, 0xe05a55],
			[false, 4.4, 0xf59e0b]
		] as const) {
			const tile = drawTile((g) =>
				drawProjectileBolt(g, { fromPlayer, radius, colorHex, vx: 1, vy: 0 }, 0, 0)
			);
			projectiles.set(projectileTextureKey(fromPlayer, colorHex), tile);
		}
		const warningRing = drawTile((g) => g.circle(0, 0, 30).stroke({ width: 1.6, color: 0xffffff }));
		const digits = frames.length;
		for (const mask of DIGITS) drawTile((g) => drawDigit(g, mask));
		const explosion = drawTile(drawExplosionFill);
		const scorch = drawTile((g) => {
			g.circle(0, 0, 22).fill({ color: 0x1e1d1a, alpha: 0.2 });
			g.ellipse(-6, -4, 15, 11).fill({ color: 0x151412, alpha: 0.28 });
			g.ellipse(8, 5, 13, 10).fill({ color: 0x151412, alpha: 0.25 });
			g.ellipse(5, -8, 10, 8).fill({ color: 0x191815, alpha: 0.22 });
			g.ellipse(-8, 7, 11, 8).fill({ color: 0x191815, alpha: 0.2 });
			g.circle(0, 0, 10).fill({ color: 0x0b0b0a, alpha: 0.38 });
			g.circle(0, 0, 17).stroke({ width: 1.2, color: 0x2c2924, alpha: 0.18 });
		});
		const splatter = drawTile((g) => {
			g.ellipse(0, 0, 11, 7).fill({ color: 0xffffff, alpha: 0.34 });
			g.circle(11, -3, 3.2).fill({ color: 0xffffff, alpha: 0.3 });
			g.circle(8, 6, 2.4).fill({ color: 0xffffff, alpha: 0.28 });
			g.circle(-9, 2, 2.2).fill({ color: 0xffffff, alpha: 0.26 });
		});
		const casing = drawTile((g) => {
			g.roundRect(-3.5, -1.5, 7, 3, 0.8).fill({ color: 0xc68a3c, alpha: 0.72 });
			g.rect(1.5, -1.5, 2, 3).fill({ color: 0x8d5e21, alpha: 0.8 });
		});
		const reticle = drawTile((g) => drawReticle(g, palette));
		const reload = frames.length;
		for (let step = 1; step <= RELOAD_STEPS; step += 1) {
			drawTile((g) =>
				g
					.arc(0, 0, 24, -Math.PI / 2, (Math.PI * 2 * step) / RELOAD_STEPS - Math.PI / 2)
					.stroke({ width: 2.6, color: 0xe8a44a })
			);
		}
		const atlas = renderer.generateTexture({
			target,
			frame: new Rectangle(
				0,
				0,
				ATLAS_COLUMNS * TILE_SIZE,
				Math.ceil(frames.length / ATLAS_COLUMNS) * TILE_SIZE
			),
			resolution: 1.5,
			antialias: true
		});
		trackTexture(atlas.source);
		const tiles = frames.map(
			({ frame, anchor }) => new Texture({ source: atlas.source, frame, defaultAnchor: anchor })
		);
		return {
			enemies,
			player,
			pickups,
			barrels,
			grenade,
			projectiles,
			digits,
			warningRing,
			explosion,
			scorch,
			splatter,
			casing,
			reticle,
			reload,
			tiles,
			destroy() {
				for (const tile of tiles) tile.destroy();
				atlas.destroy(true);
			}
		};
	} finally {
		target.destroy({ children: true, context: true });
	}
}
