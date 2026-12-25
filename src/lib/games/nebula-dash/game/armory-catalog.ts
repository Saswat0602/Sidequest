import {
	computeLevelFromXp,
	computePowerupTier,
	type RunRewardDelta
} from '#lib/platform/progression/economy.js';
import {
	FLEET_SHIP_ORDER,
	FLEET_SHIPS,
	PILOT_MAX_LEVEL,
	PILOT_POWERUP_BREAKPOINTS,
	type PermUpgradeId,
	type PermUpgradeSpec,
	type PowerupScalingSpec
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { DifficultyId } from '#lib/games/nebula-dash/game/types.js';

export const PERM_UPGRADE_ORDER: readonly PermUpgradeId[] = [
	'cannons',
	'optics',
	'shield_matrix',
	'hull_plating',
	'afterburner',
	'capacitor',
	'credit_magnet'
];

export const PERM_UPGRADES: Readonly<Record<PermUpgradeId, PermUpgradeSpec>> = {
	cannons: {
		id: 'cannons',
		name: 'Primary Cannons',
		desc: '+7% weapon damage per rank.',
		maxRank: 5,
		baseCost: 140,
		costStep: 130
	},
	optics: {
		id: 'optics',
		name: 'Crit & Pierce Optics',
		desc: '+4% crit chance (+1 pierce at Rank 4) per rank.',
		maxRank: 5,
		baseCost: 170,
		costStep: 155
	},
	shield_matrix: {
		id: 'shield_matrix',
		name: 'Shield Matrix',
		desc: '+14 Max Shield & +10% recharge rate per rank.',
		maxRank: 5,
		baseCost: 140,
		costStep: 120
	},
	hull_plating: {
		id: 'hull_plating',
		name: 'Hull Plating',
		desc: '+18 Max Hull integrity per rank.',
		maxRank: 5,
		baseCost: 130,
		costStep: 115
	},
	afterburner: {
		id: 'afterburner',
		name: 'Afterburner Thrusters',
		desc: '+4% agility & -5% dash cooldown per rank.',
		maxRank: 5,
		baseCost: 150,
		costStep: 135
	},
	capacitor: {
		id: 'capacitor',
		name: 'Power-Up Capacitor',
		desc: '+10% power-up duration & +8% EMP charge per rank.',
		maxRank: 5,
		baseCost: 160,
		costStep: 150
	},
	credit_magnet: {
		id: 'credit_magnet',
		name: 'Credit Magnet',
		desc: '+22% pickup range & +6% run Credit yield per rank.',
		maxRank: 5,
		baseCost: 120,
		costStep: 110
	}
};

export function createZeroPermUpgrades(): Record<PermUpgradeId, number> {
	return {
		cannons: 0,
		optics: 0,
		shield_matrix: 0,
		hull_plating: 0,
		afterburner: 0,
		capacitor: 0,
		credit_magnet: 0
	};
}

export function getPermUpgradeCost(id: PermUpgradeId, currentRank: number): number {
	const spec = PERM_UPGRADES[id];
	const rank = Math.max(0, Math.floor(currentRank));
	return spec.baseCost + rank * spec.costStep;
}

export function computePowerupScaling(pilotLevel: number): PowerupScalingSpec {
	const tier = computePowerupTier(pilotLevel, PILOT_POWERUP_BREAKPOINTS);
	return {
		tier,
		durationMult: 1 + (tier - 1) * 0.14,
		potencyMult: 1 + (tier - 1) * 0.12,
		healFraction: 0.35 + (tier - 1) * 0.05
	};
}

/**
 * Balanced sortie payout so players unlock MK-II Twin Falcon or Armory Rank 1 within 1–2 runs.
 */
export function computePilotRunReward(input: {
	readonly difficulty: DifficultyId;
	readonly score: number;
	readonly sectorReached: number;
	readonly kills: number;
	readonly bossesDefeated: number;
	readonly victory: boolean;
	readonly bossRush: boolean;
	readonly starCrystalsCollected: number;
	readonly currentXp: number;
	readonly creditMagnetRank: number;
}): RunRewardDelta {
	const diffMult = input.difficulty === 'nightmare' ? 1.5 : input.difficulty === 'ace' ? 1.25 : 1.0;
	const baseXp =
		90 +
		input.sectorReached * 45 +
		Math.min(250, Math.floor(input.kills * 1.6)) +
		input.bossesDefeated * 90 +
		(input.victory ? 160 : 0);
	const xpDelta = Math.round(baseXp * diffMult * (input.bossRush ? 0.85 : 1.0));

	const crystalCoins = Math.max(0, Math.floor(input.starCrystalsCollected)) * 25;
	const baseCoins =
		65 +
		Math.floor(input.score / 180) +
		input.bossesDefeated * 95 +
		(input.victory ? 200 : 0) +
		crystalCoins;
	const magnetBonus = 1 + Math.max(0, Math.min(5, input.creditMagnetRank)) * 0.06;
	const coinsDelta = Math.min(
		5_000,
		Math.round(baseCoins * diffMult * magnetBonus * (input.bossRush ? 0.9 : 1.0))
	);

	const prevLevel = computeLevelFromXp(input.currentXp, PILOT_MAX_LEVEL);
	const nextLevel = computeLevelFromXp(input.currentXp + xpDelta, PILOT_MAX_LEVEL);
	const milestones: string[] = [];
	if (nextLevel > prevLevel) {
		milestones.push(`Pilot Lv.${nextLevel}`);
		for (const id of FLEET_SHIP_ORDER) {
			const ship = FLEET_SHIPS[id];
			if (ship.minLevel > prevLevel && ship.minLevel <= nextLevel) {
				milestones.push(`${ship.shortName} unlocked to buy`);
			}
		}
	}
	return { xpDelta, coinsDelta, milestones };
}
