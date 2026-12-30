import { EXTRA_SKYHOOK_COURSES } from './courses-extra.js';

export type SkyhookCourseId =
	| 'windmill-span'
	| 'clockwork-viaduct'
	| 'summit-relay'
	| 'breeze-canyon'
	| 'pendulum-foundry'
	| 'spire-gauntlet'
	| 'monsoon-relay'
	| 'crane-yard'
	| 'frostline-chute'
	| 'pulse-conduit'
	| 'zero-g-causeway'
	| 'apex-citadel';

export type SkyhookChapterId = 'valley-line' | 'thermal-drift' | 'storm-orbit';

export type SkyhookBiomeId =
	| 'meadow'
	| 'viaduct'
	| 'alpine'
	| 'canyon'
	| 'foundry'
	| 'spire'
	| 'storm'
	| 'glacier'
	| 'orbital';

export type SkyhookMechanicTag =
	| 'boost'
	| 'bounce'
	| 'updraft'
	| 'wind'
	| 'breakaway'
	| 'moving-beam'
	| 'moving-anchor'
	| 'pulse-gate'
	| 'gravity'
	| 'turbo-anchor';

export type SkyhookMedal = 'none' | 'bronze' | 'silver' | 'gold';

export interface SkyhookVec2 {
	readonly x: number;
	readonly y: number;
}

export interface SkyhookAnchorNode {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly radius?: number;
	readonly breakawaySec?: number;
	readonly ampX?: number;
	readonly ampY?: number;
	readonly freqHz?: number;
	readonly phaseOffset?: number;
	readonly boostMultiplier?: number;
}

export interface SkyhookBoostRing {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly radius: number;
	readonly impulseX: number;
	readonly impulseY: number;
}

export interface SkyhookBouncePad {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly halfW: number;
	readonly halfH: number;
	readonly bounceSpeed: number;
}

export interface SkyhookHazardBeam {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly halfW: number;
	readonly halfH: number;
	readonly ampX?: number;
	readonly ampY?: number;
	readonly freqHz?: number;
	readonly phaseOffset?: number;
	readonly cycleSec?: number;
	readonly activeRatio?: number;
	readonly cyclePhase?: number;
}

export interface SkyhookUpdraftZone {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly halfW: number;
	readonly halfH: number;
	readonly liftAccel: number;
	readonly forceX?: number;
	readonly forceY?: number;
}

export interface SkyhookGravityZone {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly halfW: number;
	readonly halfH: number;
	readonly gravityScale: number;
}

export interface SkyhookRelicCore {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly bitIndex: 0 | 1 | 2;
}

export interface SkyhookParTimes {
	readonly gold: number;
	readonly silver: number;
	readonly bronze: number;
}

export interface SkyhookCourseDefinition {
	readonly id: SkyhookCourseId;
	readonly levelNumber: number;
	readonly chapter: SkyhookChapterId;
	readonly biome: SkyhookBiomeId;
	readonly mechanics: readonly SkyhookMechanicTag[];
	readonly name: string;
	readonly tagline: string;
	readonly start: SkyhookVec2;
	readonly initialVelocity: SkyhookVec2;
	readonly finishX: number;
	readonly finishY: number;
	readonly finishRadius: number;
	readonly floorY: number;
	readonly ceilingY: number;
	readonly hookRange: number;
	readonly parTimes: SkyhookParTimes;
	readonly anchors: readonly SkyhookAnchorNode[];
	readonly boostRings: readonly SkyhookBoostRing[];
	readonly bouncePads: readonly SkyhookBouncePad[];
	readonly hazards: readonly SkyhookHazardBeam[];
	readonly updrafts: readonly SkyhookUpdraftZone[];
	readonly gravityZones: readonly SkyhookGravityZone[];
	readonly relics: readonly SkyhookRelicCore[];
}

function beam(
	id: string,
	x: number,
	y: number,
	halfW: number,
	halfH: number,
	ampX: number,
	ampY: number,
	freqHz: number,
	phaseOffset: number
): SkyhookHazardBeam {
	return { id, x, y, halfW, halfH, ampX, ampY, freqHz, phaseOffset };
}

