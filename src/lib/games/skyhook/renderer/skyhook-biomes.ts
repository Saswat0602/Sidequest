import type { Graphics } from 'pixi.js';
import type { SkyhookBiomeId, SkyhookCourseDefinition } from '#lib/games/skyhook/game/courses.js';

export interface SkyhookPalette {
	readonly background: number;
	readonly grid: number;
	readonly horizon: number;
	readonly anchorFill: number;
	readonly anchorStroke: number;
	readonly boost: number;
	readonly pad: number;
	readonly hazard: number;
	readonly finish: number;
	readonly pod: number;
	readonly podRim: number;
	readonly rope: number;
	readonly reticle: number;
	readonly updraft: number;
	readonly brokenAnchor: number;
	readonly gravityLow: number;
	readonly gravityHigh: number;
	readonly relic: number;
	readonly turboAnchor: number;
}

const DAY_BASE: SkyhookPalette = {
	background: 0xf5f5f2,
	grid: 0xdcdcd6,
	horizon: 0xd4d6ce,
	anchorFill: 0xffffff,
	anchorStroke: 0x141413,
	boost: 0x1f6e4a,
	pad: 0x255387,
	hazard: 0xb92b27,
	finish: 0xa95826,
	pod: 0xa95826,
	podRim: 0x141413,
	rope: 0x141413,
	reticle: 0xa95826,
	updraft: 0x1f6e4a,
	brokenAnchor: 0x9b9b93,
	gravityLow: 0x3f4b75,
	gravityHigh: 0x8b4528,
	relic: 0xb57c1f,
	turboAnchor: 0x1f6e4a
};

const NIGHT_BASE: SkyhookPalette = {
	background: 0x121211,
	grid: 0x262622,
	horizon: 0x232420,
	anchorFill: 0x1e1e1b,
	anchorStroke: 0xf4f4f1,
	boost: 0x62b38a,
	pad: 0x7caae0,
	hazard: 0xe05a55,
	finish: 0xdb8c5a,
	pod: 0xdb8c5a,
	podRim: 0xf4f4f1,
	rope: 0xf4f4f1,
	reticle: 0xdb8c5a,
	updraft: 0x62b38a,
	brokenAnchor: 0x575753,
	gravityLow: 0x8ea0d6,
	gravityHigh: 0xd1885e,
	relic: 0xe0b454,
	turboAnchor: 0x62b38a
};

const BIOME_TINTS: Readonly<
	Record<
		SkyhookBiomeId,
		{
			readonly dayBg: number;
			readonly dayGrid: number;
			readonly dayHorizon: number;
			readonly nightBg: number;
			readonly nightGrid: number;
			readonly nightHorizon: number;
		}
	>
> = {
	meadow: {
		dayBg: 0xf4f5f0,
		dayGrid: 0xd9ddd2,
		dayHorizon: 0xcbd2c2,
		nightBg: 0x121311,
		nightGrid: 0x242822,
		nightHorizon: 0x1f251d
	},
	viaduct: {
		dayBg: 0xf3f1ec,
		dayGrid: 0xd8d3ca,
		dayHorizon: 0xcac3b7,
		nightBg: 0x131211,
		nightGrid: 0x292622,
		nightHorizon: 0x25211c
	},
	alpine: {
		dayBg: 0xf1f4f6,
		dayGrid: 0xd3dbe1,
		dayHorizon: 0xc3cdd5,
		nightBg: 0x111315,
		nightGrid: 0x23292f,
		nightHorizon: 0x1e252c
	},
	canyon: {
		dayBg: 0xf6f1eb,
		dayGrid: 0xded3c6,
		dayHorizon: 0xd0bfb0,
		nightBg: 0x141210,
		nightGrid: 0x2b2520,
		nightHorizon: 0x261f19
	},
	foundry: {
		dayBg: 0xf1f1ee,
		dayGrid: 0xd4d3cd,
		dayHorizon: 0xc1bfb7,
		nightBg: 0x121211,
		nightGrid: 0x292724,
		nightHorizon: 0x24221e
	},
	spire: {
		dayBg: 0xf2f2f5,
		dayGrid: 0xd5d7e0,
		dayHorizon: 0xc2c6d4,
		nightBg: 0x121216,
		nightGrid: 0x262630,
		nightHorizon: 0x20212b
	},
	storm: {
		dayBg: 0xebeff2,
		dayGrid: 0xcbd3d9,
		dayHorizon: 0xb7c2cb,
		nightBg: 0x101316,
		nightGrid: 0x222930,
		nightHorizon: 0x1a2128
	},
	glacier: {
		dayBg: 0xedf4f6,
		dayGrid: 0xcbdce1,
		dayHorizon: 0xb7cfd7,
		nightBg: 0x0f1416,
		nightGrid: 0x202d32,
		nightHorizon: 0x18252a
	},
	orbital: {
		dayBg: 0xf0f1f4,
		dayGrid: 0xd2d5dd,
		dayHorizon: 0xbec2ce,
		nightBg: 0x111214,
		nightGrid: 0x25272e,
		nightHorizon: 0x1c1f27
	}
};

