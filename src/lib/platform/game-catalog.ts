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

function touchAndKeyboard(gamepad: boolean): GameInputSupport {
	return { badge: 'Touch & Keyboard', keyboard: true, touch: true, gamepad };
}

function defineGame(
	game: Omit<GameManifest, 'id' | 'route' | 'thumbnailSrc' | 'ogImage' | 'accentColor'>
): GameManifest {
	const { slug } = game;
	return {
		...game,
		id: slug,
		route: `/games/${slug}`,
		thumbnailSrc: `/thumbnails/${slug}.webp`,
		ogImage: `/og/${slug}.png`,
		accentColor: game.theme.accent
	};
}

export const GAME_CATALOG: readonly GameManifest[] = [
	defineGame({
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
		theme: GAME_ACCENT_PRESETS.crimson,
		inputSupport: touchAndKeyboard(true),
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
	}),
	defineGame({
		slug: 'ping-pong',
		title: 'Ping Pong',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: 'Arcade Table Tennis',
		categories: ['Arcade', '2-Player', 'Physics'],
		viewportMode: 'flow',
		status: 'playable',
		audioPack: 'pingpong',
		tagline: 'Curve a return down the line or challenge a friend across the same table.',
		theme: GAME_ACCENT_PRESETS.forest,
		inputSupport: touchAndKeyboard(false),
		highlights: ['Solo or local versus', 'Classic & Overdrive', 'Touch controls'],
		controlsSummary: 'W/S or drag · Space to smash',
		controls: [
			{ keys: ['W', 'S'], action: 'P1 Paddle' },
			{ keys: ['↑', '↓'], action: 'P2 Paddle (Duo)' },
			{ keys: ['Space'], action: 'Power Smash' },
			{ keys: ['R'], action: 'Quick Rematch' }
		]
	}),
	defineGame({
		slug: 'neon-dash',
		title: 'Neon Dash',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: 'Rhythm Platformer',
		categories: ['Platformer', 'Arcade', 'Action'],
		viewportMode: 'flow',
		status: 'playable',
		audioPack: 'neon-dash',
		tagline:
			'Jump, glide, and flip across 12 themed stages with oscillating saws, speed gears, and secret coins.',
		theme: GAME_ACCENT_PRESETS.indigo,
		inputSupport: touchAndKeyboard(false),
		highlights: ['12 themed stages', 'Glide & flip modes', 'Secret tempo coins'],
		controlsSummary: 'Space / W / ↑ or tap to jump & glide',
		controls: [
			{ keys: ['Space', 'W', '↑'], action: 'Jump / Hold to Glide' },
			{ keys: ['Tap'], action: 'Touch Jump / Glide' },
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
				{ id: 'hyper-grid', label: 'Hyper Grid' },
				{ id: 'velocity-hangar', label: 'Velocity Hangar' },
				{ id: 'flip-circuit', label: 'Flip Circuit' },
				{ id: 'turbine-line', label: 'Turbine Line' },
				{ id: 'zero-drift', label: 'Zero Drift' },
				{ id: 'overdrive-yard', label: 'Overdrive Yard' },
				{ id: 'zenith-protocol', label: 'Zenith Protocol' }
			],
			playerColumnLabel: 'Player',
			scoreColumnLabel: 'Best completion',
			emptyText: 'No records for this stage yet.'
		}
	}),
	defineGame({
		slug: 'skyhook',
		title: 'Skyhook',
		version: '1.0.0',
		engine: 'pixi-rapier2d',
		enabled: true,
		genre: 'Pendulum Grapple Arcade',
		categories: ['Physics', 'Action', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'skyhook',
		tagline:
			'Swing across 12 biome courses—moving cranes, pulse gates, wind tunnels, and gravity shifts.',
		theme: GAME_ACCENT_PRESETS.ochre,
		inputSupport: touchAndKeyboard(false),
		highlights: ['Rapier2D rope physics', '12 biome courses', 'Collectible relic cores'],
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
				{ id: 'summit-relay', label: 'Summit Relay' },
				{ id: 'breeze-canyon', label: 'Breeze Canyon' },
				{ id: 'pendulum-foundry', label: 'Pendulum Foundry' },
				{ id: 'spire-gauntlet', label: 'Spire Gauntlet' },
				{ id: 'monsoon-relay', label: 'Monsoon Relay' },
				{ id: 'crane-yard', label: 'Crane Yard' },
				{ id: 'frostline-chute', label: 'Frostline Chute' },
				{ id: 'pulse-conduit', label: 'Pulse Conduit' },
				{ id: 'zero-g-causeway', label: 'Zero-G Causeway' },
				{ id: 'apex-citadel', label: 'Apex Citadel' }
			],
			playerColumnLabel: 'Runner',
			scoreColumnLabel: 'Best time',
			metaColumns: [{ key: 'medal', label: 'Medal', fallback: 'none' }],
			emptyText: 'No course clears recorded yet.'
		}
	}),
	defineGame({
		slug: 'pacman',
		title: 'Pac-Man',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: '1980 Maze Arcade',
		categories: ['Arcade', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'pacman',
		tagline: 'Outsmart Blinky, Pinky, Inky, and Clyde across the canonical 28×31 maze.',
		theme: GAME_ACCENT_PRESETS.cobalt,
		inputSupport: touchAndKeyboard(true),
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
	}),
	defineGame({
		slug: 'shooter',
		title: 'Shooter',
		version: '1.0.0',
		engine: 'pixi',
		enabled: true,
		genre: 'Top-Down Tactical Arena',
		categories: ['Action', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'shooter',
		tagline:
			'Switch between 4 weapons, dodge-roll fire, trigger explosive barrels, and clear waves.',
		theme: GAME_ACCENT_PRESETS.gunmetal,
		inputSupport: touchAndKeyboard(true),
		highlights: ['4 tactical weapons', 'Explosive barrel chains', 'Dual-stick touch & gamepad'],
		controlsSummary:
			'WASD Move · Auto-Fire or Manual Aim (T) · E Reload · Space Dodge Roll · 1-4 Swap',
		controls: [
			{ keys: ['W', 'A', 'S', 'D'], action: 'Move Operator' },
			{ keys: ['T'], action: 'Toggle Auto / Manual Fire' },
			{ keys: ['Click'], action: 'Aim & Fire (Override)' },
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
	}),
	defineGame({
		slug: 'nebula-dash',
		title: 'Nebula Dash',
		version: '1.0.0',
		engine: 'pixi',
		enabled: true,
		genre: 'Tactical Space Combat',
		categories: ['Action', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'nebula-dash',
		tagline:
			'Build a 3-bay squadron from 8 unlockable starfighters across 6 escalating sectors and multi-phase bosses.',
		theme: GAME_ACCENT_PRESETS.teal,
		inputSupport: touchAndKeyboard(true),
		highlights: [
			'8 unlockable starfighters',
			'3-bay active squadron',
			'6 sectors & multi-phase bosses'
		],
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
				{ id: 'nightmare', label: 'Nightmare (1.9×)' },
				{ id: 'boss-rush', label: 'Boss Rush' }
			],
			playerColumnLabel: 'Pilot',
			scoreColumnLabel: 'High Score',
			metaColumns: [
				{ key: 'sector', label: 'Sector', fallback: '1' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No sorties logged for this difficulty yet.'
		}
	}),
	defineGame({
		slug: 'space-waves',
		title: 'Space Waves',
		version: '1.0.0',
		engine: 'pixi',
		enabled: true,
		genre: 'One-Button Precision Arcade',
		categories: ['Arcade', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'space-waves',
		tagline:
			'Hold to climb at 45°, release to dive, slide across neon corridors, and clear 35 precision gauntlets.',
		theme: GAME_ACCENT_PRESETS.cobalt,
		inputSupport: touchAndKeyboard(false),
		highlights: [
			'240 Hz sub-tick precision',
			'Classic, Practice, Endless & Race',
			'35 handcrafted stages'
		],
		controlsSummary: 'Hold Space / W / ↑ / Click / Touch to Climb · Q/E Practice Flags · P Pause',
		controls: [
			{ keys: ['Space', 'W', '↑'], action: 'Hold to Climb · Release to Dive' },
			{ keys: ['Q', 'E'], action: 'Place / Remove Practice Flag' },
			{ keys: ['R'], action: 'Instant Retry' },
			{ keys: ['P', 'Esc'], action: 'Pause' }
		],
		leaderboard: {
			tabTestId: 'board-tab-space-waves',
			tableLabel: 'Space Waves rankings',
			primaryOptions: [
				{ id: 'endless', label: 'Endless (m)' },
				{ id: 'classic', label: 'Classic Clears' },
				{ id: 'race', label: 'Race Wins' }
			],
			playerColumnLabel: 'Pilot',
			scoreColumnLabel: 'Score',
			metaColumns: [
				{ key: 'meters', label: 'Distance', fallback: '0m' },
				{ key: 'clears', label: 'Clears', fallback: '0' }
			],
			emptyText: 'No Space Waves runs posted yet.'
		}
	}),
	defineGame({
		slug: 'stack-tower',
		title: 'Stack Tower 3D',
		version: '1.0.0',
		engine: 'three',
		enabled: true,
		genre: 'Isometric Timing Slicer',
		categories: ['Arcade', 'Physics'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'stack-tower',
		tagline:
			'Align gliding 3D slabs with pinpoint timing, slice overhangs live, and chain Perfect streaks.',
		theme: GAME_ACCENT_PRESETS.indigo,
		inputSupport: touchAndKeyboard(false),
		highlights: ['Classic & Rush 60s', '3+ Perfect slab regrow', '4 Dawn-to-Nocturne moods'],
		controlsSummary: 'Space / Click / Tap to Drop · P Pause · R Retry',
		controls: [
			{ keys: ['Space', '↓', 'Tap'], action: 'Drop & Align Slab' },
			{ keys: ['P', 'Esc'], action: 'Pause' },
			{ keys: ['R'], action: 'Quick Retry' }
		],
		leaderboard: {
			tabTestId: 'board-tab-stack-tower',
			tableLabel: 'Stack Tower 3D rankings',
			primaryOptions: [
				{ id: 'classic', label: 'Classic' },
				{ id: 'rush', label: 'Rush 60s' }
			],
			playerColumnLabel: 'Builder',
			scoreColumnLabel: 'Score',
			metaColumns: [
				{ key: 'height', label: 'Floors', fallback: '0' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No towers logged yet.'
		}
	}),
	defineGame({
		slug: 'ricochet-breaker',
		title: 'Ricochet Breaker',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: 'Volley Brick Breaker',
		categories: ['Arcade', 'Physics'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'ricochet-breaker',
		tagline:
			'Bank volleys off walls, collect +1 orbs, and chain bombs and lasers through descending rows.',
		theme: GAME_ACCENT_PRESETS.forest,
		inputSupport: touchAndKeyboard(false),
		highlights: [
			'1-bounce aim raycast',
			'Bombs, Lasers & Scatter orbs',
			'2× Fast-Forward & Recall'
		],
		controlsSummary: 'Drag Up & Release to Fire · Space 2× Speed · ↓ Recall · P Pause',
		controls: [
			{ keys: ['Drag', 'Release'], action: 'Aim & Fire Volley' },
			{ keys: ['Space'], action: 'Toggle 2× Speed' },
			{ keys: ['↓'], action: 'Recall Balls' },
			{ keys: ['P', 'Esc'], action: 'Pause' }
		],
		leaderboard: {
			tabTestId: 'board-tab-ricochet-breaker',
			tableLabel: 'Ricochet Breaker Endless rankings',
			primaryOptions: [{ id: 'endless', label: 'Endless' }],
			playerColumnLabel: 'Player',
			scoreColumnLabel: 'Score',
			metaColumns: [
				{ key: 'turn', label: 'Turn', fallback: '1' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No volleys logged yet.'
		}
	}),
	defineGame({
		slug: 'flip-slice',
		title: 'Flip Slice',
		version: '1.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: 'Angular Blade Arcade',
		categories: ['Arcade', 'Physics', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'flip-slice',
		tagline:
			'Flip a weighted blade through target corridors, ignite Fever mode, and stick the ×10 Bonus Tower.',
		theme: GAME_ACCENT_PRESETS.crimson,
		inputSupport: touchAndKeyboard(false),
		highlights: ['3-point blade physics', '12 stages & Endless', '6 unlockable blades'],
		controlsSummary: 'Space / W / ↑ / Tap to Flip · P Pause · R Instant Retry',
		controls: [
			{ keys: ['Space', 'W', '↑'], action: 'Flip Blade' },
			{ keys: ['Tap'], action: 'Touch Flip' },
			{ keys: ['P', 'Esc'], action: 'Pause' },
			{ keys: ['R'], action: 'Instant Retry' }
		],
		leaderboard: {
			tabTestId: 'board-tab-flip-slice',
			tableLabel: 'Flip Slice rankings',
			primaryOptions: [
				{ id: 'campaign', label: 'Campaign' },
				{ id: 'endless', label: 'Endless' }
			],
			playerColumnLabel: 'Slicer',
			scoreColumnLabel: 'Score',
			metaColumns: [
				{ key: 'stage', label: 'Stage', fallback: '1' },
				{ key: 'medal', label: 'Medal', fallback: 'none' }
			],
			emptyText: 'No runs sliced yet.'
		}
	}),
	defineGame({
		slug: 'torque-trials',
		title: 'Torque Trials',
		version: '2.0.0',
		engine: 'canvas2d',
		enabled: true,
		genre: '2D Suspension Driver',
		categories: ['Physics', 'Racing', 'Arcade'],
		viewportMode: 'fill',
		status: 'playable',
		audioPack: 'torque-trials',
		tagline:
			'Hill-climb 14 stages & 12 biomes across 12 standardized rigs with Lv.1–20 upgrades and 16 Tuning Parts.',
		theme: GAME_ACCENT_PRESETS.ochre,
		inputSupport: touchAndKeyboard(true),
		highlights: [
			'12 rigs & 16 Tuning Parts',
			'14 stages, 12 biomes & cave roofs',
			'Lv.1–20 upgrades & Gems'
		],
		controlsSummary: 'D / → Gas & Wheelie · A / ← Brake & Nose Down · R Instant Retry · P Pause',
		controls: [
			{ keys: ['D', '→'], action: 'Gas / Pitch Back' },
			{ keys: ['A', '←'], action: 'Brake / Pitch Forward' },
			{ keys: ['R'], action: 'Instant Retry' },
			{ keys: ['P'], action: 'Pause' }
		],
		leaderboard: {
			tabTestId: 'board-tab-torque-trials',
			tableLabel: 'Torque Trials rankings',
			primaryOptions: [
				{ id: 'campaign', label: 'Campaign' },
				{ id: 'endless', label: 'Endless (m)' }
			],
			playerColumnLabel: 'Driver',
			scoreColumnLabel: 'Score / Distance',
			metaColumns: [
				{ key: 'stage', label: 'Stage', fallback: '1' },
				{ key: 'vehicle', label: 'Rig', fallback: 'buggy_mk1' }
			],
			emptyText: 'No trials logged yet.'
		}
	}),
	defineGame({
		slug: 'midnight-apex',
		title: 'Midnight Apex 3D',
		version: '1.0.0',
		engine: 'three',
		enabled: true,
		audioPack: 'midnight-apex',
		genre: '3D Cyberpunk Street Pursuit',
		categories: ['Racing', 'Action'],
		viewportMode: 'fill',
		status: 'playable',
		tagline:
			'Weave past neon highway traffic, build near-miss combos, unlock 10 supercars, and ram pursuit interceptors.',
		theme: GAME_ACCENT_PRESETS.teal,
		inputSupport: touchAndKeyboard(false),
		highlights: [
			'10 supercars & 6 liveries',
			'6 night districts & Boss Rivals',
			'Heat ★1–★5 pursuit & EMP gadget'
		],
		controlsSummary: 'A/D Steer · Space Nitro · S Brake · E EMP · C Camera · P Pause',
		controls: [
			{ keys: ['A', 'D'], action: 'Steer Lanes' },
			{ keys: ['Space', 'Shift'], action: 'Nitro Ram' },
			{ keys: ['S', '↓'], action: 'Brake' },
			{ keys: ['E'], action: 'EMP Pulse Gadget' },
			{ keys: ['C'], action: 'Cycle Camera' },
			{ keys: ['Drag'], action: 'Orbit 3D Camera' }
		],
		leaderboard: {
			tabTestId: 'board-tab-midnight-apex',
			tableLabel: 'Midnight Apex 3D rankings',
			primaryOptions: [
				{ id: 'campaign', label: 'Campaign' },
				{ id: 'endless', label: 'Endless Pursuit' }
			],
			playerColumnLabel: 'Driver',
			scoreColumnLabel: 'Score',
			metaColumns: [
				{ key: 'stage', label: 'Stage', fallback: '1' },
				{ key: 'rank', label: 'Rank', fallback: 'C' }
			],
			emptyText: 'No street pursuit records posted yet.'
		}
	})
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