const BASE_SKYHOOK_COURSES: readonly SkyhookCourseDefinition[] = [
	{
		id: 'windmill-span',
		levelNumber: 1,
		chapter: 'valley-line',
		biome: 'meadow',
		mechanics: ['boost', 'bounce'],
		name: 'Windmill Span',
		tagline: 'Clean pendulum arcs over rolling valley gusts.',
		start: { x: 4, y: 8 },
		initialVelocity: { x: 11.5, y: -2.0 },
		finishX: 108,
		finishY: 9,
		finishRadius: 2.8,
		floorY: 22,
		ceilingY: -8,
		hookRange: 17,
		parTimes: { gold: 7.2, silver: 9.8, bronze: 14.0 },
		anchors: [
			{ id: 'w1', x: 14, y: 2.5 },
			{ id: 'w2', x: 29, y: 2.0 },
			{ id: 'w3', x: 45, y: 1.5 },
			{ id: 'w4', x: 61, y: 2.2 },
			{ id: 'w5', x: 77, y: 1.6 },
			{ id: 'w6', x: 93, y: 2.0 }
		],
		boostRings: [
			{ id: 'wb1', x: 37, y: 9.5, radius: 1.8, impulseX: 6.5, impulseY: -3.2 },
			{ id: 'wb2', x: 69, y: 9.2, radius: 1.8, impulseX: 7.0, impulseY: -3.0 },
			{ id: 'wb3', x: 98, y: 8.8, radius: 1.9, impulseX: 7.5, impulseY: -1.5 }
		],
		bouncePads: [
			{ id: 'wp1', x: 23, y: 17.5, halfW: 3.4, halfH: 0.45, bounceSpeed: 15.5 },
			{ id: 'wp2', x: 54, y: 17.5, halfW: 3.4, halfH: 0.45, bounceSpeed: 15.8 },
			{ id: 'wp3', x: 85, y: 17.5, halfW: 3.6, halfH: 0.45, bounceSpeed: 16.0 }
		],
		hazards: [
			{ id: 'wh1', x: 39, y: 15.8, halfW: 1.2, halfH: 1.8 },
			{ id: 'wh2', x: 71, y: 15.6, halfW: 1.3, halfH: 1.9 }
		],
		updrafts: [],
		gravityZones: [],
		relics: [
			{ id: 'wr0', x: 37, y: 5.5, bitIndex: 0 },
			{ id: 'wr1', x: 69, y: 5.2, bitIndex: 1 },
			{ id: 'wr2', x: 96, y: 5.4, bitIndex: 2 }
		]
	},
	{
		id: 'clockwork-viaduct',
		levelNumber: 2,
		chapter: 'valley-line',
		biome: 'viaduct',
		mechanics: ['boost', 'bounce'],
		name: 'Clockwork Viaduct',
		tagline: 'Thread narrow masonry spans and chain mid-air boosts.',
		start: { x: 4, y: 9 },
		initialVelocity: { x: 12.2, y: -2.2 },
		finishX: 132,
		finishY: 8.5,
		finishRadius: 2.8,
		floorY: 22.5,
		ceilingY: -8.5,
		hookRange: 17.5,
		parTimes: { gold: 8.8, silver: 11.6, bronze: 16.5 },
		anchors: [
			{ id: 'c1', x: 15, y: 2.0 },
			{ id: 'c2', x: 31, y: 1.2 },
			{ id: 'c3', x: 47, y: 2.6 },
			{ id: 'c4', x: 64, y: 1.0 },
			{ id: 'c5', x: 80, y: 2.2 },
			{ id: 'c6', x: 97, y: 1.3 },
			{ id: 'c7', x: 114, y: 1.8 }
		],
		boostRings: [
			{ id: 'cb1', x: 23, y: 9.0, radius: 1.75, impulseX: 7.2, impulseY: -2.8 },
			{ id: 'cb2', x: 56, y: 8.8, radius: 1.75, impulseX: 7.5, impulseY: -3.4 },
			{ id: 'cb3', x: 89, y: 9.0, radius: 1.75, impulseX: 7.6, impulseY: -3.0 },
			{ id: 'cb4', x: 120, y: 8.5, radius: 1.85, impulseX: 8.0, impulseY: -1.6 }
		],
		bouncePads: [
			{ id: 'cp1', x: 39, y: 17.8, halfW: 3.1, halfH: 0.45, bounceSpeed: 16.2 },
			{ id: 'cp2', x: 73, y: 17.8, halfW: 3.1, halfH: 0.45, bounceSpeed: 16.5 },
			{ id: 'cp3', x: 106, y: 17.8, halfW: 3.2, halfH: 0.45, bounceSpeed: 16.4 }
		],
		hazards: [
			{ id: 'ch1', x: 32, y: 13.8, halfW: 1.15, halfH: 2.2 },
			{ id: 'ch2', x: 65, y: 13.5, halfW: 1.15, halfH: 2.4 },
			{ id: 'ch3', x: 99, y: 13.8, halfW: 1.2, halfH: 2.2 }
		],
		updrafts: [],
		gravityZones: [],
		relics: [
			{ id: 'cr0', x: 39, y: 5.2, bitIndex: 0 },
			{ id: 'cr1', x: 73, y: 5.0, bitIndex: 1 },
			{ id: 'cr2', x: 106, y: 5.4, bitIndex: 2 }
		]
	},
	{
		id: 'summit-relay',
		levelNumber: 3,
		chapter: 'valley-line',
		biome: 'alpine',
		mechanics: ['boost', 'bounce'],
		name: 'Summit Relay',
		tagline: 'Precision high-altitude swings past spire turbines.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 12.8, y: -2.5 },
		finishX: 156,
		finishY: 8.0,
		finishRadius: 2.9,
		floorY: 23,
		ceilingY: -9,
		hookRange: 18,
		parTimes: { gold: 10.2, silver: 13.4, bronze: 19.0 },
		anchors: [
			{ id: 's1', x: 15, y: 2.2 },
			{ id: 's2', x: 32, y: 0.8 },
			{ id: 's3', x: 49, y: 2.0 },
			{ id: 's4', x: 67, y: 0.6 },
			{ id: 's5', x: 85, y: 1.9 },
			{ id: 's6', x: 103, y: 0.9 },
			{ id: 's7', x: 121, y: 1.7 },
			{ id: 's8', x: 139, y: 1.2 }
		],
		boostRings: [
			{ id: 'sb1', x: 24, y: 8.6, radius: 1.7, impulseX: 7.6, impulseY: -3.2 },
			{ id: 'sb2', x: 58, y: 8.4, radius: 1.7, impulseX: 7.8, impulseY: -3.6 },
			{ id: 'sb3', x: 94, y: 8.2, radius: 1.7, impulseX: 8.0, impulseY: -3.2 },
			{ id: 'sb4', x: 130, y: 8.0, radius: 1.75, impulseX: 8.2, impulseY: -2.8 }
		],
		bouncePads: [
			{ id: 'sp1', x: 41, y: 18.0, halfW: 2.9, halfH: 0.45, bounceSpeed: 16.8 },
			{ id: 'sp2', x: 76, y: 18.0, halfW: 2.9, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'sp3', x: 112, y: 18.0, halfW: 3.0, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'sp4', x: 147, y: 17.8, halfW: 3.0, halfH: 0.45, bounceSpeed: 16.5 }
		],
		hazards: [
			{ id: 'sh1', x: 33, y: 13.4, halfW: 1.1, halfH: 2.5 },
			{ id: 'sh2', x: 68, y: 13.0, halfW: 1.15, halfH: 2.6 },
			{ id: 'sh3', x: 104, y: 13.2, halfW: 1.15, halfH: 2.5 },
			{ id: 'sh4', x: 139, y: 13.6, halfW: 1.15, halfH: 2.3 }
		],
		updrafts: [],
		gravityZones: [],
		relics: [
			{ id: 'sr0', x: 41, y: 4.8, bitIndex: 0 },
			{ id: 'sr1', x: 85, y: 5.2, bitIndex: 1 },
			{ id: 'sr2', x: 130, y: 4.6, bitIndex: 2 }
		]
	},
	{
		id: 'breeze-canyon',
		levelNumber: 4,
		chapter: 'thermal-drift',
		biome: 'canyon',
		mechanics: ['updraft', 'moving-beam'],
		name: 'Breeze Canyon',
		tagline: 'Ride rising canyon thermals across wide aerial gaps.',
		start: { x: 4, y: 10 },
		initialVelocity: { x: 12.4, y: -2.1 },
		finishX: 172,
		finishY: 7.5,
		finishRadius: 3.0,
		floorY: 23,
		ceilingY: -9.5,
		hookRange: 18.5,
		parTimes: { gold: 11.2, silver: 14.6, bronze: 20.5 },
		anchors: [
			{ id: 'b1', x: 16, y: 2.2 },
			{ id: 'b2', x: 51, y: 1.4 },
			{ id: 'b3', x: 69, y: 2.0 },
			{ id: 'b4', x: 106, y: 1.2 },
			{ id: 'b5', x: 124, y: 1.8 },
			{ id: 'b6', x: 156, y: 1.4 }
		],
		boostRings: [
			{ id: 'bb1', x: 24, y: 8.8, radius: 1.8, impulseX: 7.2, impulseY: -2.6 },
			{ id: 'bb2', x: 78, y: 8.6, radius: 1.8, impulseX: 7.6, impulseY: -2.8 },
			{ id: 'bb3', x: 133, y: 8.2, radius: 1.85, impulseX: 8.0, impulseY: -2.4 }
		],
		bouncePads: [
			{ id: 'bp1', x: 60, y: 18.2, halfW: 3.2, halfH: 0.45, bounceSpeed: 16.4 },
			{ id: 'bp2', x: 115, y: 18.2, halfW: 3.2, halfH: 0.45, bounceSpeed: 16.6 }
		],
		hazards: [
			beam('bh1', 52, 13.0, 1.15, 2.1, 0, 2.2, 0.45, 0),
			beam('bh2', 107, 12.8, 1.15, 2.2, 0, 2.4, 0.5, 1.5),
			beam('bh3', 149, 13.2, 1.2, 2.1, 0, 2.2, 0.52, 3.1)
		],
		updrafts: [
			{ id: 'bu1', x: 35, y: 11.0, halfW: 6.0, halfH: 8.5, liftAccel: 27 },
			{ id: 'bu2', x: 89, y: 10.5, halfW: 6.2, halfH: 8.8, liftAccel: 28 },
			{ id: 'bu3', x: 140, y: 10.2, halfW: 6.0, halfH: 8.8, liftAccel: 28 }
		],
		gravityZones: [],
		relics: [
			{ id: 'br0', x: 35, y: 5.4, bitIndex: 0 },
			{ id: 'br1', x: 89, y: 5.0, bitIndex: 1 },
			{ id: 'br2', x: 140, y: 4.8, bitIndex: 2 }
		]
	},
	{
		id: 'pendulum-foundry',
		levelNumber: 5,
		chapter: 'thermal-drift',
		biome: 'foundry',
		mechanics: ['breakaway', 'moving-beam'],
		name: 'Pendulum Foundry',
		tagline: 'Release off breakaway pylons before timers snap past swaying beams.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 12.8, y: -2.3 },
		finishX: 186,
		finishY: 8.0,
		finishRadius: 3.0,
		floorY: 23.5,
		ceilingY: -9.5,
		hookRange: 18.5,
		parTimes: { gold: 12.0, silver: 15.8, bronze: 22.0 },
		anchors: [
			{ id: 'p1', x: 16, y: 2.0 },
			{ id: 'p2', x: 34, y: 1.0, breakawaySec: 1.35 },
			{ id: 'p3', x: 52, y: 2.1 },
			{ id: 'p4', x: 70, y: 0.9, breakawaySec: 1.2 },
			{ id: 'p5', x: 89, y: 1.8 },
			{ id: 'p6', x: 108, y: 0.8, breakawaySec: 1.15 },
			{ id: 'p7', x: 127, y: 1.9 },
			{ id: 'p8', x: 146, y: 1.0, breakawaySec: 1.1 },
			{ id: 'p9', x: 166, y: 1.5 }
		],
		boostRings: [
			{ id: 'pb1', x: 25, y: 8.8, radius: 1.75, impulseX: 7.5, impulseY: -3.0 },
			{ id: 'pb2', x: 61, y: 8.4, radius: 1.75, impulseX: 7.8, impulseY: -3.2 },
			{ id: 'pb3', x: 99, y: 8.4, radius: 1.75, impulseX: 8.0, impulseY: -3.2 },
			{ id: 'pb4', x: 137, y: 8.2, radius: 1.75, impulseX: 8.2, impulseY: -3.0 },
			{ id: 'pb5', x: 174, y: 8.2, radius: 1.85, impulseX: 8.2, impulseY: -2.0 }
		],
		bouncePads: [
			{ id: 'pp1', x: 43, y: 18.2, halfW: 3.0, halfH: 0.45, bounceSpeed: 16.8 },
			{ id: 'pp2', x: 80, y: 18.2, halfW: 3.0, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'pp3', x: 118, y: 18.2, halfW: 3.0, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'pp4', x: 156, y: 18.2, halfW: 3.0, halfH: 0.45, bounceSpeed: 16.8 }
		],
		hazards: [
			beam('ph1', 35, 13.5, 1.1, 2.3, 1.8, 0, 0.55, 0),
			beam('ph2', 71, 13.0, 1.1, 2.4, 0, 2.4, 0.6, 1.2),
			beam('ph3', 109, 13.2, 1.15, 2.3, 2.0, 0, 0.62, 2.4),
			beam('ph4', 147, 13.4, 1.15, 2.4, 0, 2.5, 0.65, 0.7)
		],
		updrafts: [],
		gravityZones: [],
		relics: [
			{ id: 'pr0', x: 43, y: 5.2, bitIndex: 0 },
			{ id: 'pr1', x: 99, y: 4.8, bitIndex: 1 },
			{ id: 'pr2', x: 156, y: 5.0, bitIndex: 2 }
		]
	},
	{
		id: 'spire-gauntlet',
		levelNumber: 6,
		chapter: 'thermal-drift',
		biome: 'spire',
		mechanics: ['updraft', 'breakaway', 'moving-beam'],
		name: 'Spire Gauntlet',
		tagline: 'Thread thermals, timed pylons, and sweeping turbine gates.',
		start: { x: 4, y: 9.5 },
		initialVelocity: { x: 13.0, y: -2.4 },
		finishX: 204,
		finishY: 7.5,
		finishRadius: 3.0,
		floorY: 23.5,
		ceilingY: -10.0,
		hookRange: 19.0,
		parTimes: { gold: 13.2, silver: 17.2, bronze: 24.0 },
		anchors: [
			{ id: 'g1', x: 16, y: 2.0 },
			{ id: 'g2', x: 34, y: 0.9, breakawaySec: 1.2 },
			{ id: 'g3', x: 69, y: 1.6 },
			{ id: 'g4', x: 88, y: 0.7, breakawaySec: 1.05 },
			{ id: 'g5', x: 107, y: 1.8 },
			{ id: 'g6', x: 142, y: 0.8, breakawaySec: 1.0 },
			{ id: 'g7', x: 162, y: 1.7 },
			{ id: 'g8', x: 184, y: 1.0, breakawaySec: 1.1 }
		],
		boostRings: [
			{ id: 'gb1', x: 25, y: 8.6, radius: 1.7, impulseX: 7.8, impulseY: -3.2 },
			{ id: 'gb2', x: 78, y: 8.4, radius: 1.7, impulseX: 8.0, impulseY: -3.4 },
			{ id: 'gb3', x: 116, y: 8.2, radius: 1.75, impulseX: 8.2, impulseY: -2.8 },
			{ id: 'gb4', x: 172, y: 8.0, radius: 1.75, impulseX: 8.4, impulseY: -2.8 }
		],
		bouncePads: [
			{ id: 'gp1', x: 61, y: 18.4, halfW: 2.9, halfH: 0.45, bounceSpeed: 17.0 },
			{ id: 'gp2', x: 98, y: 18.4, halfW: 2.9, halfH: 0.45, bounceSpeed: 17.2 },
			{ id: 'gp3', x: 152, y: 18.4, halfW: 2.9, halfH: 0.45, bounceSpeed: 17.2 }
		],
		hazards: [
			beam('gh1', 35, 13.2, 1.1, 2.4, 0, 2.5, 0.62, 0),
			beam('gh2', 71, 12.8, 1.1, 2.4, 2.1, 0, 0.65, 1.1),
			beam('gh3', 99, 13.0, 1.15, 2.5, 0, 2.6, 0.68, 2.2),
			beam('gh4', 143, 12.8, 1.15, 2.4, 2.2, 0, 0.7, 0.6),
			beam('gh5', 184, 13.0, 1.15, 2.3, 0, 2.4, 0.72, 1.9)
		],
		updrafts: [
			{ id: 'gu1', x: 52, y: 10.6, halfW: 6.2, halfH: 8.8, liftAccel: 28 },
			{ id: 'gu2', x: 126, y: 10.2, halfW: 6.2, halfH: 8.8, liftAccel: 29 }
		],
		gravityZones: [],
		relics: [
			{ id: 'gr0', x: 52, y: 5.0, bitIndex: 0 },
			{ id: 'gr1', x: 126, y: 4.8, bitIndex: 1 },
			{ id: 'gr2', x: 172, y: 4.6, bitIndex: 2 }
		]
	}
];

export const SKYHOOK_COURSES: readonly SkyhookCourseDefinition[] = [
	...BASE_SKYHOOK_COURSES,
	...EXTRA_SKYHOOK_COURSES
];

export function isSkyhookCourseId(value: unknown): value is SkyhookCourseId {
	return typeof value === 'string' && SKYHOOK_COURSES.some((c) => c.id === value);
}

export function getSkyhookCourse(id: SkyhookCourseId): SkyhookCourseDefinition {
	return SKYHOOK_COURSES.find((c) => c.id === id) ?? SKYHOOK_COURSES[0];
}