export function getSkyhookBiomePalette(biome: SkyhookBiomeId, isNight: boolean): SkyhookPalette {
	const t = BIOME_TINTS[biome];
	if (isNight) {
		return {
			...NIGHT_BASE,
			background: t.nightBg,
			grid: t.nightGrid,
			horizon: t.nightHorizon
		};
	}
	return {
		...DAY_BASE,
		background: t.dayBg,
		grid: t.dayGrid,
		horizon: t.dayHorizon
	};
}

export function drawBiomeBackdrop(
	g: Graphics,
	course: SkyhookCourseDefinition,
	palette: SkyhookPalette,
	ppm: number
): void {
	g.clear();
	const minX = -12 * ppm;
	const maxX = (course.finishX + 38) * ppm;
	const floorY = course.floorY * ppm;
	const ceilY = course.ceilingY * ppm;
	const c = palette.horizon;

	switch (course.biome) {
		case 'meadow': {
			for (let x = minX; x < maxX; x += 260) {
				g.circle(x + 110, floorY + 28, 175).fill({ color: c, alpha: 0.35 });
				g.rect(x + 42, floorY - 110, 14, 110).fill({ color: c, alpha: 0.48 });
				g.moveTo(x + 49, floorY - 102)
					.lineTo(x + 12, floorY - 138)
					.lineTo(x + 86, floorY - 68)
					.stroke({ width: 2, color: c, alpha: 0.5 });
			}
			break;
		}
		case 'viaduct': {
			for (let x = minX; x < maxX; x += 180) {
				g.rect(x, floorY - 160, 26, 160).fill({ color: c, alpha: 0.42 });
				g.arc(x + 103, floorY - 96, 77, Math.PI, 0).stroke({
					width: 14,
					color: c,
					alpha: 0.34
				});
			}
			break;
		}
		case 'alpine':
		case 'glacier': {
			for (let x = minX; x < maxX; x += 240) {
				const peak = course.biome === 'glacier' ? 240 : 210;
				g.poly([x, floorY, x + 120, floorY - peak, x + 260, floorY]).fill({
					color: c,
					alpha: course.biome === 'glacier' ? 0.44 : 0.36
				});
			}
			break;
		}
		case 'canyon': {
			for (let x = minX; x < maxX; x += 280) {
				g.poly([
					x,
					floorY,
					x + 36,
					floorY - 170,
					x + 150,
					floorY - 170,
					x + 186,
					floorY - 90,
					x + 250,
					floorY - 90,
					x + 276,
					floorY
				]).fill({ color: c, alpha: 0.4 });
			}
			break;
		}
		case 'foundry': {
			for (let x = minX; x < maxX; x += 220) {
				g.rect(x, ceilY, 16, floorY - ceilY).fill({ color: c, alpha: 0.25 });
				g.moveTo(x + 8, ceilY + 20)
					.lineTo(x + 220, floorY - 40)
					.stroke({ width: 2, color: c, alpha: 0.26 });
			}
			break;
		}
		case 'spire': {
			for (let x = minX; x < maxX; x += 210) {
				g.poly([x + 30, floorY, x + 56, ceilY + 90, x + 82, floorY]).fill({
					color: c,
					alpha: 0.3
				});
			}
			break;
		}
		case 'storm': {
			for (let x = minX; x < maxX; x += 260) {
				g.roundRect(x, ceilY + 24, 190, 42, 20).fill({ color: c, alpha: 0.45 });
				g.moveTo(x + 90, ceilY + 66)
					.lineTo(x + 48, floorY - 60)
					.stroke({ width: 1.5, color: c, alpha: 0.28 });
			}
			break;
		}
		case 'orbital': {
			for (let x = minX; x < maxX; x += 260) {
				g.circle(x + 130, (ceilY + floorY) * 0.5, 110).stroke({
					width: 2.5,
					color: c,
					alpha: 0.34
				});
				g.rect(x + 124, ceilY, 12, floorY - ceilY).fill({ color: c, alpha: 0.2 });
			}
			break;
		}
	}
}
