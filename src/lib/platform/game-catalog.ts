import type { GameControlBinding } from '#lib/platform/engine/types.js';

export type GameAvailability = 'playable' | 'coming-soon';

export type GameAccentPresetId =
	'crimson' | 'forest' | 'cobalt' | 'ochre' | 'indigo' | 'gunmetal' | 'teal';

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
	},
	gunmetal: {
		presetId: 'gunmetal',
		accent: '#3b4d5e',
		accentHover: '#2d3c4a',
		accentTextDay: '#2d3c4a',
		accentTextNight: '#94adc2'
	},
	teal: {
		presetId: 'teal',
		accent: '#136f75',
		accentHover: '#0f595e',
		accentTextDay: '#0f595e',
		accentTextNight: '#68c3c9'
	}
};

export type GameEngineKind = 'three' | 'canvas2d' | 'svelte' | 'pixi' | 'pixi-rapier2d';

export interface GameLeaderboardOption {
	readonly id: string;
	readonly label: string;
}

export interface GameLeaderboardMetaColumn {
	readonly key: string;
	readonly label: string;
	readonly fallback: string;
}

export interface GameLeaderboardSpec {
	readonly tabTestId?: string;
	readonly tabLabel?: string;
	readonly tableLabel: string;
	readonly primaryOptions: readonly GameLeaderboardOption[];
	readonly secondaryOptions?: readonly GameLeaderboardOption[];
	readonly playerColumnLabel: string;
	readonly scoreColumnLabel: string;
	readonly swatchMetaKey?: string;
	readonly swatchFallback?: string;
	readonly metaColumns?: readonly GameLeaderboardMetaColumn[];
	readonly emptyText: string;
}

export interface GameManifest {
	readonly id: string;
	readonly slug: string;
	readonly title: string;
	readonly version: string;
	readonly engine: GameEngineKind;
	readonly enabled: boolean;
	readonly tagline: string;
	readonly genre: string;
	readonly categories: readonly GameCategory[];
	readonly viewportMode: 'fill' | 'flow';
	readonly status: GameAvailability;
	readonly route: `/games/${string}`;
	readonly thumbnailSrc: string;
	readonly ogImage: string;
	readonly audioPack?: string;
	readonly accentColor: string;
	readonly theme: GameThemeTokens;
	readonly inputSupport: GameInputSupport;
	readonly highlights: readonly string[];
	readonly controlsSummary: string;
	readonly controls: readonly GameControlBinding[];
	readonly leaderboard?: GameLeaderboardSpec;
}

