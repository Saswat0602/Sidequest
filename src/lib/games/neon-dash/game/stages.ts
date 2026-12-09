export type StageId = 'neon-pulse' | 'gravity-shift';
export type ObstacleKind =
	'spike' | 'spike_down' | 'block' | 'ring' | 'pad' | 'portal_up' | 'portal_down';
export interface Obstacle {
	readonly type: ObstacleKind;
	readonly x: number;
	readonly y: number;
	readonly w?: number;
	readonly h?: number;
}
export interface Stage {
	readonly id: StageId;
	readonly name: string;
	readonly bpm: number;
	readonly length: number;
	readonly obstacles: readonly Obstacle[];
}
export const stages: readonly [Stage, Stage] = [
	{
		id: 'neon-pulse',
		name: 'Neon Pulse',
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
	}
];
export function isStageId(id: unknown): id is StageId {
	return id === 'neon-pulse' || id === 'gravity-shift';
}
