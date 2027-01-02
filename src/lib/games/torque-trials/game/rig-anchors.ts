export type RigKey =
	| 'jeep'
	| 'bike'
	| 'monster'
	| 'diesel'
	| 'formula'
	| 'moonlander'
	| 'tractor'
	| 'tank'
	| 'dunebuggy'
	| 'rally'
	| 'snowmobile'
	| 'hovercraft';

export interface RigAnchorSpec {
	readonly rig: RigKey;
	readonly chassis: string;
	readonly rearX: number;
	readonly frontX: number;
	readonly wheelY: number;
	readonly wScaleR: number;
	readonly wScaleF: number;
	readonly torsoX: number;
	readonly torsoY: number;
	readonly headX: number;
	readonly headY: number;
	readonly rcOffY: number;
	readonly wingX: number;
	readonly wingY: number;
	readonly springY: number;
	readonly thrustX: number;
	readonly thrustY: number;
	readonly thrustRot: number;
	readonly hideWheels: boolean;
}

/** Exact per-rig mount coordinates for standardized 240x120 chassis SVGs from (1).html. */
export const RIG_ANCHORS: Readonly<Record<RigKey, RigAnchorSpec>> = {
	jeep: {
		rig: 'jeep',
		chassis: 'chassis-jeep',
		rearX: 55,
		frontX: 185,
		wheelY: 100,
		wScaleR: 0.64,
		wScaleF: 0.64,
		torsoX: 68,
		torsoY: 10,
		headX: 76,
		headY: -34,
		rcOffY: -10,
		wingX: 30,
		wingY: -56,
		springY: 64,
		thrustX: 10,
		thrustY: 82,
		thrustRot: 0,
		hideWheels: false
	},
	bike: {
		rig: 'bike',
		chassis: 'chassis-bike',
		rearX: 52,
		frontX: 186,
		wheelY: 104,
		wScaleR: 0.6,
		wScaleF: 0.6,
		torsoX: 66,
		torsoY: -8,
		headX: 74,
		headY: -50,
		rcOffY: -22,
		wingX: 28,
		wingY: -68,
		springY: 66,
		thrustX: 20,
		thrustY: 54,
		thrustRot: 18,
		hideWheels: false
	},
	monster: {
		rig: 'monster',
		chassis: 'chassis-monster',
		rearX: 56,
		frontX: 184,
		wheelY: 108,
		wScaleR: 0.9,
		wScaleF: 0.9,
		torsoX: 76,
		torsoY: -12,
		headX: 84,
		headY: -54,
		rcOffY: -24,
		wingX: 34,
		wingY: -74,
		springY: 66,
		thrustX: 16,
		thrustY: 72,
		thrustRot: 0,
		hideWheels: false
	},
	diesel: {
		rig: 'diesel',
		chassis: 'chassis-diesel',
		rearX: 54,
		frontX: 188,
		wheelY: 104,
		wScaleR: 0.72,
		wScaleF: 0.72,
		torsoX: 74,
		torsoY: -2,
		headX: 82,
		headY: -44,
		rcOffY: -16,
		wingX: 32,
		wingY: -66,
		springY: 66,
		thrustX: 16,
		thrustY: 80,
		thrustRot: 0,
		hideWheels: false
	},
	formula: {
		rig: 'formula',
		chassis: 'chassis-formula',
		rearX: 56,
		frontX: 188,
		wheelY: 90,
		wScaleR: 0.56,
		wScaleF: 0.56,
		torsoX: 84,
		torsoY: 14,
		headX: 94,
		headY: -24,
		rcOffY: -4,
		wingX: 42,
		wingY: -46,
		springY: 64,
		thrustX: 18,
		thrustY: 78,
		thrustRot: 0,
		hideWheels: false
	},
	moonlander: {
		rig: 'moonlander',
		chassis: 'chassis-moonlander',
		rearX: 57,
		frontX: 183,
		wheelY: 100,
		wScaleR: 0.42,
		wScaleF: 0.42,
		torsoX: 88,
		torsoY: 2,
		headX: 96,
		headY: -36,
		rcOffY: -14,
		wingX: 38,
		wingY: -62,
		springY: 66,
		thrustX: 120,
		thrustY: 108,
		thrustRot: -90,
		hideWheels: false
	},
	tractor: {
		rig: 'tractor',
		chassis: 'chassis-tractor',
		rearX: 60,
		frontX: 188,
		wheelY: 98,
		wScaleR: 0.84,
		wScaleF: 0.52,
		torsoX: 46,
		torsoY: -8,
		headX: 54,
		headY: -50,
		rcOffY: -26,
		wingX: 20,
		wingY: -70,
		springY: 68,
		thrustX: 24,
		thrustY: 78,
		thrustRot: 0,
		hideWheels: false
	},
	tank: {
		rig: 'tank',
		chassis: 'chassis-tank',
		rearX: 42,
		frontX: 198,
		wheelY: 94,
		wScaleR: 0.3,
		wScaleF: 0.3,
		torsoX: 80,
		torsoY: -12,
		headX: 88,
		headY: -52,
		rcOffY: -26,
		wingX: 32,
		wingY: -74,
		springY: 70,
		thrustX: 16,
		thrustY: 74,
		thrustRot: 0,
		hideWheels: false
	},
	dunebuggy: {
		rig: 'dunebuggy',
		chassis: 'chassis-dunebuggy',
		rearX: 54,
		frontX: 186,
		wheelY: 102,
		wScaleR: 0.66,
		wScaleF: 0.66,
		torsoX: 70,
		torsoY: 4,
		headX: 78,
		headY: -38,
		rcOffY: -14,
		wingX: 30,
		wingY: -58,
		springY: 68,
		thrustX: 10,
		thrustY: 48,
		thrustRot: 28,
		hideWheels: false
	},
	rally: {
		rig: 'rally',
		chassis: 'chassis-rally',
		rearX: 55,
		frontX: 186,
		wheelY: 98,
		wScaleR: 0.6,
		wScaleF: 0.6,
		torsoX: 76,
		torsoY: 6,
		headX: 84,
		headY: -34,
		rcOffY: -10,
		wingX: 32,
		wingY: -54,
		springY: 66,
		thrustX: 14,
		thrustY: 82,
		thrustRot: 0,
		hideWheels: false
	},
	snowmobile: {
		rig: 'snowmobile',
		chassis: 'chassis-snowmobile',
		rearX: 38,
		frontX: 112,
		wheelY: 90,
		wScaleR: 0.24,
		wScaleF: 0.24,
		torsoX: 62,
		torsoY: -2,
		headX: 70,
		headY: -44,
		rcOffY: -18,
		wingX: 28,
		wingY: -62,
		springY: 68,
		thrustX: 16,
		thrustY: 72,
		thrustRot: 0,
		hideWheels: true
	},
	hovercraft: {
		rig: 'hovercraft',
		chassis: 'chassis-hovercraft',
		rearX: 54,
		frontX: 186,
		wheelY: 94,
		wScaleR: 0.34,
		wScaleF: 0.34,
		torsoX: 74,
		torsoY: 2,
		headX: 82,
		headY: -38,
		rcOffY: -14,
		wingX: 34,
		wingY: -60,
		springY: 68,
		thrustX: 20,
		thrustY: 49,
		thrustRot: 0,
		hideWheels: true
	}
};

export const RIG_KEY_ORDER: readonly RigKey[] = [
	'jeep',
	'bike',
	'monster',
	'diesel',
	'formula',
	'moonlander',
	'tractor',
	'tank',
	'dunebuggy',
	'rally',
	'snowmobile',
	'hovercraft'
];

/** Preserves backward compatibility with the 4 original Torque Trials vehicle IDs. */
const LEGACY_VEHICLE_TO_RIG: Readonly<Record<string, RigKey>> = {
	buggy_mk1: 'dunebuggy',
	crawler_titan: 'diesel',
	apex_rally: 'rally',
	monster_rig: 'monster',
	jeep_classic: 'jeep',
	moto_dirt: 'bike',
	formula_open: 'formula',
	moonlander: 'moonlander',
	tractor_farm: 'tractor',
	tank_armored: 'tank',
	snowmobile_arctic: 'snowmobile',
	hovercraft: 'hovercraft'
};

export function resolveRigKey(vehicleId: string): RigKey {
	return LEGACY_VEHICLE_TO_RIG[vehicleId] ?? 'dunebuggy';
}

export function getRigAnchor(vehicleId: string): RigAnchorSpec {
	return RIG_ANCHORS[resolveRigKey(vehicleId)];
}
