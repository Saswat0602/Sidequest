import type { Obstacle, Stage } from './stages.js';

function speedGate(
	x: number,
	kind: 'speed_slow' | 'speed_normal' | 'speed_fast' | 'speed_turbo'
): Obstacle {
	return { type: kind, x, y: 0, h: 7 };
}

function spikeRow(x: number, count = 1, ceiling = false): Obstacle[] {
	return Array.from({ length: count }, (_, i) => ({
		type: ceiling ? 'spike_down' : 'spike',
		x: x + i,
		y: ceiling ? 6 : 0
	}));
}

function saw(x: number, y: number, ampY = 0, freqHz = 0, phaseOffset = 0, radius = 0.58): Obstacle {
	return { type: 'saw', x, y, ampY, freqHz, phaseOffset, radius };
}

function coin(x: number, y: number, coinIndex: 0 | 1 | 2): Obstacle {
	return { type: 'coin', x, y, coinIndex };
}

export const extraStages: readonly Stage[] = [
	{
		id: 'velocity-hangar',
		name: 'Velocity Hangar',
		difficulty: 'Normal',
		theme: 'sunset-grid',
		tagline: 'Thread your first Glide corridor between hangar beams and coin arcs.',
		mechanics: ['glide', 'bounce', 'speed'],
		bpm: 128,
		length: 176,
		obstacles: [
			...spikeRow(16),
			...spikeRow(26, 2),
			coin(26.5, 2.5, 0),
			{ type: 'portal_glide', x: 36, y: 0, h: 7 },
			{ type: 'block', x: 52, y: 0, w: 4, h: 2 },
			{ type: 'block', x: 68, y: 4.5, w: 4, h: 2.5 },
			coin(70, 2.2, 1),
			{ type: 'block', x: 84, y: 0, w: 4, h: 2.5 },
			saw(98, 3.0, 1.4, 0.45, 0, 0.55),
			{ type: 'portal_cube', x: 112, y: 0, h: 7 },
			...spikeRow(124, 2),
			{ type: 'pad', x: 134, y: 0 },
			...spikeRow(136, 3),
			speedGate(146, 'speed_fast'),
			coin(152, 2.4, 2),
			...spikeRow(158, 2),
			speedGate(168, 'speed_normal')
		]
	},
	{
		id: 'flip-circuit',
		name: 'Flip Circuit',
		difficulty: 'Hard',
		theme: 'sage-metro',
		tagline: 'Chain invert pads and flip rings across rhythmic viaduct arches.',
		mechanics: ['flip-ring', 'gravity', 'bounce'],
		bpm: 134,
		length: 186,
		obstacles: [
			...spikeRow(16, 2),
			{ type: 'pad_flip', x: 26, y: 0 },
			...spikeRow(38, 2, true),
			coin(38.5, 4.1, 0),
			{ type: 'pad_flip', x: 50, y: 6.55 },
			...spikeRow(62, 2),
			{ type: 'ring_flip', x: 74, y: 1.8 },
			...spikeRow(88, 2, true),
			speedGate(98, 'speed_fast'),
			coin(104, 4.2, 1),
			{ type: 'portal_down', x: 114, y: 4.5 },
			...spikeRow(126, 2),
			{ type: 'pad', x: 136, y: 0 },
			...spikeRow(138, 3),
			{ type: 'ring_flip', x: 152, y: 1.9 },
			coin(160, 4.0, 2),
			{ type: 'portal_down', x: 170, y: 4.5 },
			...spikeRow(178, 1)
		]
	},
	{
		id: 'turbine-line',
		name: 'Turbine Line',
		difficulty: 'Hard',
		theme: 'ochre-foundry',
		tagline: 'Weave past oscillating foundry saws and sudden slow-to-fast drops.',
		mechanics: ['saws', 'speed', 'slow'],
		bpm: 138,
		length: 194,
		obstacles: [
			...spikeRow(16, 2),
			saw(28, 1.8, 1.2, 0.5, 0, 0.58),
			coin(28, 4.1, 0),
			speedGate(40, 'speed_slow'),
			{ type: 'block', x: 50, y: 0, w: 3, h: 1 },
			saw(60, 2.5, 1.5, 0.55, 1.0, 0.58),
			{ type: 'block', x: 70, y: 0, w: 3, h: 1 },
			speedGate(80, 'speed_fast'),
			...spikeRow(92, 2),
			saw(104, 1.6, 1.1, 0.6, 0.4, 0.56),
			coin(104, 3.8, 1),
			{ type: 'pad', x: 116, y: 0 },
			...spikeRow(118, 3),
			{ type: 'portal_up', x: 130, y: 0.5 },
			saw(144, 4.2, 1.3, 0.58, 1.6, 0.56),
			{ type: 'portal_down', x: 158, y: 4.5 },
			coin(166, 2.2, 2),
			...spikeRow(172, 2),
			speedGate(184, 'speed_normal')
		]
	},
	{
		id: 'zero-drift',
		name: 'Zero Drift',
		difficulty: 'Expert',
		theme: 'cobalt-vault',
		tagline: 'Half-speed vault precision opening into an inverted glide tunnel.',
		mechanics: ['slow', 'glide', 'saws'],
		bpm: 142,
		length: 204,
		obstacles: [
			speedGate(12, 'speed_slow'),
			...spikeRow(22, 2),
			saw(34, 2.2, 1.4, 0.52, 0.2, 0.56),
			{ type: 'block', x: 46, y: 0, w: 4, h: 1 },
			coin(48, 2.8, 0),
			{ type: 'portal_glide', x: 58, y: 0, h: 7 },
			speedGate(66, 'speed_normal'),
			{ type: 'block', x: 78, y: 0, w: 4, h: 2.2 },
			{ type: 'block', x: 94, y: 4.3, w: 4, h: 2.7 },
			saw(108, 3.1, 1.6, 0.58, 1.1, 0.58),
			coin(108, 1.2, 1),
			{ type: 'block', x: 122, y: 0, w: 4, h: 2.4 },
			{ type: 'portal_cube', x: 136, y: 0, h: 7 },
			speedGate(144, 'speed_fast'),
			...spikeRow(156, 2),
			{ type: 'pad', x: 168, y: 0 },
			...spikeRow(170, 3),
			coin(180, 2.6, 2),
			...spikeRow(188, 2)
		]
	},
	{
		id: 'overdrive-yard',
		name: 'Overdrive Yard',
		difficulty: 'Expert',
		theme: 'carbon-overdrive',
		tagline: 'Turbo 1.5x sprints laced with flip rings and sweeping saw blades.',
		mechanics: ['turbo', 'flip-ring', 'saws'],
		bpm: 150,
		length: 218,
		obstacles: [
			...spikeRow(16, 2),
			speedGate(26, 'speed_turbo'),
			...spikeRow(40, 2),
			saw(54, 1.9, 1.2, 0.65, 0, 0.55),
			coin(54, 3.9, 0),
			speedGate(68, 'speed_normal'),
			{ type: 'ring_flip', x: 80, y: 1.9 },
			...spikeRow(94, 2, true),
			{ type: 'portal_down', x: 108, y: 4.5 },
			speedGate(118, 'speed_turbo'),
			{ type: 'pad', x: 130, y: 0 },
			...spikeRow(132, 3),
			coin(142, 2.8, 1),
			saw(152, 2.1, 1.3, 0.68, 1.5, 0.55),
			speedGate(164, 'speed_fast'),
			{ type: 'portal_up', x: 174, y: 0.5 },
			...spikeRow(188, 2, true),
			coin(194, 4.1, 2),
			{ type: 'portal_down', x: 202, y: 4.5 },
			speedGate(210, 'speed_normal')
		]
	},
	{
		id: 'zenith-protocol',
		name: 'Zenith Protocol',
		difficulty: 'Insane',
		theme: 'carbon-overdrive',
		tagline: 'Full-tempo mastery across Cube, Glide, Flip Rings, Saws, and all 4 speeds.',
		mechanics: ['glide', 'flip-ring', 'saws', 'turbo', 'slow'],
		bpm: 160,
		length: 242,
		obstacles: [
			...spikeRow(16, 2),
			speedGate(26, 'speed_fast'),
			...spikeRow(38, 2),
			{ type: 'ring_flip', x: 50, y: 1.8 },
			coin(60, 4.0, 0),
			...spikeRow(66, 2, true),
			{ type: 'portal_down', x: 78, y: 4.5 },
			speedGate(86, 'speed_slow'),
			{ type: 'portal_glide', x: 94, y: 0, h: 7 },
			{ type: 'block', x: 108, y: 0, w: 4, h: 2.2 },
			saw(122, 3.2, 1.7, 0.66, 0.4, 0.56),
			coin(122, 5.4, 1),
			{ type: 'block', x: 136, y: 4.2, w: 4, h: 2.8 },
			{ type: 'portal_cube', x: 150, y: 0, h: 7 },
			speedGate(158, 'speed_turbo'),
			{ type: 'pad', x: 170, y: 0 },
			...spikeRow(172, 3),
			saw(188, 2.0, 1.2, 0.72, 1.7, 0.54),
			{ type: 'portal_up', x: 200, y: 0.5 },
			...spikeRow(214, 2, true),
			coin(218, 4.0, 2),
			{ type: 'portal_down', x: 224, y: 4.5 },
			speedGate(232, 'speed_normal')
		]
	}
];
