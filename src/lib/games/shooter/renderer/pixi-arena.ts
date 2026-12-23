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

function drawMarkings(g: Graphics, arena: ShooterArenaDef, p: ShooterPalette): void {
	const line = { width: 3, color: p.spawnGate, alpha: 0.32 };
	switch (arena.id) {
		case 'reactor':
			for (const radius of [118, 258, 270]) g.circle(600, 400, radius).stroke(line);
			for (let i = 0; i < 24; i++) {
				const a = (i * Math.PI) / 12;
				g.moveTo(600 + Math.cos(a) * 258, 400 + Math.sin(a) * 258)
					.lineTo(600 + Math.cos(a) * 270, 400 + Math.sin(a) * 270)
					.stroke(line);
			}
			break;
		case 'courtyard':
			for (const inset of [0, 10])
				g.rect(222 + inset, 198 + inset, 756 - inset * 2, 404 - inset * 2).stroke(line);
			g.poly([600, 308, 692, 400, 600, 492, 508, 400]).stroke(line);
			break;
		case 'warehouse':
			for (let x = 80; x < 1120; x += 64)
				g.rect(x, 398, 32, 4).fill({ color: p.wallHighlight, alpha: 0.3 });
			break;
		case 'foundry':
			for (const x of [300, 900]) g.moveTo(x, 60).lineTo(x, 740).stroke(line);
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

	drawMarkings(g, arena, p);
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
		const c = arena.covers[i];
		drawCoverObstacle(g, c, p, i);
		if (c.w !== c.h) continue;
		if (arena.id === 'reactor') {
			g.circle(c.x + c.w / 2, c.y + c.h / 2, 28)
				.fill(p.wallShadow)
				.stroke({ width: 4, color: p.barrelStripe });
		} else {
			g.rect(c.x + 17, c.y + 17, 34, 34)
				.fill(p.wallFill)
				.stroke({ width: 3, color: p.wallHighlight });
		}
	}
}
