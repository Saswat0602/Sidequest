export type SkyhookCourseId = 'windmill-span' | 'clockwork-viaduct' | 'summit-relay';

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
}

export interface SkyhookParTimes {
	readonly gold: number;
	readonly silver: number;
	readonly bronze: number;
}

export interface SkyhookCourseDefinition {
	readonly id: SkyhookCourseId;
	readonly levelNumber: number;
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
}

export const SKYHOOK_COURSES: readonly SkyhookCourseDefinition[] = [
	{
		id: 'windmill-span',
		levelNumber: 1,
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
		]
	},
	{
		id: 'clockwork-viaduct',
		levelNumber: 2,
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
		]
	},
	{
		id: 'summit-relay',
		levelNumber: 3,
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
		]
	}
];

export function isSkyhookCourseId(value: unknown): value is SkyhookCourseId {
	return value === 'windmill-span' || value === 'clockwork-viaduct' || value === 'summit-relay';
}

export function getSkyhookCourse(id: SkyhookCourseId): SkyhookCourseDefinition {
	return SKYHOOK_COURSES.find((c) => c.id === id) ?? SKYHOOK_COURSES[0];
}
