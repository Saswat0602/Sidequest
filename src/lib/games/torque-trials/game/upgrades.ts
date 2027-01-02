import { TORQUE_POWERUP_DURATIONS } from '#lib/games/torque-trials/game/constants.js';
import type {
	FourthPillarKind,
	TorquePowerupKind,
	TorqueUpgradeKey,
	TorqueVehicleUpgrades,
	VehicleId,
	VehicleProfile
} from '#lib/games/torque-trials/game/types.js';
import { VEHICLE_ORDER } from '#lib/games/torque-trials/game/vehicles.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const UPGRADE_KEYS: readonly TorqueUpgradeKey[] = ['engine', 'suspension', 'tyres', 'fuel'];

export const MIN_UPGRADE_RANK = 1;
export const MAX_UPGRADE_RANK = 20;
export const UPGRADE_COST_GROWTH = 1.28;

export interface TorqueUpgradeSpec {
	readonly key: TorqueUpgradeKey;
	readonly label: string;
	readonly shortLabel: string;
	readonly desc: string;
	readonly baseCost: number;
}

export const UPGRADE_SPECS: Readonly<Record<TorqueUpgradeKey, TorqueUpgradeSpec>> = {
	engine: {
		key: 'engine',
		label: 'Engine',
		shortLabel: 'ENG',
		desc: 'Higher top speed, climb torque, and faster Turbo acceleration.',
		baseCost: 150
	},
	suspension: {
		key: 'suspension',
		label: 'Suspension',
		shortLabel: 'SUS',
		desc: 'Smoother damping, lower bounce, and sharper mid-air flip control.',
		baseCost: 120
	},
	tyres: {
		key: 'tyres',
		label: 'Tyres',
		shortLabel: 'GRP',
		desc: 'Stronger road, mud, snow, and crest grip for steep hills.',
		baseCost: 140
	},
	fuel: {
		key: 'fuel',
		label: 'Fuel Tank',
		shortLabel: 'FUL',
		desc: 'Vehicle-tuned tank, 4WD split, or downforce plus longer Powerups.',
		baseCost: 160
	}
};

export interface VehicleStatBars {
	readonly speed: number;
	readonly torque: number;
	readonly grip: number;
	readonly fuel: number;
}

export function getFourthPillarKind(veh: VehicleProfile): FourthPillarKind {
	return veh.fourthPillar ?? 'fuel';
}

export function getFourthPillarLabel(veh: VehicleProfile): string {
	const kind = getFourthPillarKind(veh);
	if (kind === '4wd') return '4WD';
	if (kind === 'downforce') return 'Downforce';
	return 'Fuel Tank';
}

export function isUpgradeKey(value: unknown): value is TorqueUpgradeKey {
	return typeof value === 'string' && value in UPGRADE_SPECS;
}

export function sanitizeUpgradeRank(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return MIN_UPGRADE_RANK;
	const n = Math.floor(value);
	if (n < MIN_UPGRADE_RANK) return MIN_UPGRADE_RANK;
	return n > MAX_UPGRADE_RANK ? MAX_UPGRADE_RANK : n;
}

/** Maps legacy v1/v2 upgrade rank (0..5) non-destructively onto Lv.1..20. */
export function migrateLegacyRank(raw: unknown): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return MIN_UPGRADE_RANK;
	const n = Math.floor(raw);
	if (n <= 0) return MIN_UPGRADE_RANK;
	return sanitizeUpgradeRank(1 + n * 3);
}

export function createDefaultVehicleUpgrades(): TorqueVehicleUpgrades {
	return { engine: 1, suspension: 1, tyres: 1, fuel: 1 };
}

export function createDefaultAllUpgrades(): Record<VehicleId, TorqueVehicleUpgrades> {
	const out = {} as Record<VehicleId, TorqueVehicleUpgrades>;
	for (let i = 0; i < VEHICLE_ORDER.length; i += 1) {
		out[VEHICLE_ORDER[i]] = createDefaultVehicleUpgrades();
	}
	return out;
}

export function sanitizeVehicleUpgrades(raw: unknown, isLegacy = false): TorqueVehicleUpgrades {
	if (!isPlainRecord(raw)) return createDefaultVehicleUpgrades();
	const fn = isLegacy ? migrateLegacyRank : sanitizeUpgradeRank;
	return {
		engine: fn(raw.engine),
		suspension: fn(raw.suspension),
		tyres: fn(raw.tyres),
		fuel: fn(raw.fuel)
	};
}

