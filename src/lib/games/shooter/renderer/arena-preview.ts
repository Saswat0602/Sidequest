import type { ShooterArenaDef } from '#lib/games/shooter/game/types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Creates a compact inline SVG tactical minimap preview of an arena's cover blocks and props. */
export function createArenaPreviewSvg(
	arena: ShooterArenaDef,
	className = 'h-12 w-18 shrink-0'
): SVGSVGElement {
	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('viewBox', `0 0 ${arena.width} ${arena.height}`);
	svg.setAttribute('aria-hidden', 'true');
	svg.setAttribute('class', className);

	const bg = document.createElementNS(SVG_NS, 'rect');
	bg.setAttribute('x', '0');
	bg.setAttribute('y', '0');
	bg.setAttribute('width', String(arena.width));
	bg.setAttribute('height', String(arena.height));
	bg.setAttribute('rx', '36');
	bg.setAttribute('fill', 'currentColor');
	bg.setAttribute('fill-opacity', '0.07');
	bg.setAttribute('stroke', 'currentColor');
	bg.setAttribute('stroke-opacity', '0.28');
	bg.setAttribute('stroke-width', '28');
	svg.appendChild(bg);

	for (const cover of arena.covers) {
		const rect = document.createElementNS(SVG_NS, 'rect');
		rect.setAttribute('x', String(cover.x));
		rect.setAttribute('y', String(cover.y));
		rect.setAttribute('width', String(cover.w));
		rect.setAttribute('height', String(cover.h));
		rect.setAttribute('rx', '8');
		rect.setAttribute('fill', 'currentColor');
		rect.setAttribute('fill-opacity', '0.52');
		svg.appendChild(rect);
	}

	for (let i = 0; i < arena.barrels.length; i++) {
		const barrel = arena.barrels[i];
		const dot = document.createElementNS(SVG_NS, 'circle');
		dot.setAttribute('cx', String(barrel.x));
		dot.setAttribute('cy', String(barrel.y));
		dot.setAttribute('r', '26');
		dot.setAttribute('fill', i === 1 ? '#5aa9d6' : i === 3 ? '#7dd3fc' : '#c9534c');
		svg.appendChild(dot);
	}

	return svg;
}
