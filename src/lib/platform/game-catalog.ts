export type GameAvailability = 'playable' | 'coming-soon';

export type GameAccentPresetId = 'crimson' | 'forest' | 'cobalt' | 'ochre' | 'indigo';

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
	readonly status: GameAvailability;
	readonly route: '/games/kerb-racing' | '/games/ping-pong' | '/games/neon-dash';
	readonly accentColor: string;
	readonly theme: GameThemeTokens;
	readonly highlights: readonly string[];
	readonly controlsSummary: string;
}

export const GAME_CATALOG: readonly GameManifest[] = [
	{
		id: 'kerb-racing',
		slug: 'kerb-racing',
		title: 'Kerb Racing',
		tagline: 'Attack braking zones, clip apex kerbs, and master 4 elevation-mapped circuits.',
		genre: '3D Sim-Cade Circuit Racer',
		status: 'playable',
		route: '/games/kerb-racing',
		accentColor: GAME_ACCENT_PRESETS.crimson.accent,
		theme: GAME_ACCENT_PRESETS.crimson,
		highlights: ['4 Biome Circuits', '3 Car Classes & Liveries', '60 Hz Deterministic Physics'],
		controlsSummary: 'WASD / Arrows · Space Drift · R Reset · Gamepad'
	},
	{
		id: 'ping-pong',
		slug: 'ping-pong',
		title: 'Ping Pong',
		genre: 'Arcade Table Tennis',
		status: 'playable',
		route: '/games/ping-pong',
		tagline: 'Curve a return down the line or challenge a friend across the same table.',
		theme: GAME_ACCENT_PRESETS.forest,
		accentColor: GAME_ACCENT_PRESETS.forest.accent,
		highlights: ['Solo or local versus', 'Classic & Overdrive', 'Touch controls'],
		controlsSummary: 'W/S or drag · Space to smash'
	},
	{
		id: 'neon-dash',
		slug: 'neon-dash',
		title: 'Neon Dash',
		genre: 'Rhythm Platformer',
		status: 'playable',
		route: '/games/neon-dash',
		tagline: 'Jump to the beat, chain bounce rings, and flip gravity in two timed stages.',
		theme: GAME_ACCENT_PRESETS.indigo,
		accentColor: GAME_ACCENT_PRESETS.indigo.accent,
		highlights: ['2 rhythm stages', 'Gravity flips', 'Stage leaderboards'],
		controlsSummary: 'Space / W / ↑ or tap to jump'
	}
];

export function getGameBySlug(slug: string): GameManifest | null {
	return GAME_CATALOG.find((game) => game.slug === slug) ?? null;
}