export function sanitizeAllUpgrades(
	raw: unknown,
	isLegacy = false
): Record<VehicleId, TorqueVehicleUpgrades> {
	const out = createDefaultAllUpgrades();
	if (!isPlainRecord(raw)) return out;
	for (let i = 0; i < VEHICLE_ORDER.length; i += 1) {
		const id = VEHICLE_ORDER[i];
		out[id] = sanitizeVehicleUpgrades(raw[id], isLegacy);
	}
	return out;
}

export function getUpgradeCost(key: TorqueUpgradeKey, currentLevel: number): number | null {
	const lvl = sanitizeUpgradeRank(currentLevel);
	if (lvl >= MAX_UPGRADE_RANK) return null;
	const baseCost = UPGRADE_SPECS[key].baseCost;
	return Math.round((baseCost * Math.pow(UPGRADE_COST_GROWTH, lvl - 1)) / 10) * 10;
}

export function computePowerupDuration(kind: TorquePowerupKind, fuelLevel: number): number {
	const bonusLv = sanitizeUpgradeRank(fuelLevel) - 1;
	const base = TORQUE_POWERUP_DURATIONS[kind];
	const scale = kind === 'turbo' ? 0.028 : 0.032;
	return Number((base * (1 + bonusLv * scale)).toFixed(2));
}

export function computeEffectiveVehicle(
	base: VehicleProfile,
	upgrades: TorqueVehicleUpgrades = createDefaultVehicleUpgrades()
): VehicleProfile {
	const eng = sanitizeUpgradeRank(upgrades.engine) - 1;
	const sus = sanitizeUpgradeRank(upgrades.suspension) - 1;
	const tyr = sanitizeUpgradeRank(upgrades.tyres) - 1;
	const p4 = sanitizeUpgradeRank(upgrades.fuel) - 1;
	const pillar = getFourthPillarKind(base);

	const baseSplit = base.driveSplitFront ?? (base.driveType === 'AWD' ? 0.45 : 0.0);
	const nextSplit =
		pillar === '4wd' ? Math.min(0.5, baseSplit + p4 * 0.016) : baseSplit;
	const nextDownforce =
		pillar === 'downforce'
			? (base.downforceCoeff ?? 0.0003) * (1 + p4 * 0.085)
			: (base.downforceCoeff ?? 0.0002);
	const nextFuelCap =
		pillar === 'fuel' ? Math.round(base.fuelCapacity * (1 + p4 * 0.042)) : base.fuelCapacity;
	const nextFuelDrain =
		pillar === 'fuel'
			? Number((base.fuelDrainPerSec * Math.max(0.58, 1 - p4 * 0.014)).toFixed(3))
			: base.fuelDrainPerSec;
	const extraGrip = pillar === '4wd' ? 1 + p4 * 0.012 : 1;

	return {
		...base,
		driveSplitFront: Number(nextSplit.toFixed(3)),
		downforceCoeff: Number(nextDownforce.toFixed(6)),
		engineTorque: Math.round(base.engineTorque * (1 + eng * 0.032)),
		maxForwardSpeed: Math.round(base.maxForwardSpeed * (1 + eng * 0.022)),
		maxWheelAngularSpeed: Number((base.maxWheelAngularSpeed * (1 + eng * 0.018)).toFixed(2)),
		springStiffness: Math.round(base.springStiffness * (1 + sus * 0.018)),
		springDamping: Number((base.springDamping * (1 + sus * 0.026)).toFixed(2)),
		airPitchBackTorque: Math.round(base.airPitchBackTorque * (1 + sus * 0.016)),
		airPitchForwardTorque: Math.round(base.airPitchForwardTorque * (1 + sus * 0.016)),
		gripMultiplier: Number((base.gripMultiplier * (1 + tyr * 0.025) * extraGrip).toFixed(3)),
		brakeTorque: Math.round(base.brakeTorque * (1 + tyr * 0.018)),
		fuelCapacity: nextFuelCap,
		fuelDrainPerSec: nextFuelDrain
	};
}

function toBar(value: number, min: number, max: number): number {
	const ratio = (value - min) / Math.max(1e-4, max - min);
	return Math.round(Math.max(8, Math.min(100, ratio * 100)));
}

export function computeStatBars(profile: VehicleProfile): VehicleStatBars {
	return {
		speed: toBar(profile.maxForwardSpeed, 550, 1320),
		torque: toBar(profile.engineTorque, 1500, 6200),
		grip: toBar(profile.gripMultiplier, 0.85, 2.2),
		fuel: toBar(profile.fuelCapacity, 80, 260)
	};
}
