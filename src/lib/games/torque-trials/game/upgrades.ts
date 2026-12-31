import { TORQUE_POWERUP_DURATIONS } from '#lib/games/torque-trials/game/constants.js';
import type {
	TorquePowerupKind,
	TorqueUpgradeKey,
	TorqueVehicleUpgrades,
	VehicleId,
	VehicleProfile
} from '#lib/games/torque-trials/game/types.js';
import { VEHICLE_ORDER } from '#lib/games/torque-trials/game/vehicles.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const UPGRADE_KEYS: readonly TorqueUpgradeKey[] = ['engine', 'suspension', 'tyres', 'fuel'];

export const MAX_UPGRADE_RANK = 5;

export interface TorqueUpgradeSpec {
	readonly key: TorqueUpgradeKey;
	readonly label: string;
	readonly shortLabel: string;
	readonly desc: string;
	readonly baseCost: number;
	readonly costMultiplier: number;
}

export const UPGRADE_SPECS: Readonly<Record<TorqueUpgradeKey, TorqueUpgradeSpec>> = {
	engine: {
		key: 'engine',
		label: 'Engine',
		shortLabel: 'ENG',
		desc: 'Higher top speed, climb torque, and faster Turbo acceleration.',
		baseCost: 150,
		costMultiplier: 1.85
	},
	suspension: {
		key: 'suspension',
		label: 'Suspension',
		shortLabel: 'SUS',
		desc: 'Smoother damping, lower bounce, and sharper mid-air flip control.',
		baseCost: 120,
		costMultiplier: 1.8
	},
	tyres: {
		key: 'tyres',
		label: 'Tyres',
		shortLabel: 'GRP',
		desc: 'Stronger road, mud, snow, and crest grip for steep hills.',
		baseCost: 140,
		costMultiplier: 1.82
	},
	fuel: {
		key: 'fuel',
		label: 'Fuel Tank',
		shortLabel: 'FUL',
		desc: 'Larger tank capacity, lower drain, and longer Powerup duration.',
		baseCost: 160,
		costMultiplier: 1.9
	}
};

export interface VehicleStatBars {
	readonly speed: number;
	readonly torque: number;
	readonly grip: number;
	readonly fuel: number;
}

export function isUpgradeKey(value: unknown): value is TorqueUpgradeKey {
	return typeof value === 'string' && value in UPGRADE_SPECS;
}

export function sanitizeUpgradeRank(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
	const n = Math.floor(value);
	if (n < 0) return 0;
	return n > MAX_UPGRADE_RANK ? MAX_UPGRADE_RANK : n;
}

export function createDefaultVehicleUpgrades(): TorqueVehicleUpgrades {
	return { engine: 0, suspension: 0, tyres: 0, fuel: 0 };
}

export function createDefaultAllUpgrades(): Record<VehicleId, TorqueVehicleUpgrades> {
	return {
		buggy_mk1: createDefaultVehicleUpgrades(),
		crawler_titan: createDefaultVehicleUpgrades(),
		apex_rally: createDefaultVehicleUpgrades(),
		monster_rig: createDefaultVehicleUpgrades()
	};
}

export function sanitizeVehicleUpgrades(raw: unknown): TorqueVehicleUpgrades {
	if (!isPlainRecord(raw)) return createDefaultVehicleUpgrades();
	return {
		engine: sanitizeUpgradeRank(raw.engine),
		suspension: sanitizeUpgradeRank(raw.suspension),
		tyres: sanitizeUpgradeRank(raw.tyres),
		fuel: sanitizeUpgradeRank(raw.fuel)
	};
}

export function sanitizeAllUpgrades(raw: unknown): Record<VehicleId, TorqueVehicleUpgrades> {
	const out = createDefaultAllUpgrades();
	if (!isPlainRecord(raw)) return out;
	for (let i = 0; i < VEHICLE_ORDER.length; i += 1) {
		const id = VEHICLE_ORDER[i];
		out[id] = sanitizeVehicleUpgrades(raw[id]);
	}
	return out;
}

export function getUpgradeCost(key: TorqueUpgradeKey, currentRank: number): number | null {
	const rank = sanitizeUpgradeRank(currentRank);
	if (rank >= MAX_UPGRADE_RANK) return null;
	const spec = UPGRADE_SPECS[key];
	const raw = spec.baseCost * Math.pow(spec.costMultiplier, rank);
	return Math.round(raw / 10) * 10;
}

export function computePowerupDuration(kind: TorquePowerupKind, fuelRank: number): number {
	const rank = sanitizeUpgradeRank(fuelRank);
	const base = TORQUE_POWERUP_DURATIONS[kind];
	const scale = kind === 'turbo' ? 0.1 : 0.12;
	return Number((base * (1 + rank * scale)).toFixed(2));
}

export function computeEffectiveVehicle(
	base: VehicleProfile,
	upgrades: TorqueVehicleUpgrades = createDefaultVehicleUpgrades()
): VehicleProfile {
	const eng = sanitizeUpgradeRank(upgrades.engine);
	const sus = sanitizeUpgradeRank(upgrades.suspension);
	const tyr = sanitizeUpgradeRank(upgrades.tyres);
	const ful = sanitizeUpgradeRank(upgrades.fuel);

	return {
		...base,
		engineTorque: Math.round(base.engineTorque * (1 + eng * 0.11)),
		maxForwardSpeed: Math.round(base.maxForwardSpeed * (1 + eng * 0.072)),
		maxWheelAngularSpeed: Number((base.maxWheelAngularSpeed * (1 + eng * 0.065)).toFixed(2)),
		springStiffness: Math.round(base.springStiffness * (1 + sus * 0.06)),
		springDamping: Number((base.springDamping * (1 + sus * 0.095)).toFixed(2)),
		airPitchBackTorque: Math.round(base.airPitchBackTorque * (1 + sus * 0.06)),
		airPitchForwardTorque: Math.round(base.airPitchForwardTorque * (1 + sus * 0.06)),
		gripMultiplier: Number((base.gripMultiplier * (1 + tyr * 0.085)).toFixed(3)),
		brakeTorque: Math.round(base.brakeTorque * (1 + tyr * 0.06)),
		fuelCapacity: Math.round(base.fuelCapacity * (1 + ful * 0.14)),
		fuelDrainPerSec: Number((base.fuelDrainPerSec * (1 - ful * 0.045)).toFixed(3))
	};
}

function toBar(value: number, min: number, max: number): number {
	const ratio = (value - min) / Math.max(1e-4, max - min);
	return Math.round(Math.max(8, Math.min(100, ratio * 100)));
}

export function computeStatBars(profile: VehicleProfile): VehicleStatBars {
	return {
		speed: toBar(profile.maxForwardSpeed, 550, 1260),
		torque: toBar(profile.engineTorque, 1500, 5600),
		grip: toBar(profile.gripMultiplier, 0.85, 1.9),
		fuel: toBar(profile.fuelCapacity, 80, 230)
	};
}
