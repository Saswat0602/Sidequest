export type CarId = 'gt3' | 'drift' | 'v10';

export type LiveryId = 'crimson' | 'white' | 'cobalt' | 'amber' | 'mint' | 'slate';

export type HandlingPresetId = 'assist' | 'sport' | 'pro';

export interface CarSpec {
	readonly id: CarId;
	readonly name: string;
	readonly drivetrain: string;
	readonly tagline: string;
	readonly topSpeedScale: number;
	readonly accelScale: number;
	readonly brakeScale: number;
	readonly gripScale: number;
	readonly driftBias: number;
	readonly aeroDownforce: number;
	readonly wheelbase: number;
	readonly engineAccel: number;
	readonly brakeDecel: number;
	readonly cornerStiffness: number;
	readonly brakeBias: number;
	readonly weightTransferRate: number;
	readonly gearTopSpeeds: readonly number[];
	readonly stats: {
		readonly speed: number;
		readonly handling: number;
		readonly drift: number;
	};
}

export interface LiveryOption {
	readonly id: LiveryId;
	readonly name: string;
	readonly hex: string;
}

export interface HandlingPreset {
	readonly id: HandlingPresetId;
	readonly name: string;
	readonly summary: string;
	readonly escAssist: number;
	readonly counterSteerAssist: number;
	readonly gripMultiplier: number;
}

export interface VehicleTuning {
	readonly car: CarSpec;
	readonly handling: HandlingPreset;
}

export const CAR_SPECS: readonly CarSpec[] = [
	{
		id: 'gt3',
		name: 'Apex GT3',
		drivetrain: 'AWD AERO',
		tagline: 'Balanced traction & sharp apex stability',
		topSpeedScale: 1.0,
		accelScale: 1.0,
		brakeScale: 1.0,
		gripScale: 1.04,
		driftBias: 0.94,
		aeroDownforce: 0.22,
		wheelbase: 2.75,
		engineAccel: 20.5,
		brakeDecel: 28.0,
		cornerStiffness: 9.8,
		brakeBias: 0.56,
		weightTransferRate: 0.22,
		gearTopSpeeds: [15, 25, 36, 47, 57, 67],
		stats: { speed: 84, handling: 90, drift: 78 }
	},
	{
		id: 'drift',
		name: 'S15 Drift',
		drivetrain: 'RWD SPEC',
		tagline: 'Agile power-slides & playful kerb exit slip',
		topSpeedScale: 0.95,
		accelScale: 1.04,
		brakeScale: 0.94,
		gripScale: 0.92,
		driftBias: 1.32,
		aeroDownforce: 0.12,
		wheelbase: 2.55,
		engineAccel: 21.5,
		brakeDecel: 25.0,
		cornerStiffness: 7.4,
		brakeBias: 0.64,
		weightTransferRate: 0.3,
		gearTopSpeeds: [14, 24, 34, 44, 53, 62],
		stats: { speed: 78, handling: 82, drift: 98 }
	},
	{
		id: 'v10',
		name: 'Formula V10',
		drivetrain: 'RWD OPEN',
		tagline: 'High downforce, late braking & top speed',
		topSpeedScale: 1.15,
		accelScale: 1.18,
		brakeScale: 1.18,
		gripScale: 1.14,
		driftBias: 0.85,
		aeroDownforce: 0.45,
		wheelbase: 3.05,
		engineAccel: 25.0,
		brakeDecel: 34.0,
		cornerStiffness: 11.4,
		brakeBias: 0.52,
		weightTransferRate: 0.16,
		gearTopSpeeds: [18, 30, 42, 54, 66, 76],
		stats: { speed: 98, handling: 96, drift: 70 }
	}
];

export const LIVERIES: readonly LiveryOption[] = [
	{ id: 'crimson', name: 'Racing Crimson', hex: '#ef4444' },
	{ id: 'white', name: 'Glacier White', hex: '#f1f5f9' },
	{ id: 'cobalt', name: 'Cobalt Blue', hex: '#2563eb' },
	{ id: 'amber', name: 'Solar Amber', hex: '#f59e0b' },
	{ id: 'mint', name: 'Mint Aero', hex: '#10b981' },
	{ id: 'slate', name: 'Carbon Slate', hex: '#475569' }
];

export const HANDLING_PRESETS: readonly HandlingPreset[] = [
	{
		id: 'assist',
		name: 'Assist',
		summary: 'Strong stability & counter-steer assist',
		escAssist: 0.85,
		counterSteerAssist: 0.48,
		gripMultiplier: 1.12
	},
	{
		id: 'sport',
		name: 'Sport',
		summary: 'Balanced sim-cade grip & controllable slip',
		escAssist: 0.35,
		counterSteerAssist: 0.22,
		gripMultiplier: 1.0
	},
	{
		id: 'pro',
		name: 'Pro',
		summary: 'Raw unassisted tyre slip & throttle oversteer',
		escAssist: 0.0,
		counterSteerAssist: 0.0,
		gripMultiplier: 0.95
	}
];

export function getCarSpec(id: string): CarSpec {
	return CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];
}

export function getLivery(id: string): LiveryOption {
	return LIVERIES.find((l) => l.id === id) ?? LIVERIES[0];
}

export function getHandlingPreset(id: string): HandlingPreset {
	return HANDLING_PRESETS.find((h) => h.id === id) ?? HANDLING_PRESETS[1];
}

export function resolveVehicleTuning(carId: CarId, handlingId: HandlingPresetId): VehicleTuning {
	return {
		car: getCarSpec(carId),
		handling: getHandlingPreset(handlingId)
	};
}

export const DEFAULT_VEHICLE_TUNING: VehicleTuning = resolveVehicleTuning('gt3', 'sport');
