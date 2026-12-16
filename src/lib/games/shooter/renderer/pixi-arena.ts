import type { Graphics } from 'pixi.js';
import { SHOOTER_WALL_THICKNESS } from '#lib/games/shooter/game/arenas.js';
import type { CoverRect, ShooterArenaDef } from '#lib/games/shooter/game/types.js';
import type { ShooterPalette } from '#lib/games/shooter/renderer/pixi-palette.js';

function drawCoverObstacle(g: Graphics, c: CoverRect, p: ShooterPalette, index: number): void {
	g.roundRect(c.x + 5, c.y + 6, c.w, c.h, 4).fill({ color: p.wallShadow, alpha: 0.48 });

	g.roundRect(c.x, c.y, c.w, c.h, 4)
		.fill({ color: p.wallFill })
		.stroke({ width: 2, color: p.wallStroke });

	g.moveTo(c.x + 3, c.y + c.h - 3)
		.lineTo(c.x + 3, c.y + 3)
		.lineTo(c.x + c.w - 3, c.y + 3)
		.stroke({ width: 1.5, color: p.wallHighlight, alpha: 0.65 });

	if (c.w >= c.h * 1.65) {
		for (let x = c.x + 16; x < c.x + c.w - 10; x += 16) {
			g.moveTo(x, c.y + 6)
				.lineTo(x, c.y + c.h - 6)
				.stroke({ width: 2, color: p.wallHighlight, alpha: 0.38 });
		}
		g.rect(c.x + 5, c.y + 5, 8, 8).fill({ color: p.wallHighlight, alpha: 0.45 });
		g.rect(c.x + c.w - 13, c.y + c.h - 13, 8, 8).fill({ color: p.wallHighlight, alpha: 0.45 });
		return;
	}

	if (c.h >= c.w * 1.5) {
		g.rect(c.x + c.w * 0.35, c.y + 6, c.w * 0.3, c.h - 12).fill({
			color: p.wallHighlight,
			alpha: 0.42
		});
		g.rect(c.x + 4, c.y + 4, c.w - 8, 7).fill({ color: p.barrelStripe, alpha: 0.72 });
		g.rect(c.x + 4, c.y + c.h - 11, c.w - 8, 7).fill({ color: p.barrelStripe, alpha: 0.72 });
		return;
	}

	const pad = 10;
	g.rect(c.x + pad, c.y + pad, c.w - pad * 2, c.h - pad * 2).stroke({
		width: 1.5,
		color: p.wallHighlight,
		alpha: 0.5
	});
	if (index % 2 === 0) {
		g.moveTo(c.x + pad, c.y + pad)
			.lineTo(c.x + c.w - pad, c.y + c.h - pad)
			.moveTo(c.x + c.w - pad, c.y + pad)
			.lineTo(c.x + pad, c.y + c.h - pad)
			.stroke({ width: 1.4, color: p.wallHighlight, alpha: 0.38 });
	}
}

export function drawArenaStatic(g: Graphics, arena: ShooterArenaDef, p: ShooterPalette): void {
	g.clear();
	g.rect(0, 0, arena.width, arena.height).fill({ color: p.floor });

	for (let ty = 0; ty < arena.height; ty += 160) {
		for (let tx = 0; tx < arena.width; tx += 160) {
			if (((tx + ty) / 160) % 2 === 0) {
				g.rect(tx, ty, Math.min(160, arena.width - tx), Math.min(160, arena.height - ty)).fill({
					color: p.floorTileAlt,
					alpha: 0.65
				});
			}
		}
	}

	for (let x = 80; x < arena.width; x += 80) g.moveTo(x, 0).lineTo(x, arena.height);
	for (let y = 80; y < arena.height; y += 80) g.moveTo(0, y).lineTo(arena.width, y);
	g.stroke({ width: 1, color: p.grid, alpha: 0.6 });

	g.rect(0, 0, arena.width, arena.height).stroke({
		width: SHOOTER_WALL_THICKNESS,
		color: p.wallStroke,
		alignment: 1
	});
	g.rect(
		SHOOTER_WALL_THICKNESS,
		SHOOTER_WALL_THICKNESS,
		arena.width - SHOOTER_WALL_THICKNESS * 2,
		arena.height - SHOOTER_WALL_THICKNESS * 2
	).stroke({ width: 1.5, color: p.wallHighlight, alpha: 0.45 });

	for (const gate of arena.enemySpawns) {
		const r = 20;
		const k = r * 0.66;
		g.moveTo(gate.x - k, gate.y - r)
			.lineTo(gate.x + k, gate.y - r)
			.lineTo(gate.x + r, gate.y - k)
			.lineTo(gate.x + r, gate.y + k)
			.lineTo(gate.x + k, gate.y + r)
			.lineTo(gate.x - k, gate.y + r)
			.lineTo(gate.x - r, gate.y + k)
			.lineTo(gate.x - r, gate.y - k)
			.closePath()
			.fill({ color: p.wallShadow, alpha: 0.55 })
			.stroke({ width: 2, color: p.spawnGate, alpha: 0.6 });
		g.moveTo(gate.x - 10, gate.y - 6)
			.lineTo(gate.x + 10, gate.y - 6)
			.moveTo(gate.x - 10, gate.y + 6)
			.lineTo(gate.x + 10, gate.y + 6)
			.stroke({ width: 2, color: p.spawnGate, alpha: 0.45 });
	}

	for (let i = 0; i < arena.covers.length; i++) {
		drawCoverObstacle(g, arena.covers[i], p, i);
	}
}
