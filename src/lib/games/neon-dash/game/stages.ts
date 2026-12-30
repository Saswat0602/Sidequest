import { extraStages } from './stages-extra.js';

export type StageId =
	| 'neon-pulse'
	| 'gravity-shift'
	| 'pulse-step'
	| 'phase-shift'
	| 'iron-tempo'
	| 'hyper-grid'
	| 'velocity-hangar'
	| 'flip-circuit'
	| 'turbine-line'
	| 'zero-drift'
	| 'overdrive-yard'
	| 'zenith-protocol';

export type StageDifficulty = 'Normal' | 'Hard' | 'Expert' | 'Insane';

export type StageThemeId =
	'studio' | 'sunset-grid' | 'cobalt-vault' | 'sage-metro' | 'ochre-foundry' | 'carbon-overdrive';

export type StageMechanicTag =
	'bounce' | 'gravity' | 'speed' | 'glide' | 'flip-ring' | 'saws' | 'turbo' | 'slow';

export type ObstacleKind =
	| 'spike'
	| 'spike_down'
	| 'block'
	| 'ring'
	| 'ring_flip'
	| 'pad'
	| 'pad_flip'
	| 'portal_up'
	| 'portal_down'
	| 'portal_glide'
	| 'portal_cube'
	| 'speed_slow'
	| 'speed_fast'
	| 'speed_turbo'
	| 'speed_normal'
	| 'saw'
	| 'coin';

export interface Obstacle {
	readonly type: ObstacleKind;
	readonly x: number;
	readonly y: number;
	readonly w?: number;
	readonly h?: number;
	readonly ampY?: number;
	readonly freqHz?: number;
	readonly phaseOffset?: number;
	readonly radius?: number;
	readonly coinIndex?: 0 | 1 | 2;
}

