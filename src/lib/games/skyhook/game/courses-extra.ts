import type { SkyhookCourseDefinition, SkyhookHazardBeam } from './courses.js';

function pulseGate(
	id: string,
	x: number,
	y: number,
	halfW: number,
	halfH: number,
	cycleSec: number,
	activeRatio: number,
	cyclePhase: number
): SkyhookHazardBeam {
	return { id, x, y, halfW, halfH, cycleSec, activeRatio, cyclePhase };
}

export const EXTRA_SKYHOOK_COURSES: readonly SkyhookCourseDefinition[] = [
	{
		id: 'monsoon-relay',
		levelNumber: 7,
		chapter: 'storm-orbit',
		biome: 'storm',
		mechanics: ['wind', 'pulse-gate', 'boost'],
		name: 'Monsoon Relay',
		tagline: 'Ride storm tailwinds straight through cycling pulse gates.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 12.6, y: -2.0 },
		finishX: 168,
		finishY: 8.2,
		finishRadius: 3.0,
		floorY: 23,
		ceilingY: -9.5,
		hookRange: 18.5,
		parTimes: { gold: 10.6, silver: 14.0, bronze: 20.0 },
		anchors: [
			{ id: 'mr1', x: 16, y: 2.0 },
			{ id: 'mr2', x: 34, y: 1.5 },
			{ id: 'mr3', x: 64, y: 1.8 },
			{ id: 'mr4', x: 84, y: 1.2 },
			{ id: 'mr5', x: 114, y: 1.6 },
			{ id: 'mr6', x: 134, y: 1.4 },
			{ id: 'mr7', x: 152, y: 1.8 }
		],
		boostRings: [
			{ id: 'mrb1', x: 25, y: 8.8, radius: 1.8, impulseX: 7.5, impulseY: -2.5 },
			{ id: 'mrb2', x: 96, y: 8.2, radius: 1.8, impulseX: 8.0, impulseY: -2.6 },
			{ id: 'mrb3', x: 143, y: 8.2, radius: 1.85, impulseX: 8.2, impulseY: -1.8 }
		],
		bouncePads: [
			{ id: 'mrp1', x: 50, y: 18.2, halfW: 3.4, halfH: 0.45, bounceSpeed: 16.5 },
			{ id: 'mrp2', x: 100, y: 18.2, halfW: 3.4, halfH: 0.45, bounceSpeed: 16.8 },
			{ id: 'mrp3', x: 142, y: 18.2, halfW: 3.2, halfH: 0.45, bounceSpeed: 16.6 }
		],
		hazards: [
			pulseGate('mrh1', 49, 10.0, 0.9, 5.2, 2.6, 0.42, 0.0),
			pulseGate('mrh2', 92, 9.6, 0.9, 5.4, 2.4, 0.45, 0.9),
			pulseGate('mrh3', 129, 9.8, 0.9, 5.2, 2.2, 0.44, 1.4)
		],
		updrafts: [
			{ id: 'mru1', x: 48, y: 10.2, halfW: 8.5, halfH: 8.0, liftAccel: 0, forceX: 16, forceY: -18 },
			{ id: 'mru2', x: 99, y: 10.0, halfW: 8.5, halfH: 8.2, liftAccel: 0, forceX: 18, forceY: -19 },
			{ id: 'mru3', x: 126, y: 10.2, halfW: 7.0, halfH: 7.8, liftAccel: 0, forceX: 14, forceY: -16 }
		],
		gravityZones: [],
		relics: [
			{ id: 'mrr0', x: 30, y: 5.5, bitIndex: 0 },
			{ id: 'mrr1', x: 74, y: 6.2, bitIndex: 1 },
			{ id: 'mrr2', x: 124, y: 5.6, bitIndex: 2 }
		]
	},
	{
		id: 'crane-yard',
		levelNumber: 8,
		chapter: 'storm-orbit',
		biome: 'foundry',
		mechanics: ['moving-anchor', 'bounce', 'boost'],
		name: 'Crane Yard',
		tagline: 'Time your catches across sliding overhead gantry cranes.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 12.8, y: -2.2 },
		finishX: 180,
		finishY: 8.0,
		finishRadius: 3.0,
		floorY: 23.5,
		ceilingY: -9.5,
		hookRange: 19.0,
		parTimes: { gold: 11.4, silver: 15.0, bronze: 21.5 },
		anchors: [
			{ id: 'cy1', x: 16, y: 2.0 },
			{ id: 'cy2', x: 35, y: 1.5, ampX: 3.6, ampY: 0, freqHz: 0.42, phaseOffset: 0 },
			{ id: 'cy3', x: 56, y: 2.2, ampX: 0, ampY: 2.0, freqHz: 0.48, phaseOffset: 1.1 },
			{ id: 'cy4', x: 78, y: 1.4, ampX: 4.0, ampY: 0, freqHz: 0.45, phaseOffset: 2.2 },
			{ id: 'cy5', x: 99, y: 1.9 },
			{ id: 'cy6', x: 120, y: 1.4, ampX: 4.2, ampY: 0, freqHz: 0.5, phaseOffset: 0.6 },
			{ id: 'cy7', x: 142, y: 2.0, ampX: 0, ampY: 2.2, freqHz: 0.46, phaseOffset: 1.9 },
			{ id: 'cy8', x: 162, y: 1.5 }
		],
		boostRings: [
			{ id: 'cyb1', x: 46, y: 8.8, radius: 1.8, impulseX: 7.4, impulseY: -2.8 },
			{ id: 'cyb2', x: 109, y: 8.4, radius: 1.8, impulseX: 7.8, impulseY: -3.0 },
			{ id: 'cyb3', x: 170, y: 8.2, radius: 1.85, impulseX: 8.0, impulseY: -2.0 }
		],
		bouncePads: [
			{ id: 'cyp1', x: 46, y: 18.4, halfW: 3.2, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'cyp2', x: 89, y: 18.4, halfW: 3.2, halfH: 0.45, bounceSpeed: 17.2 },
			{ id: 'cyp3', x: 132, y: 18.4, halfW: 3.2, halfH: 0.45, bounceSpeed: 17.2 }
		],
		hazards: [
			{ id: 'cyh1', x: 36, y: 14.5, halfW: 1.2, halfH: 2.2 },
			{
				id: 'cyh2',
				x: 78,
				y: 14.2,
				halfW: 1.2,
				halfH: 2.4,
				ampX: 1.6,
				freqHz: 0.5,
				phaseOffset: 0
			},
			{
				id: 'cyh3',
				x: 120,
				y: 14.2,
				halfW: 1.2,
				halfH: 2.4,
				ampX: 1.8,
				freqHz: 0.55,
				phaseOffset: 1.8
			},
			{ id: 'cyh4', x: 152, y: 14.4, halfW: 1.15, halfH: 2.2 }
		],
		updrafts: [],
		gravityZones: [],
		relics: [
			{ id: 'cyr0', x: 35, y: 6.2, bitIndex: 0 },
			{ id: 'cyr1', x: 90, y: 5.4, bitIndex: 1 },
			{ id: 'cyr2', x: 142, y: 6.0, bitIndex: 2 }
		]
	},
	{
		id: 'frostline-chute',
		levelNumber: 9,
		chapter: 'storm-orbit',
		biome: 'glacier',
		mechanics: ['turbo-anchor', 'wind', 'moving-beam'],
		name: 'Frostline Chute',
		tagline: 'Snap off turbo ice pylons through brisk alpine crosswinds.',
		start: { x: 4, y: 8.5 },
		initialVelocity: { x: 13.0, y: -1.8 },
		finishX: 192,
		finishY: 11.0,
		finishRadius: 3.1,
		floorY: 24,
		ceilingY: -9.5,
		hookRange: 19.0,
		parTimes: { gold: 11.2, silver: 14.8, bronze: 21.0 },
		anchors: [
			{ id: 'fc1', x: 16, y: 1.6, boostMultiplier: 1.28 },
			{ id: 'fc2', x: 38, y: 2.2 },
			{ id: 'fc3', x: 62, y: 1.2, boostMultiplier: 1.32 },
			{ id: 'fc4', x: 88, y: 2.4 },
			{ id: 'fc5', x: 112, y: 1.5, boostMultiplier: 1.34 },
			{ id: 'fc6', x: 138, y: 2.6 },
			{ id: 'fc7', x: 162, y: 2.0, boostMultiplier: 1.3 }
		],
		boostRings: [
			{ id: 'fcb1', x: 27, y: 9.0, radius: 1.85, impulseX: 7.5, impulseY: -2.0 },
			{ id: 'fcb2', x: 75, y: 9.4, radius: 1.85, impulseX: 8.0, impulseY: -2.4 },
			{ id: 'fcb3', x: 125, y: 10.2, radius: 1.85, impulseX: 8.2, impulseY: -2.2 },
			{ id: 'fcb4', x: 176, y: 10.8, radius: 1.9, impulseX: 8.4, impulseY: -1.5 }
		],
		bouncePads: [
			{ id: 'fcp1', x: 50, y: 18.8, halfW: 3.3, halfH: 0.45, bounceSpeed: 17.2 },
			{ id: 'fcp2', x: 100, y: 18.8, halfW: 3.3, halfH: 0.45, bounceSpeed: 17.4 },
			{ id: 'fcp3', x: 150, y: 18.8, halfW: 3.4, halfH: 0.45, bounceSpeed: 17.4 }
		],
		hazards: [
			{
				id: 'fch1',
				x: 40,
				y: 14.0,
				halfW: 1.15,
				halfH: 2.3,
				ampY: 2.2,
				freqHz: 0.5,
				phaseOffset: 0
			},
			{
				id: 'fch2',
				x: 90,
				y: 13.8,
				halfW: 1.15,
				halfH: 2.5,
				ampY: 2.4,
				freqHz: 0.56,
				phaseOffset: 1.4
			},
			{
				id: 'fch3',
				x: 140,
				y: 14.2,
				halfW: 1.2,
				halfH: 2.4,
				ampY: 2.2,
				freqHz: 0.58,
				phaseOffset: 2.6
			}
		],
		updrafts: [
			{ id: 'fcu1', x: 50, y: 10.5, halfW: 7.0, halfH: 8.5, liftAccel: 0, forceX: 15, forceY: -12 },
			{ id: 'fcu2', x: 150, y: 11.2, halfW: 7.0, halfH: 8.5, liftAccel: 0, forceX: 18, forceY: -14 }
		],
		gravityZones: [],
		relics: [
			{ id: 'fcr0', x: 27, y: 5.2, bitIndex: 0 },
			{ id: 'fcr1', x: 76, y: 5.8, bitIndex: 1 },
			{ id: 'fcr2', x: 130, y: 6.4, bitIndex: 2 }
		]
	},
	{
		id: 'pulse-conduit',
		levelNumber: 10,
		chapter: 'storm-orbit',
		biome: 'storm',
		mechanics: ['pulse-gate', 'breakaway', 'moving-beam'],
		name: 'Pulse Conduit',
		tagline: 'Release crumbling pylons in sync with rhythmic laser gates.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 13.0, y: -2.2 },
		finishX: 196,
		finishY: 8.0,
		finishRadius: 3.0,
		floorY: 23.5,
		ceilingY: -9.5,
		hookRange: 19.0,
		parTimes: { gold: 12.2, silver: 16.0, bronze: 22.8 },
		anchors: [
			{ id: 'pc1', x: 16, y: 2.0 },
			{ id: 'pc2', x: 35, y: 1.0, breakawaySec: 1.25 },
			{ id: 'pc3', x: 55, y: 2.0 },
			{ id: 'pc4', x: 76, y: 0.9, breakawaySec: 1.15 },
			{ id: 'pc5', x: 98, y: 1.8 },
			{ id: 'pc6', x: 119, y: 0.9, breakawaySec: 1.15 },
			{ id: 'pc7', x: 141, y: 1.9 },
			{ id: 'pc8', x: 162, y: 1.0, breakawaySec: 1.2 },
			{ id: 'pc9', x: 180, y: 1.5 }
		],
		boostRings: [
			{ id: 'pcb1', x: 25, y: 8.8, radius: 1.75, impulseX: 7.6, impulseY: -3.0 },
			{ id: 'pcb2', x: 66, y: 8.6, radius: 1.75, impulseX: 7.8, impulseY: -3.2 },
			{ id: 'pcb3', x: 109, y: 8.4, radius: 1.75, impulseX: 8.0, impulseY: -3.2 },
			{ id: 'pcb4', x: 152, y: 8.2, radius: 1.75, impulseX: 8.2, impulseY: -3.0 }
		],
		bouncePads: [
			{ id: 'pcp1', x: 45, y: 18.4, halfW: 3.1, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'pcp2', x: 87, y: 18.4, halfW: 3.1, halfH: 0.45, bounceSpeed: 17.2 },
			{ id: 'pcp3', x: 130, y: 18.4, halfW: 3.1, halfH: 0.45, bounceSpeed: 17.2 },
			{ id: 'pcp4', x: 171, y: 18.4, halfW: 3.1, halfH: 0.45, bounceSpeed: 17.0 }
		],
		hazards: [
			pulseGate('pch1', 42, 9.6, 0.9, 5.2, 2.2, 0.44, 0.0),
			pulseGate('pch2', 84, 9.4, 0.9, 5.4, 2.1, 0.46, 0.7),
			pulseGate('pch3', 126, 9.4, 0.9, 5.4, 2.0, 0.46, 1.3),
			pulseGate('pch4', 166, 9.6, 0.9, 5.2, 2.0, 0.45, 0.3)
		],
		updrafts: [],
		gravityZones: [],
		relics: [
			{ id: 'pcr0', x: 35, y: 5.5, bitIndex: 0 },
			{ id: 'pcr1', x: 98, y: 5.8, bitIndex: 1 },
			{ id: 'pcr2', x: 162, y: 5.6, bitIndex: 2 }
		]
	},
	{
		id: 'zero-g-causeway',
		levelNumber: 11,
		chapter: 'storm-orbit',
		biome: 'orbital',
		mechanics: ['gravity', 'boost', 'moving-anchor'],
		name: 'Zero-G Causeway',
		tagline: 'Float across low-gravity spans then whip through heavy dive chambers.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 13.0, y: -2.0 },
		finishX: 204,
		finishY: 8.0,
		finishRadius: 3.0,
		floorY: 23.5,
		ceilingY: -10.0,
		hookRange: 19.5,
		parTimes: { gold: 12.6, silver: 16.5, bronze: 23.5 },
		anchors: [
			{ id: 'zg1', x: 16, y: 2.0 },
			{ id: 'zg2', x: 48, y: 1.6 },
			{ id: 'zg3', x: 74, y: 1.4, ampX: 3.0, ampY: 0, freqHz: 0.45, phaseOffset: 0 },
			{ id: 'zg4', x: 108, y: 1.2, boostMultiplier: 1.28 },
			{ id: 'zg5', x: 138, y: 1.8 },
			{ id: 'zg6', x: 166, y: 1.3, ampX: 0, ampY: 2.0, freqHz: 0.5, phaseOffset: 1.1 },
			{ id: 'zg7', x: 188, y: 1.6 }
		],
		boostRings: [
			{ id: 'zgb1', x: 26, y: 8.8, radius: 1.85, impulseX: 7.5, impulseY: -1.8 },
			{ id: 'zgb2', x: 88, y: 8.2, radius: 1.8, impulseX: 8.2, impulseY: -2.5 },
			{ id: 'zgb3', x: 152, y: 8.4, radius: 1.8, impulseX: 8.0, impulseY: -2.4 }
		],
		bouncePads: [
			{ id: 'zgp1', x: 62, y: 18.4, halfW: 3.2, halfH: 0.45, bounceSpeed: 17.5 },
			{ id: 'zgp2', x: 124, y: 18.4, halfW: 3.2, halfH: 0.45, bounceSpeed: 17.8 },
			{ id: 'zgp3', x: 176, y: 18.4, halfW: 3.2, halfH: 0.45, bounceSpeed: 17.2 }
		],
		hazards: [
			{ id: 'zgh1', x: 38, y: 14.2, halfW: 1.2, halfH: 2.2 },
			{
				id: 'zgh2',
				x: 92,
				y: 13.6,
				halfW: 1.15,
				halfH: 2.4,
				ampY: 2.2,
				freqHz: 0.55,
				phaseOffset: 0.6
			},
			{ id: 'zgh3', x: 152, y: 14.2, halfW: 1.2, halfH: 2.2 }
		],
		updrafts: [],
		gravityZones: [
			{ id: 'zgg1', x: 36, y: 8.5, halfW: 13, halfH: 10.5, gravityScale: 0.42 },
			{ id: 'zgg2', x: 96, y: 8.5, halfW: 9, halfH: 10.5, gravityScale: 1.38 },
			{ id: 'zgg3', x: 138, y: 8.5, halfW: 12, halfH: 10.5, gravityScale: 0.45 }
		],
		relics: [
			{ id: 'zgr0', x: 36, y: 4.5, bitIndex: 0 },
			{ id: 'zgr1', x: 96, y: 12.2, bitIndex: 1 },
			{ id: 'zgr2', x: 138, y: 4.8, bitIndex: 2 }
		]
	},
	{
		id: 'apex-citadel',
		levelNumber: 12,
		chapter: 'storm-orbit',
		biome: 'orbital',
		mechanics: ['moving-anchor', 'pulse-gate', 'wind', 'gravity', 'turbo-anchor'],
		name: 'Apex Citadel',
		tagline: 'Chain every hazard—gantry swings, pulse gates, wind gusts, and shifting gravity.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 13.4, y: -2.3 },
		finishX: 222,
		finishY: 7.8,
		finishRadius: 3.1,
		floorY: 24,
		ceilingY: -10.5,
		hookRange: 19.5,
		parTimes: { gold: 13.8, silver: 18.0, bronze: 25.5 },
		anchors: [
			{ id: 'ac1', x: 16, y: 1.9, boostMultiplier: 1.25 },
			{ id: 'ac2', x: 36, y: 1.2, breakawaySec: 1.1 },
			{ id: 'ac3', x: 64, y: 1.6, ampX: 3.2, ampY: 0, freqHz: 0.48, phaseOffset: 0 },
			{ id: 'ac4', x: 92, y: 1.0, breakawaySec: 1.05, boostMultiplier: 1.28 },
			{ id: 'ac5', x: 122, y: 1.5, ampX: 0, ampY: 2.0, freqHz: 0.52, phaseOffset: 1.0 },
			{ id: 'ac6', x: 150, y: 1.2, breakawaySec: 1.0 },
			{ id: 'ac7', x: 178, y: 1.5, ampX: 3.4, ampY: 0, freqHz: 0.5, phaseOffset: 2.0 },
			{ id: 'ac8', x: 204, y: 1.4, boostMultiplier: 1.3 }
		],
		boostRings: [
			{ id: 'acb1', x: 26, y: 8.6, radius: 1.75, impulseX: 8.0, impulseY: -3.0 },
			{ id: 'acb2', x: 78, y: 8.2, radius: 1.75, impulseX: 8.2, impulseY: -3.2 },
			{ id: 'acb3', x: 136, y: 8.0, radius: 1.75, impulseX: 8.2, impulseY: -2.8 },
			{ id: 'acb4', x: 192, y: 7.8, radius: 1.85, impulseX: 8.5, impulseY: -2.2 }
		],
		bouncePads: [
			{ id: 'acp1', x: 50, y: 18.8, halfW: 3.0, halfH: 0.45, bounceSpeed: 17.5 },
			{ id: 'acp2', x: 108, y: 18.8, halfW: 3.0, halfH: 0.45, bounceSpeed: 17.8 },
			{ id: 'acp3', x: 164, y: 18.8, halfW: 3.0, halfH: 0.45, bounceSpeed: 17.8 }
		],
		hazards: [
			pulseGate('ach1', 44, 9.6, 0.9, 5.2, 2.2, 0.44, 0.0),
			{
				id: 'ach2',
				x: 82,
				y: 13.6,
				halfW: 1.15,
				halfH: 2.4,
				ampX: 1.8,
				freqHz: 0.62,
				phaseOffset: 0.8
			},
			pulseGate('ach3', 132, 9.2, 0.9, 5.4, 2.0, 0.45, 1.1),
			{
				id: 'ach4',
				x: 168,
				y: 13.4,
				halfW: 1.15,
				halfH: 2.4,
				ampY: 2.4,
				freqHz: 0.65,
				phaseOffset: 2.0
			},
			pulseGate('ach5', 198, 9.4, 0.9, 5.0, 2.1, 0.42, 0.4)
		],
		updrafts: [
			{ id: 'acu1', x: 52, y: 10.2, halfW: 7.5, halfH: 8.5, liftAccel: 0, forceX: 16, forceY: -20 }
		],
		gravityZones: [
			{ id: 'acg1', x: 112, y: 8.5, halfW: 11, halfH: 10.5, gravityScale: 0.46 },
			{ id: 'acg2', x: 162, y: 8.5, halfW: 9, halfH: 10.5, gravityScale: 1.32 }
		],
		relics: [
			{ id: 'acr0', x: 52, y: 5.0, bitIndex: 0 },
			{ id: 'acr1', x: 112, y: 4.8, bitIndex: 1 },
			{ id: 'acr2', x: 186, y: 5.2, bitIndex: 2 }
		]
	}
];
