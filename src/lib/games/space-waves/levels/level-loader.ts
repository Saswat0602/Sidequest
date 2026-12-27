import type { LevelDef } from '#lib/games/space-waves/game/types.js';
import w101Raw from '#lib/games/space-waves/levels/world1/w1-01.json';

const W1_01 = w101Raw as LevelDef;

const WORLD_LOADERS: Readonly<Record<string, () => Promise<readonly LevelDef[]>>> = {
	world1: async () => {
		const mods = import.meta.glob<LevelDef>(
			[
				'#lib/games/space-waves/levels/world1/*.json',
				'!#lib/games/space-waves/levels/world1/w1-01.json'
			],
			{ import: 'default' }
		);
		const entries = await Promise.all(Object.values(mods).map((load) => load()));
		return [W1_01, ...entries].sort((a, b) => a.index - b.index);
	},
	world2: async () => {
		const mods = import.meta.glob<LevelDef>('#lib/games/space-waves/levels/world2/*.json', {
			import: 'default'
		});
		const entries = await Promise.all(Object.values(mods).map((load) => load()));
		return entries.sort((a, b) => a.index - b.index);
	},
	world3: async () => {
		const mods = import.meta.glob<LevelDef>('#lib/games/space-waves/levels/world3/*.json', {
			import: 'default'
		});
		const entries = await Promise.all(Object.values(mods).map((load) => load()));
		return entries.sort((a, b) => a.index - b.index);
	},
	special: async () => {
		const mods = import.meta.glob<LevelDef>('#lib/games/space-waves/levels/special/*.json', {
			import: 'default'
		});
		const entries = await Promise.all(Object.values(mods).map((load) => load()));
		return entries.sort((a, b) => a.index - b.index);
	}
};

const WORLD_CACHE = new Map<string, readonly LevelDef[]>();

/** Lazy-loads a single World pack so initial `/games/space-waves` payload stays small. */
export async function loadWorldLevels(worldId: string): Promise<readonly LevelDef[]> {
	const cached = WORLD_CACHE.get(worldId);
	if (cached) return cached;
	const loader = WORLD_LOADERS[worldId];
	if (!loader) return [];
	const levels = await loader();
	WORLD_CACHE.set(worldId, levels);
	return levels;
}

export async function loadAllClassicLevels(): Promise<readonly LevelDef[]> {
	const groups = await Promise.all([
		loadWorldLevels('world1'),
		loadWorldLevels('world2'),
		loadWorldLevels('world3'),
		loadWorldLevels('special')
	]);
	return groups.flat();
}