export interface Stage {
	readonly id: StageId;
	readonly name: string;
	readonly difficulty: StageDifficulty;
	readonly theme: StageThemeId;
	readonly tagline: string;
	readonly mechanics: readonly StageMechanicTag[];
	readonly bpm: number;
	readonly length: number;
	readonly obstacles: readonly Obstacle[];
}
function speed(x: number, fast: boolean): Obstacle {
	return { type: fast ? 'speed_fast' : 'speed_normal', x, y: 0, h: 7 };
}
function spikes(x: number, count = 1, ceiling = false): Obstacle[] {
	return Array.from({ length: count }, (_, i) => ({
		type: ceiling ? 'spike_down' : 'spike',
		x: x + i,
		y: ceiling ? 6 : 0
	}));
}
function ledge(x: number, w: number): Obstacle {
	return { type: 'block', x, y: 0, w, h: 1 };
}
const baseStages: readonly Stage[] = [
	{
		id: 'neon-pulse',
		name: 'Neon Pulse',
		difficulty: 'Normal',
		theme: 'studio',
		tagline: 'Clean beat jumps, bounce rings, and your first ceiling flip.',
		mechanics: ['bounce', 'gravity'],
		bpm: 126,
		length: 162,
		obstacles: [
			// Beat 4–10: Rhythmic opening spikes
			{ type: 'spike', x: 16, y: 0 },
			{ type: 'spike', x: 24, y: 0 },
			{ type: 'spike', x: 32, y: 0 },
			{ type: 'spike', x: 33, y: 0 },

			// Beat 11–16: Block staircase & platform run
			{ type: 'block', x: 42, y: 0, w: 3, h: 1 },
			{ type: 'spike', x: 45, y: 0 },
			{ type: 'spike', x: 46, y: 0 },
			{ type: 'block', x: 47, y: 0, w: 3, h: 2 },
			{ type: 'spike', x: 50, y: 0 },
			{ type: 'spike', x: 51, y: 0 },
			{ type: 'block', x: 52, y: 0, w: 4, h: 1 },

			// Beat 17–21: Jump pad mega-launch over triple spikes
			{ type: 'pad', x: 61, y: 0 },
			{ type: 'spike', x: 63, y: 0 },
			{ type: 'spike', x: 64, y: 0 },
			{ type: 'spike', x: 65, y: 0 },
			{ type: 'block', x: 67, y: 0, w: 4, h: 2 },

			// Beat 22–28: Mid-air bounce ring sequence over hazard pit
			{ type: 'spike', x: 75, y: 0 },
			{ type: 'spike', x: 76, y: 0 },
			{ type: 'spike', x: 77, y: 0 },
			{ type: 'spike', x: 78, y: 0 },
			{ type: 'ring', x: 76.5, y: 1.9 },
			{ type: 'block', x: 80, y: 0, w: 4, h: 2 },
			{ type: 'spike', x: 84, y: 0 },
			{ type: 'spike', x: 85, y: 0 },
			{ type: 'spike', x: 86, y: 0 },
			{ type: 'ring', x: 85.2, y: 2.3 },

			// Beat 29–35: Gravity Flip Portal -> Ceiling Run!
			{ type: 'portal_up', x: 94, y: 0.5 },
			{ type: 'spike_down', x: 103, y: 6 },
			{ type: 'block', x: 110, y: 6, w: 4, h: 1 },
			{ type: 'spike_down', x: 114, y: 6 },
			{ type: 'spike_down', x: 115, y: 6 },
			{ type: 'ring', x: 115, y: 4.5 },
			{ type: 'spike_down', x: 123, y: 6 },

			// Beat 36–40: Return to Normal Gravity & Final Sprint
			{ type: 'portal_down', x: 130, y: 4.5 },
			{ type: 'spike', x: 139, y: 0 },
			{ type: 'spike', x: 140, y: 0 },
			{ type: 'pad', x: 146, y: 0 },
			{ type: 'spike', x: 148, y: 0 },
			{ type: 'spike', x: 149, y: 0 },
			{ type: 'spike', x: 150, y: 0 },
			{ type: 'ring', x: 153, y: 2.4 }
		]
	},
	{
		id: 'gravity-shift',
		name: 'Gravity Shift',
		difficulty: 'Hard',
		theme: 'cobalt-vault',
		tagline: 'Double ring chains and rapid floor-to-ceiling inversions.',
		mechanics: ['bounce', 'gravity'],
		bpm: 136,
		length: 196,
		obstacles: [
			// Opening high-tempo double spikes
			{ type: 'spike', x: 16, y: 0 },
			{ type: 'spike', x: 17, y: 0 },
			{ type: 'spike', x: 25, y: 0 },
			{ type: 'spike', x: 26, y: 0 },

			// Elevated platform & bounce-ring gap
			{ type: 'block', x: 34, y: 0, w: 3, h: 1 },
			{ type: 'spike', x: 37, y: 0 },
			{ type: 'spike', x: 38, y: 0 },
			{ type: 'spike', x: 39, y: 0 },
			{ type: 'ring', x: 38.5, y: 2.1 },
			{ type: 'block', x: 42, y: 0, w: 4, h: 2 },
			{ type: 'spike', x: 46, y: 0 },
			{ type: 'spike', x: 47, y: 0 },
			{ type: 'spike', x: 48, y: 0 },
			{ type: 'ring', x: 47.5, y: 2.5 },
			{ type: 'block', x: 51, y: 0, w: 4, h: 1 },

			// Jump pad into Gravity Flip!
			{ type: 'pad', x: 60, y: 0 },
			{ type: 'spike', x: 62, y: 0 },
			{ type: 'spike', x: 63, y: 0 },
			{ type: 'spike', x: 64, y: 0 },
			{ type: 'portal_up', x: 68, y: 1.5 },

			// Ceiling obstacle corridor
			{ type: 'spike_down', x: 77, y: 6 },
			{ type: 'spike_down', x: 78, y: 6 },
			{ type: 'block', x: 85, y: 6, w: 4, h: 1 },
			{ type: 'spike_down', x: 89, y: 6 },
			{ type: 'spike_down', x: 90, y: 6 },
			{ type: 'spike_down', x: 91, y: 6 },
			{ type: 'ring', x: 90.5, y: 4.5 },
			{ type: 'block', x: 95, y: 5, w: 4, h: 2 },
			{ type: 'spike_down', x: 99, y: 6 },
			{ type: 'spike_down', x: 100, y: 6 },

			// Drop back to floor
			{ type: 'portal_down', x: 108, y: 4.5 },
			{ type: 'spike', x: 118, y: 0 },
			{ type: 'spike', x: 119, y: 0 },

			// Double bounce-ring aerial combo
			{ type: 'pad', x: 126, y: 0 },
			{ type: 'spike', x: 128, y: 0 },
			{ type: 'spike', x: 129, y: 0 },
			{ type: 'spike', x: 130, y: 0 },
			{ type: 'spike', x: 131, y: 0 },
			{ type: 'spike', x: 132, y: 0 },
			// Ring positions keep the pad-to-ring chain reachable at 60 Hz.
			{ type: 'ring', x: 130.5, y: 2.1 },
			{ type: 'spike', x: 133, y: 0 },
			{ type: 'spike', x: 134, y: 0 },
			{ type: 'spike', x: 135, y: 0 },
			{ type: 'spike', x: 136, y: 0 },
			{ type: 'ring', x: 135, y: 1.8 },
			{ type: 'block', x: 141, y: 0, w: 5, h: 2 },

			// Final rapid gravity switch & sprint
			{ type: 'portal_up', x: 151, y: 1.5 },
			{ type: 'spike_down', x: 160, y: 6 },
			{ type: 'spike_down', x: 161, y: 6 },
			{ type: 'portal_down', x: 168, y: 4.5 },
			{ type: 'spike', x: 177, y: 0 },
			{ type: 'spike', x: 178, y: 0 },
			{ type: 'pad', x: 184, y: 0 },
			{ type: 'spike', x: 186, y: 0 },
			{ type: 'spike', x: 187, y: 0 },
			{ type: 'spike', x: 188, y: 0 }
		]
	},
	{
		id: 'pulse-step',
		name: 'Pulse Step',
		difficulty: 'Normal',
		theme: 'sage-metro',
		tagline: 'Steady platform steps laced with fast tempo gates.',
		mechanics: ['speed'],
		bpm: 120,
		length: 164,
		obstacles: [
			...spikes(12),
			...spikes(20),
			...spikes(28, 2),
			speed(36, true),
			...spikes(46, 2),
			...spikes(56),
			...spikes(66, 2),
			...spikes(76),
			speed(84, false),
			ledge(92, 4),
			...spikes(102),
			ledge(110, 4),
			...spikes(120, 2),
			speed(128, true),
			...spikes(138, 2),
			...spikes(148, 2),
			speed(156, false)
		]
	},
	{
		id: 'phase-shift',
		name: 'Phase Shift',
		difficulty: 'Hard',
		theme: 'sunset-grid',
		tagline: 'Alternating inverted sprints through narrow ceiling gates.',
		mechanics: ['gravity', 'speed'],
		bpm: 132,
		length: 188,
		obstacles: [
			...spikes(14, 2),
			...spikes(22),
			{ type: 'portal_up', x: 30, y: 0 },
			...spikes(40, 1, true),
			speed(48, true),
			...spikes(58, 2, true),
			...spikes(68, 2, true),
			{ type: 'portal_down', x: 78, y: 4.5 },
			...spikes(88, 2),
			...spikes(98, 2),
			speed(108, false),
			ledge(116, 5),
			{ type: 'portal_up', x: 128, y: 0 },
			...spikes(138, 2, true),
			...spikes(146, 1, true),
			{ type: 'portal_down', x: 154, y: 4.5 },
			...spikes(164, 2),
			...spikes(172, 2)
		]
	},
	{
		id: 'iron-tempo',
		name: 'Iron Tempo',
		difficulty: 'Expert',
		theme: 'ochre-foundry',
		tagline: 'High-tempo block runs and long triple-spike leaps.',
		mechanics: ['bounce', 'speed'],
		bpm: 144,
		length: 202,
		obstacles: [
			ledge(12, 4),
			...spikes(22, 2),
			ledge(30, 4),
			...spikes(40, 2),
			speed(48, true),
			ledge(58, 6),
			...spikes(70, 3),
			ledge(80, 5),
			...spikes(92, 2),
			{ type: 'pad', x: 102, y: 0 },
			...spikes(104, 3),
			speed(114, false),
			...spikes(122, 2),
			ledge(130, 5),
			...spikes(140, 2),
			ledge(148, 5),
			speed(158, true),
			...spikes(168, 3),
			...spikes(178, 3),
			...spikes(188, 3)
		]
	},
	{
		id: 'hyper-grid',
		name: 'Hyper Grid',
		difficulty: 'Expert',
		theme: 'carbon-overdrive',
		tagline: 'Full-speed endurance combining flips, pads, and tight spikes.',
		mechanics: ['bounce', 'gravity', 'speed'],
		bpm: 156,
		length: 232,
		obstacles: [
			...spikes(16, 2),
			...spikes(24, 2),
			speed(32, true),
			...spikes(42, 3),
			...spikes(52, 2),
			{ type: 'portal_up', x: 62, y: 0 },
			...spikes(72, 3, true),
			...spikes(82, 2, true),
			speed(92, false),
			...spikes(100, 2, true),
			{ type: 'portal_down', x: 108, y: 4.5 },
			ledge(118, 5),
			...spikes(130, 2),
			speed(138, true),
			{ type: 'pad', x: 148, y: 0 },
			...spikes(150, 4),
			...spikes(162, 3),
			{ type: 'portal_up', x: 172, y: 0 },
			...spikes(182, 3, true),
			...spikes(192, 3, true),
			{ type: 'portal_down', x: 202, y: 4.5 },
			speed(210, false),
			...spikes(218, 2)
		]
	}
];

export const stages: readonly Stage[] = [...baseStages, ...extraStages];
export function isStageId(id: unknown): id is StageId {
	return stages.some((stage) => stage.id === id);
}