export const GAME_CATALOG: readonly GameManifest[] = [
	{
		id: 'kerb-racing',
		slug: 'kerb-racing',
		title: 'Kerb Racing',
		version: '2.0.0',
		engine: 'three',
		enabled: true,
		tagline: 'Attack braking zones, manage tyre heat, and master 6 forward & reverse circuits.',
		genre: '3D Sim-Cade Circuit Racer',
		categories: ['Racing', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		route: '/games/kerb-racing',
		thumbnailSrc: '/thumbnails/kerb-racing.svg',
		ogImage: '/og/kerb-racing.png',
		accentColor: GAME_ACCENT_PRESETS.crimson.accent,
		theme: GAME_ACCENT_PRESETS.crimson,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: true
		},
		highlights: [
			'6 Forward & Reverse Circuits',
			'3 Distinct Chassis & Manual Shift',
			'DRS Zones, Racing Line & 12-Car Grids'
		],
		controlsSummary: 'WASD / Arrows · Q/E Shift · Space Drift · R Reset · Gamepad',
		controls: [
			{ keys: ['W', 'S'], action: 'Throttle / Brake' },
			{ keys: ['A', 'D'], action: 'Steer' },
			{ keys: ['Q', 'E'], action: 'Manual Shift' },
			{ keys: ['Space'], action: 'Drift / Handbrake' },
			{ keys: ['C'], action: 'Camera View' },
			{ keys: ['R'], action: 'Track Reset' }
		],
		leaderboard: {
			tabTestId: 'board-tab-kerb',
			tableLabel: 'Kerb Racing track rankings',
			primaryOptions: [
				{ id: 'club-circuit', label: 'Club Circuit' },
				{ id: 'azure-bay', label: 'Azure Bay' },
				{ id: 'stelvio-park', label: 'Stelvio Park' },
				{ id: 'kerbstone-gp', label: 'Kerbstone GP' },
				{ id: 'monza-straights', label: 'Monza Straights' },
				{ id: 'suzuka-esses', label: 'Suzuka Esses' }
			],
			secondaryOptions: [
				{ id: 'race', label: 'Grand Prix' },
				{ id: 'time-trial', label: 'Time Trial' }
			],
			playerColumnLabel: 'Driver',
			scoreColumnLabel: 'Best Lap',
			swatchMetaKey: 'liveryHex',
			swatchFallback: '#b92b27',
			metaColumns: [
				{ key: 'carId', label: 'Car', fallback: 'gt3' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No records yet for this circuit and mode.'
		}
	},
	{
		id: 'ping-pong',
		slug: 'ping-pong',
		title: 'Ping Pong',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: 'Arcade Table Tennis',
		categories: ['Arcade', '2-Player', 'Physics'],
		viewportMode: 'flow',
		status: 'playable',
		route: '/games/ping-pong',
		thumbnailSrc: '/thumbnails/ping-pong.svg',
		ogImage: '/og/ping-pong.png',
		audioPack: 'pingpong',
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
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: 'Rhythm Platformer',
		categories: ['Platformer', 'Arcade', 'Action'],
		viewportMode: 'flow',
		status: 'playable',
		route: '/games/neon-dash',
		thumbnailSrc: '/thumbnails/neon-dash.svg',
		ogImage: '/og/neon-dash.png',
		audioPack: 'neon-dash',
		tagline: 'Jump to the beat, chain bounce rings, and flip gravity across six timed stages.',
		theme: GAME_ACCENT_PRESETS.indigo,
		accentColor: GAME_ACCENT_PRESETS.indigo.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: false
		},
		highlights: ['6 rhythm stages', 'Gravity flips', 'Stage leaderboards'],
		controlsSummary: 'Space / W / ↑ or tap to jump',
		controls: [
			{ keys: ['Space', 'W', '↑'], action: 'Jump / Hold to Chain' },
			{ keys: ['Tap'], action: 'Touch Jump' },
			{ keys: ['R'], action: 'Instant Retry' }
		],
		leaderboard: {
			tabTestId: 'board-tab-neon-dash',
			tableLabel: 'Stage completion rankings',
			primaryOptions: [
				{ id: 'neon-pulse', label: 'Neon Pulse' },
				{ id: 'gravity-shift', label: 'Gravity Shift' },
				{ id: 'pulse-step', label: 'Pulse Step' },
				{ id: 'phase-shift', label: 'Phase Shift' },
				{ id: 'iron-tempo', label: 'Iron Tempo' },
				{ id: 'hyper-grid', label: 'Hyper Grid' }
			],
			playerColumnLabel: 'Player',
			scoreColumnLabel: 'Best completion',
			emptyText: 'No records for this stage yet.'
		}
	},
	{
		id: 'skyhook',
		slug: 'skyhook',
		title: 'Skyhook',
		version: '1.0.0',
		engine: 'pixi-rapier2d',
		enabled: true,
		genre: 'Pendulum Grapple Arcade',
		categories: ['Physics', 'Action', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		route: '/games/skyhook',
		thumbnailSrc: '/thumbnails/skyhook.svg',
		ogImage: '/og/skyhook.png',
		audioPack: 'skyhook',
		tagline: 'Swing between aerial pylons, slingshot through boost rings, and beat the par clock.',
		theme: GAME_ACCENT_PRESETS.ochre,
		accentColor: GAME_ACCENT_PRESETS.ochre.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: false
		},
		highlights: ['Rapier2D rope physics', '3 timed courses', 'One-tap momentum'],
		controlsSummary: 'Hold Space / W / ↑ or Tap & Hold to grapple',
		controls: [
			{ keys: ['Space', 'W', '↑'], action: 'Hold to Grapple' },
			{ keys: ['Tap & Hold'], action: 'Touch Grapple' },
			{ keys: ['R'], action: 'Quick Restart' }
		],
		leaderboard: {
			tabTestId: 'board-tab-skyhook',
			tableLabel: 'Skyhook fastest course clears',
			primaryOptions: [
				{ id: 'windmill-span', label: 'Windmill Span' },
				{ id: 'clockwork-viaduct', label: 'Clockwork Viaduct' },
				{ id: 'summit-relay', label: 'Summit Relay' }
			],
			playerColumnLabel: 'Runner',
			scoreColumnLabel: 'Best time',
			metaColumns: [{ key: 'medal', label: 'Medal', fallback: 'none' }],
			emptyText: 'No course clears recorded yet.'
		}
	},
	{
		id: 'pacman',
		slug: 'pacman',
		title: 'Pac-Man',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: '1980 Maze Arcade',
		categories: ['Arcade', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		route: '/games/pacman',
		thumbnailSrc: '/thumbnails/pacman.svg',
		ogImage: '/og/pacman.png',
		audioPack: 'pacman',
		tagline: 'Outsmart Blinky, Pinky, Inky, and Clyde across the canonical 28×31 maze.',
		theme: GAME_ACCENT_PRESETS.cobalt,
		accentColor: GAME_ACCENT_PRESETS.cobalt.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: true
		},
		highlights: [
			'Authentic 1980 Ghost AI',
			'Live AI Target Visualizer',
			'60 Hz Deterministic Loop'
		],
		controlsSummary: 'WASD / Arrows / Swipe / D-Pad · T AI Debug · P Pause',
		controls: [
			{ keys: ['W', 'A', 'S', 'D'], action: 'Move & Corner Buffer' },
			{ keys: ['↑', '←', '↓', '→'], action: 'Alternate Steer' },
			{ keys: ['T'], action: 'Toggle AI Telemetry' },
			{ keys: ['P'], action: 'Pause / Resume' },
			{ keys: ['R'], action: 'Restart Run' }
		],
		leaderboard: {
			tabTestId: 'board-tab-pacman',
			tableLabel: 'Pac-Man 1980 Classic high scores',
			primaryOptions: [{ id: 'classic', label: '1980 Classic' }],
			playerColumnLabel: 'Player',
			scoreColumnLabel: 'High Score',
			metaColumns: [
				{ key: 'level', label: 'Level', fallback: '1' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No arcade high scores posted yet.'
		}
	},
	{
		id: 'shooter',
		slug: 'shooter',
		title: 'Shooter',
		version: '1.0.0',
		engine: 'pixi',
		enabled: true,
		genre: 'Top-Down Tactical Arena',
		categories: ['Action', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		route: '/games/shooter',
		thumbnailSrc: '/thumbnails/shooter.svg',
		ogImage: '/og/shooter.png',
		audioPack: 'shooter',
		tagline:
			'Switch between 4 weapons, dodge-roll fire, trigger explosive barrels, and clear waves.',
		theme: GAME_ACCENT_PRESETS.gunmetal,
		accentColor: GAME_ACCENT_PRESETS.gunmetal.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: true
		},
		highlights: ['4 tactical weapons', 'Explosive barrel chains', 'Dual-stick touch & gamepad'],
		controlsSummary: 'WASD Move · Mouse Aim/Fire · E Reload · Space Dodge Roll · 1-4 Swap',
		controls: [
			{ keys: ['W', 'A', 'S', 'D'], action: 'Move Operator' },
			{ keys: ['Click'], action: 'Aim & Fire Weapon' },
			{ keys: ['E'], action: 'Reload Magazine' },
			{ keys: ['Space'], action: 'Dodge Roll (I-Frames)' },
			{ keys: ['1-4', 'Q'], action: 'Switch Weapon' }
		],
		leaderboard: {
			tabTestId: 'board-tab-shooter',
			tableLabel: 'Shooter arena survival high scores',
			primaryOptions: [
				{ id: 'warehouse', label: 'Warehouse Sector' },
				{ id: 'foundry', label: 'Foundry Yard' },
				{ id: 'reactor', label: 'Reactor Hall' },
				{ id: 'courtyard', label: 'Courtyard' }
			],
			playerColumnLabel: 'Operator',
			scoreColumnLabel: 'High Score',
			metaColumns: [
				{ key: 'wave', label: 'Wave', fallback: '1' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No combat runs posted yet.'
		}
	},
	{
		id: 'nebula-dash',
		slug: 'nebula-dash',
		title: 'Nebula Dash',
		version: '1.0.0',
		engine: 'pixi',
		enabled: true,
		genre: 'Tactical Space Combat',
		categories: ['Action', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		route: '/games/nebula-dash',
		thumbnailSrc: '/thumbnails/nebula-dash.svg',
		ogImage: '/og/nebula-dash.png',
		audioPack: 'nebula-dash',
		tagline:
			'Hot-swap 3 starfighters across 6 escalating sectors, draft tactical modules, and break capital bosses.',
		theme: GAME_ACCENT_PRESETS.teal,
		accentColor: GAME_ACCENT_PRESETS.teal.accent,
		inputSupport: {
			badge: 'Touch & Keyboard',
			keyboard: true,
			touch: true,
			gamepad: true
		},
		highlights: ['3 hot-swap starfighters', '6 sectors & 3-phase boss', 'Hangar module drafts'],
		controlsSummary: 'WASD / Drag Pilot · Space Dash · E EMP · 1-3 Swap · T Auto-Fire',
		controls: [
			{ keys: ['W', 'A', 'S', 'D'], action: 'Pilot Starfighter' },
			{ keys: ['Space'], action: 'Phase Dash (I-Frames)' },
			{ keys: ['E'], action: 'EMP Nova' },
			{ keys: ['1-3', 'Q'], action: 'Hot-Swap Fighter' },
			{ keys: ['T'], action: 'Toggle Auto-Fire' }
		],
		leaderboard: {
			tabTestId: 'board-tab-nebula-dash',
			tableLabel: 'Nebula Dash sector combat rankings',
			primaryOptions: [
				{ id: 'veteran', label: 'Veteran (1.0×)' },
				{ id: 'ace', label: 'Ace Pilot (1.4×)' },
				{ id: 'nightmare', label: 'Nightmare (1.9×)' }
			],
			playerColumnLabel: 'Pilot',
			scoreColumnLabel: 'High Score',
			metaColumns: [
				{ key: 'sector', label: 'Sector', fallback: '1' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No sorties logged for this difficulty yet.'
		}
	}
];

export function isGameAvailableInCatalog(game: GameManifest | null): boolean {
	return Boolean(game && game.status === 'playable' && game.enabled);
}

export function getGameBySlug(slug: string): GameManifest | null {
	return GAME_CATALOG.find((game) => game.slug === slug) ?? null;
}

export function getPlayableGameBySlug(slug: string): GameManifest | null {
	const game = getGameBySlug(slug);
	return game && isGameAvailableInCatalog(game) ? game : null;
}

export function getPlayableCatalog(): readonly GameManifest[] {
	return GAME_CATALOG.filter((game) => isGameAvailableInCatalog(game));
}

export function getLeaderboardGames(): readonly GameManifest[] {
	return getPlayableCatalog().filter((game) => Boolean(game.leaderboard));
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
