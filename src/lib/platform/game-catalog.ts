export type GameAvailability = 'playable' | 'coming-soon';

export interface GameManifest {
	readonly id: string;
	readonly slug: string;
	readonly title: string;
	readonly tagline: string;
	readonly genre: string;
	readonly status: GameAvailability;
	readonly route: '/games/kerb-racing';
	readonly accentColor: string;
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
		accentColor: '#ef4444',
		highlights: ['4 Biome Circuits', '3 Car Classes & Liveries', '60 Hz Deterministic Physics'],
		controlsSummary: 'WASD / Arrows · Space Drift · R Reset · Gamepad'
	}
];

export function getGameBySlug(slug: string): GameManifest | null {
	return GAME_CATALOG.find((game) => game.slug === slug) ?? null;
}

