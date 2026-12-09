import type { GameControlBinding } from '#lib/platform/engine/types.js';

export type GameAvailability = 'playable' | 'coming-soon';

export type GameAccentPresetId = 'crimson' | 'forest' | 'cobalt' | 'ochre' | 'indigo';

export type GameCategory = 'Racing' | 'Arcade' | 'Platformer' | 'Physics' | 'Action' | '2-Player';

export type GameInputBadge = 'Touch & Keyboard' | 'Touch Ready' | 'Desktop Keyboard';

export interface GameInputSupport {
	readonly badge: GameInputBadge;
	readonly keyboard: boolean;
	readonly touch: boolean;
	readonly gamepad: boolean;
}

export interface GameThemeTokens {
	readonly presetId: GameAccentPresetId;
	readonly accent: string;
	readonly accentHover: string;
	readonly accentTextDay: string;
	readonly accentTextNight: string;
}

/** Curated, restrained editorial accents so every game has distinct identity without neon colors. */
export const GAME_ACCENT_PRESETS: Readonly<Record<GameAccentPresetId, GameThemeTokens>> = {
	crimson: {
		presetId: 'crimson',
		accent: '#b92b27',
		accentHover: '#9f221f',
		accentTextDay: '#9f221f',
		accentTextNight: '#e05a55'
	},
	forest: {
		presetId: 'forest',
		accent: '#1f6e4a',
		accentHover: '#175539',
		accentTextDay: '#185c3d',
		accentTextNight: '#62b38a'
	},
	cobalt: {
		presetId: 'cobalt',
		accent: '#255387',
		accentHover: '#1c4069',
		accentTextDay: '#1d4675',
		accentTextNight: '#7caae0'
	},
	ochre: {
		presetId: 'ochre',
		accent: '#a95826',
		accentHover: '#8a461c',
		accentTextDay: '#8a4419',
		accentTextNight: '#db8c5a'
	},
	indigo: {
		presetId: 'indigo',
		accent: '#3f4b75',
		accentHover: '#303a5c',
		accentTextDay: '#343f66',
		accentTextNight: '#8e9cd1'
	}
};

export interface GameManifest {
	readonly id: string;
	readonly slug: string;
	readonly title: string;
	readonly tagline: string;
	readonly genre: string;
	readonly categories: readonly GameCategory[];
	readonly viewportMode: 'fill' | 'flow';
	readonly status: GameAvailability;
	readonly route: '/games/kerb-racing' | '/games/ping-pong' | '/games/neon-dash';
	readonly ogImage: string;
	readonly accentColor: string;
	readonly theme: GameThemeTokens;
	readonly inputSupport: GameInputSupport;
	readonly highlights: readonly string[];
	readonly controlsSummary: string;
	readonly controls: readonly GameControlBinding[];
}

export const GAME_CATALOG: readonly GameManifest[] = [
	{
		id: 'kerb-racing',
		slug: 'kerb-racing',
		title: 'Kerb Racing',
		tagline: 'Attack braking zones, clip apex kerbs, and master 4 elevation-mapped circuits.',
		genre: '3D Sim-Cade Circuit Racer',
		categories: ['Racing', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		route: '/games/kerb-racing',
		ogImage: '/og/kerb-racing.png',
		accentColor: GAME_ACCENT_PRESETS.crimson.accent,
		theme: GAME_ACCENT_PRESETS.crimson,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: true
		},
		highlights: ['4 Biome Circuits', '3 Car Classes & Liveries', '60 Hz Deterministic Physics'],
		controlsSummary: 'WASD / Arrows · Space Drift · R Reset · Gamepad',
		controls: [
			{ keys: ['W', 'S'], action: 'Throttle / Brake' },
			{ keys: ['A', 'D'], action: 'Steer' },
			{ keys: ['Space'], action: 'Drift / Handbrake' },
			{ keys: ['C'], action: 'Camera View' },
			{ keys: ['R'], action: 'Track Reset' }
		]
	},
	{
		id: 'ping-pong',
		slug: 'ping-pong',
		title: 'Ping Pong',
		genre: 'Arcade Table Tennis',
		categories: ['Arcade', '2-Player', 'Physics'],
		viewportMode: 'flow',
		status: 'playable',
		route: '/games/ping-pong',
		ogImage: '/og/ping-pong.png',
		tagline: 'Curve a return down the line or challenge a friend across the same table.',
		theme: GAME_ACCENT_PRESETS.forest,
		accentColor: GAME_ACCENT_PRESETS.forest.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: false
		},
		highlights: ['Solo or local versus', 'Classic & Overdrive', 'Touch controls'],
		controlsSummary: 'W/S or drag · Space to smash',
		controls: [
			{ keys: ['W', 'S'], action: 'P1 Paddle' },
			{ keys: ['↑', '↓'], action: 'P2 Paddle (Duo)' },
			{ keys: ['Space'], action: 'Power Smash' },
			{ keys: ['R'], action: 'Quick Rematch' }
		]
	},
	{
		id: 'neon-dash',
		slug: 'neon-dash',
		title: 'Neon Dash',
		genre: 'Rhythm Platformer',
		categories: ['Platformer', 'Arcade', 'Action'],
		viewportMode: 'flow',
		status: 'playable',
		route: '/games/neon-dash',
		ogImage: '/og/neon-dash.png',
		tagline: 'Jump to the beat, chain bounce rings, and flip gravity in two timed stages.',
		theme: GAME_ACCENT_PRESETS.indigo,
		accentColor: GAME_ACCENT_PRESETS.indigo.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: false
		},
		highlights: ['2 rhythm stages', 'Gravity flips', 'Stage leaderboards'],
		controlsSummary: 'Space / W / ↑ or tap to jump',
		controls: [
			{ keys: ['Space', 'W', '↑'], action: 'Jump / Hold to Chain' },
			{ keys: ['Tap'], action: 'Touch Jump' },
			{ keys: ['R'], action: 'Instant Retry' }
		]
	}
];

export function getGameBySlug(slug: string): GameManifest | null {
	return GAME_CATALOG.find((game) => game.slug === slug) ?? null;
}

export function getPlayableCatalog(): readonly GameManifest[] {
	return GAME_CATALOG.filter((game) => game.status === 'playable');
}

export function getNextPlayableGame(currentSlug: string): GameManifest | null {
	const playable = getPlayableCatalog();
	if (playable.length <= 1) return null;
	const idx = playable.findIndex((game) => game.slug === currentSlug);
	if (idx === -1) return playable[0];
	return playable[(idx + 1) % playable.length];
}

export function getRandomOtherGame(
	currentSlug: string,
	rng: () => number = Math.random
): GameManifest | null {
	const candidates = getPlayableCatalog().filter((game) => game.slug !== currentSlug);
	if (candidates.length === 0) return null;
	const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * candidates.length);
	return candidates[idx];
}
