import type { TorqueSpriteKey } from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

export type TuningPartId =
	| 'magnet'
	| 'overcharged_turbo'
	| 'landing_boost'
	| 'wings'
	| 'rollcage'
	| 'winter_chains'
	| 'jump_shocks'
	| 'coin_boost'
	| 'fuel_boost'
	| 'fume_boost'
	| 'start_boost'
	| 'afterburner'
	| 'thrusters'
	| 'heavyweight'
	| 'flip_boost'
	| 'overcharged_grip';

export const MAX_EQUIPPED_PARTS = 3;

export interface TuningPartSpec {
	readonly id: TuningPartId;
	readonly label: string;
	readonly spriteKey: TorqueSpriteKey;
	readonly costCoins: number;
	readonly costGems: number;
	readonly desc: string;
}

export const TUNING_PART_SPECS: Readonly<Record<TuningPartId, TuningPartSpec>> = {
	magnet: {
		id: 'magnet',
		label: 'Coin Magnet',
		spriteKey: 'pu_magnet',
		costCoins: 800,
		costGems: 0,
		desc: 'Passively pulls nearby coins across jumps and hills.'
	},
	overcharged_turbo: {
		id: 'overcharged_turbo',
		label: 'Overcharged Turbo',
		spriteKey: 'pu_turbo',
		costCoins: 1_600,
		costGems: 0,
		desc: 'Hold Gas 2.5s continuously to unleash a turbo surge.'
	},
	landing_boost: {
		id: 'landing_boost',
		label: 'Landing Boost',
		spriteKey: 'pu_landing_boost',
		costCoins: 1_400,
		costGems: 0,
		desc: 'Clean parallel touchdowns grant an extra forward burst.'
	},
	wings: {
		id: 'wings',
		label: 'Glider Wings',
		spriteKey: 'pu_wings',
		costCoins: 2_200,
		costGems: 0,
		desc: 'Hold Gas + Brake mid-air to glide and stretch airtime.'
	},
	rollcage: {
		id: 'rollcage',
		label: 'Rollcage',
		spriteKey: 'pu_rollcage',
		costCoins: 1_800,
		costGems: 0,
		desc: 'Absorbs one fatal head, lava, or cave ceiling impact.'
	},
	winter_chains: {
		id: 'winter_chains',
		label: 'Winter Chains',
		spriteKey: 'pu_winter_chains',
		costCoins: 1_500,
		costGems: 0,
		desc: 'Cancels ice slip penalty on Arctic and frozen strips.'
	},
	jump_shocks: {
		id: 'jump_shocks',
		label: 'Jump Shocks',
		spriteKey: 'pu_jump_shocks',
		costCoins: 1_900,
		costGems: 0,
		desc: 'Adds crisp vertical spring rebound over crests.'
	},
	coin_boost: {
		id: 'coin_boost',
		label: 'Coin Boost',
		spriteKey: 'pu_coin_boost',
		costCoins: 2_400,
		costGems: 0,
		desc: 'Every coin pickup grants a subtle momentum push.'
	},
	fuel_boost: {
		id: 'fuel_boost',
		label: 'Fuel Boost',
		spriteKey: 'pu_fuel_boost',
		costCoins: 2_100,
		costGems: 0,
		desc: 'Fuel Can refills trigger a brief overdrive surge.'
	},
	fume_boost: {
		id: 'fume_boost',
		label: 'Fume Boost',
		spriteKey: 'pu_fume_boost',
		costCoins: 1_700,
		costGems: 0,
		desc: '+22% clutch engine torque below 15% fuel.'
	},
	start_boost: {
		id: 'start_boost',
		label: 'Start Boost',
		spriteKey: 'pu_start_boost',
		costCoins: 1_200,
		costGems: 0,
		desc: 'Widens the launch window and amplifies Start Boost.'
	},
	afterburner: {
		id: 'afterburner',
		label: 'Afterburner',
		spriteKey: 'pu_afterburner',
		costCoins: 3_200,
		costGems: 5,
		desc: 'Sustain high RPM for blazing top-end speed.'
	},
	thrusters: {
		id: 'thrusters',
		label: 'Air Thrusters',
		spriteKey: 'pu_thrusters',
		costCoins: 3_800,
		costGems: 8,
		desc: 'Gentle upward jet lift when feathering airborne.'
	},
	heavyweight: {
		id: 'heavyweight',
		label: 'Heavyweight',
		spriteKey: 'pu_heavyweight',
		costCoins: 1_600,
		costGems: 0,
		desc: 'Increases drop velocity and downhill momentum.'
	},
	flip_boost: {
		id: 'flip_boost',
		label: 'Flip Boost',
		spriteKey: 'pu_flip_boost',
		costCoins: 2_000,
		costGems: 0,
		desc: 'Spin faster mid-air and earn bonus coins per flip.'
	},
	overcharged_grip: {
		id: 'overcharged_grip',
		label: 'Overcharged Grip',
		spriteKey: 'pu_overcharged_grip',
		costCoins: 2_900,
		costGems: 4,
		desc: 'Extra traction on steep dirt, mud, and stone climbs.'
	}
};

