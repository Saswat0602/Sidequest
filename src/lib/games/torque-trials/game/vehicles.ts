import type { VehicleId, VehicleProfile } from '#lib/games/torque-trials/game/types.js';

export const VEHICLE_ORDER: readonly VehicleId[] = [
	'buggy_mk1',
	'crawler_titan',
	'apex_rally',
	'monster_rig'
];

export const VEHICLE_PROFILES: Readonly<Record<VehicleId, VehicleProfile>> = {
	buggy_mk1: {
		id: 'buggy_mk1',
		name: 'Dune Striker MK-I',
		unlockStars: 0,
		unlockCoins: 0,
		chassisSprite: 'chassis_buggy_mk1',
		wheelSprite: 'wheel_tread_standard',
		mass: 1.0,
		momentOfInertia: 1420,
		wheelRadius: 24,
		wheelBaseHalf: 56,
		wheelMountY: 22,
		helmetOffset: [-4, -22],
		suspensionRestLength: 30,
		suspensionMaxTravel: 22,
		springStiffness: 195,
		springDamping: 18,
		engineTorque: 2150,
		maxForwardSpeed: 760,
		maxWheelAngularSpeed: 46,
		brakeTorque: 2350,
		gripMultiplier: 1.0,
		fuelCapacity: 100,
		fuelDrainPerSec: 3.3,
		driveType: 'RWD',
		airPitchBackTorque: 52_000,
		airPitchForwardTorque: 48_000,
		angularDamping: 0.985,
		desc: 'Snappy rear-drive hill climber tuned for big air flips and agile crests.'
	},
	crawler_titan: {
		id: 'crawler_titan',
		name: 'Titan 4x4 Crawler',
		unlockStars: 6,
		unlockCoins: 2_500,
		chassisSprite: 'chassis_crawler_titan',
		wheelSprite: 'wheel_tread_heavy',
		mass: 1.42,
		momentOfInertia: 2100,
		wheelRadius: 29,
		wheelBaseHalf: 59,
		wheelMountY: 24,
		helmetOffset: [0, -24],
		suspensionRestLength: 36,
		suspensionMaxTravel: 28,
		springStiffness: 255,
		springDamping: 26,
		engineTorque: 2850,
		maxForwardSpeed: 720,
		maxWheelAngularSpeed: 39,
		brakeTorque: 2850,
		gripMultiplier: 1.18,
		fuelCapacity: 118,
		fuelDrainPerSec: 3.45,
		driveType: 'AWD',
		airPitchBackTorque: 56_000,
		airPitchForwardTorque: 52_000,
		angularDamping: 0.982,
		desc: 'Armored AWD rock crawler with deep-lug grip for steep mud and timber climbs.'
	},
	apex_rally: {
		id: 'apex_rally',
		name: 'Apex Carbon Rally',
		unlockStars: 14,
		unlockCoins: 6_500,
		chassisSprite: 'chassis_apex_rally',
		wheelSprite: 'wheel_tread_slick',
		mass: 0.92,
		momentOfInertia: 1280,
		wheelRadius: 23,
		wheelBaseHalf: 57,
		wheelMountY: 20,
		helmetOffset: [-2, -20],
		suspensionRestLength: 24,
		suspensionMaxTravel: 18,
		springStiffness: 235,
		springDamping: 21,
		engineTorque: 2650,
		maxForwardSpeed: 880,
		maxWheelAngularSpeed: 54,
		brakeTorque: 2800,
		gripMultiplier: 1.08,
		fuelCapacity: 106,
		fuelDrainPerSec: 3.6,
		driveType: 'AWD',
		airPitchBackTorque: 60_000,
		airPitchForwardTorque: 56_000,
		angularDamping: 0.988,
		desc: 'Featherweight AWD speedster built for long jumps and blistering Gold Par clears.'
	},
	monster_rig: {
		id: 'monster_rig',
		name: 'Overdrive Trophy Rig',
		unlockStars: 24,
		unlockCoins: 14_000,
		chassisSprite: 'chassis_monster_rig',
		wheelSprite: 'wheel_tread_heavy',
		mass: 1.6,
		momentOfInertia: 2480,
		wheelRadius: 34,
		wheelBaseHalf: 63,
		wheelMountY: 28,
		helmetOffset: [4, -26],
		suspensionRestLength: 44,
		suspensionMaxTravel: 34,
		springStiffness: 285,
		springDamping: 26,
		engineTorque: 3450,
		maxForwardSpeed: 820,
		maxWheelAngularSpeed: 46,
		brakeTorque: 3200,
		gripMultiplier: 1.24,
		fuelCapacity: 132,
		fuelDrainPerSec: 3.7,
		driveType: 'AWD',
		airPitchBackTorque: 66_000,
		airPitchForwardTorque: 62_000,
		angularDamping: 0.984,
		desc: 'Long-travel trophy truck that flattens brutal gorges and crushes Endless climbs.'
	}
};

export function isVehicleId(value: unknown): value is VehicleId {
	return typeof value === 'string' && value in VEHICLE_PROFILES;
}

export function getRearWheelRadius(veh: VehicleProfile): number {
	return veh.rearWheelRadius ?? veh.wheelRadius;
}

export function getFrontWheelRadius(veh: VehicleProfile): number {
	return veh.frontWheelRadius ?? veh.wheelRadius;
}
