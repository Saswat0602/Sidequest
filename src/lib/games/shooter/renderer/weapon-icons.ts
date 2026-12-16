import type { WeaponId } from '#lib/games/shooter/game/types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
	tag: K,
	attrs: Readonly<Record<string, string>>
): SVGElementTagNameMap[K] {
	const el = document.createElementNS(SVG_NS, tag);
	for (const [k, v] of Object.entries(attrs)) {
		el.setAttribute(k, v);
	}
	return el;
}

/** Builds a crisp monochrome SVG silhouette representing the given firearm class. */
export function createWeaponIconSvg(id: WeaponId, className = 'h-3.5 w-7 shrink-0'): SVGSVGElement {
	const svg = svgEl('svg', {
		viewBox: '0 0 36 16',
		fill: 'currentColor',
		'aria-hidden': 'true'
	});
	svg.setAttribute('class', className);

	if (id === 'pistol') {
		svg.append(
			svgEl('path', {
				d: 'M7 4h18v3.5H15.5l-1.5 5.5H9.5l1.3-5.5H7V4Zm18 1h4v2h-4V5Z'
			})
		);
		return svg;
	}

	if (id === 'smg') {
		svg.append(
			svgEl('path', {
				d: 'M3 5h5v2.5H3V5Zm5-1.5h15v4H18l1.2 5.5H16l-1-5.5h-2.5l-1.2 4.5H8.5l1-4.5H8v-4Zm15 1.5h9v2h-9V5Z'
			})
		);
		return svg;
	}

	if (id === 'shotgun') {
		svg.append(
			svgEl('path', {
				d: 'M2 7.5 7.5 5.5H16v2.2h16V5.5H16v1H7.5L2 9.5v-2Zm16 1h10v2H18v-2Zm-9.5-1 3.5 1-1.5 3.5H7.2L8.5 7.5Z'
			})
		);
		return svg;
	}

	// railgun: split twin electromagnetic accelerator rails + power cell
	svg.append(
		svgEl('path', {
			d: 'M2 5h10v6H8.5l-1-2.5H2V5Zm10-1.5h22v2H12v-2Zm0 7h22v2H12v-2Zm3-4h13v3H15v-3Z'
		})
	);
	return svg;
}