export const TUNING_PART_ORDER: readonly TuningPartId[] = Object.keys(
	TUNING_PART_SPECS
) as TuningPartId[];

export function isTuningPartId(value: unknown): value is TuningPartId {
	return typeof value === 'string' && value in TUNING_PART_SPECS;
}

export function sanitizeOwnedParts(raw: unknown): TuningPartId[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<TuningPartId>();
	for (let i = 0; i < raw.length; i += 1) {
		const item: unknown = raw[i];
		if (isTuningPartId(item)) seen.add(item);
	}
	return TUNING_PART_ORDER.filter((id) => seen.has(id));
}

export function sanitizeEquippedParts(
	raw: unknown,
	owned: readonly TuningPartId[]
): TuningPartId[] {
	if (!Array.isArray(raw)) return [];
	const ownedSet = new Set<TuningPartId>(owned);
	const out: TuningPartId[] = [];
	for (let i = 0; i < raw.length && out.length < MAX_EQUIPPED_PARTS; i += 1) {
		const item: unknown = raw[i];
		if (isTuningPartId(item) && ownedSet.has(item) && !out.includes(item)) {
			out.push(item);
		}
	}
	return out;
}

export interface ActivePartModifiers {
	readonly hasMagnet: boolean;
	readonly hasOverchargedTurbo: boolean;
	readonly hasLandingBoost: boolean;
	readonly hasWings: boolean;
	readonly hasRollcage: boolean;
	readonly hasWinterChains: boolean;
	readonly hasJumpShocks: boolean;
	readonly hasCoinBoost: boolean;
	readonly hasFuelBoost: boolean;
	readonly hasFumeBoost: boolean;
	readonly hasStartBoost: boolean;
	readonly hasAfterburner: boolean;
	readonly hasThrusters: boolean;
	readonly hasHeavyweight: boolean;
	readonly hasFlipBoost: boolean;
	readonly hasOverchargedGrip: boolean;
	readonly iceFrictionMult: number;
	readonly gravityMult: number;
	readonly gripMult: number;
	readonly airPitchMult: number;
	readonly overchargedTurboChargeSec: number;
}

export function computePartModifiers(equipped: readonly TuningPartId[]): ActivePartModifiers {
	const set = new Set<TuningPartId>(equipped);
	const hasWinterChains = set.has('winter_chains');
	const hasHeavyweight = set.has('heavyweight');
	const hasFlipBoost = set.has('flip_boost');
	const hasOverchargedGrip = set.has('overcharged_grip');
	return {
		hasMagnet: set.has('magnet'),
		hasOverchargedTurbo: set.has('overcharged_turbo'),
		hasLandingBoost: set.has('landing_boost'),
		hasWings: set.has('wings'),
		hasRollcage: set.has('rollcage'),
		hasWinterChains,
		hasJumpShocks: set.has('jump_shocks'),
		hasCoinBoost: set.has('coin_boost'),
		hasFuelBoost: set.has('fuel_boost'),
		hasFumeBoost: set.has('fume_boost'),
		hasStartBoost: set.has('start_boost'),
		hasAfterburner: set.has('afterburner'),
		hasThrusters: set.has('thrusters'),
		hasHeavyweight,
		hasFlipBoost,
		hasOverchargedGrip,
		iceFrictionMult: hasWinterChains ? 2.0 : 1.0,
		gravityMult: hasHeavyweight ? 1.18 : 1.0,
		gripMult: hasOverchargedGrip ? 1.18 : 1.0,
		airPitchMult: hasFlipBoost ? 1.24 : 1.0,
		overchargedTurboChargeSec: 2.5
	};
}

/** Evaluates clutch Fume Boost bonus when tank is under 15%. */
export function getFumeBoostTorqueMult(mods: ActivePartModifiers, fuelPct: number): number {
	return mods.hasFumeBoost && fuelPct > 0 && fuelPct < 15 ? 1.22 : 1.0;
}
