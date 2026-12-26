import type { ModuleId } from '#lib/games/nebula-dash/game/types.js';

export type SecondaryOrdnanceId = 'none' | 'seekers' | 'spread' | 'drone' | 'cryo';

export interface SecondaryOrdnanceSpec {
	readonly id: SecondaryOrdnanceId;
	readonly label: string;
	readonly moduleId: ModuleId | null;
	readonly desc: string;
}

export const SECONDARY_ORDNANCE_ORDER: readonly SecondaryOrdnanceId[] = [
	'seekers',
	'spread',
	'drone',
	'cryo'
];

export const SECONDARY_ORDNANCE: Readonly<Record<SecondaryOrdnanceId, SecondaryOrdnanceSpec>> = {
	none: {
		id: 'none',
		label: 'Stock',
		moduleId: null,
		desc: 'No starting auxiliary module.'
	},
	seekers: {
		id: 'seekers',
		label: 'Seekers',
		moduleId: 'homing',
		desc: 'Start with homing micro-missiles (R1).'
	},
	spread: {
		id: 'spread',
		label: 'Split',
		moduleId: 'multishot',
		desc: 'Start with +2 angled plasma barrels (R1).'
	},
	drone: {
		id: 'drone',
		label: 'Drone',
		moduleId: 'drone',
		desc: 'Start with an orbiting shield drone (R1).'
	},
	cryo: {
		id: 'cryo',
		label: 'Cryo',
		moduleId: 'cryo',
		desc: 'Start with chilling cryo-core rounds (R1).'
	}
};

export function isSecondaryOrdnanceId(raw: unknown): raw is SecondaryOrdnanceId {
	return (
		raw === 'none' || raw === 'seekers' || raw === 'spread' || raw === 'drone' || raw === 'cryo'
	);
}
