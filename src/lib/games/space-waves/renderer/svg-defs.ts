import { SW_ARROWS_SVG } from '#lib/games/space-waves/renderer/assets/arrows-svg.js';
import { SW_HAZARDS_SVG } from '#lib/games/space-waves/renderer/assets/hazards-svg.js';
import { SW_UI_SVG } from '#lib/games/space-waves/renderer/assets/ui-svg.js';

/**
 * Combined CSP-safe SVG registry for Space Waves (zero `<filter>`, zero `<text>`,
 * zero external font references, unique `sw-` gradient IDs).
 */
export const SW_SVG_DEFS = {
	...SW_ARROWS_SVG,
	...SW_HAZARDS_SVG,
	...SW_UI_SVG
} as const;

export type SwSpriteKey = keyof typeof SW_SVG_DEFS;
export type SwArrowSpriteKey = keyof typeof SW_ARROWS_SVG;
export type SwHazardSpriteKey = keyof typeof SW_HAZARDS_SVG;
export type SwUiSpriteKey = keyof typeof SW_UI_SVG;

/** Sprite keys rasterized into the PixiJS v8 gameplay atlas at boot. */
export const SW_GAMEPLAY_SPRITE_KEYS: readonly SwSpriteKey[] = [
	...(Object.keys(SW_ARROWS_SVG) as SwArrowSpriteKey[]),
	...(Object.keys(SW_HAZARDS_SVG) as SwHazardSpriteKey[])
];

const DATA_URI_CACHE = new Map<SwSpriteKey, string>();

/** Returns a cached UTF-8 data URI for rasterizing or embedding an icon cleanly. */
export function createSwSpriteDataUri(key: SwSpriteKey): string {
	const cached = DATA_URI_CACHE.get(key);
	if (cached !== undefined) return cached;
	const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SW_SVG_DEFS[key])}`;
	DATA_URI_CACHE.set(key, encoded);
	return encoded;
}
