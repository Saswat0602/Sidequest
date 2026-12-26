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
		baseCost: 210,
		costStep: 210
	},
	optics: {
		id: 'optics',
		name: 'Crit & Pierce Optics',
		desc: '+4% crit chance (+1 pierce at Rank 4) per rank.',
		maxRank: 5,
		baseCost: 260,
		costStep: 260
	},
	shield_matrix: {
		id: 'shield_matrix',
		name: 'Shield Matrix',
		desc: '+14 Max Shield & +10% recharge rate per rank.',
		maxRank: 5,
		baseCost: 200,
		costStep: 200
	},
	hull_plating: {
		id: 'hull_plating',
		name: 'Hull Plating',
		desc: '+18 Max Hull integrity per rank.',
		maxRank: 5,
		baseCost: 190,
		costStep: 195
	},
	afterburner: {
		id: 'afterburner',
		name: 'Afterburner Thrusters',
		desc: '+4% agility & -5% dash cooldown per rank.',
		maxRank: 5,
		baseCost: 220,
		costStep: 215
	},
	capacitor: {
		id: 'capacitor',
		name: 'Power-Up Capacitor',
		desc: '+10% power-up duration & +8% EMP charge per rank.',
		maxRank: 5,
		baseCost: 240,
		costStep: 235
	},
	credit_magnet: {
		id: 'credit_magnet',
		name: 'Shard Extractor',
		desc: '+22% pickup range & +6% run Aether Shard yield per rank.',
		maxRank: 5,
		baseCost: 180,
		costStep: 190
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
 * Multi-run balanced sortie payout in Aether Shards (SHD).
 * Gates PerformanceBonus on >= 20s duration, >= 500 score, and >= 5 kills (or >= 1 boss)
 * to eliminate instant-death farming.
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
	readonly bankedCrystals?: number;
	readonly unbankedCrystals?: number;
	readonly durationMs?: number;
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

	const totalCrystals = Math.max(0, Math.min(60, Math.floor(input.starCrystalsCollected)));
	const rawBanked =
		input.bankedCrystals !== undefined
			? Math.max(0, Math.floor(input.bankedCrystals))
			: input.victory
				? totalCrystals
				: 0;
	const banked = Math.min(60, rawBanked);
	const rawUnbanked =
		input.unbankedCrystals !== undefined
			? Math.max(0, Math.floor(input.unbankedCrystals))
			: Math.max(0, totalCrystals - banked);
	const unbanked = Math.min(60 - banked, rawUnbanked);
	const crystalShards = banked * 8 + unbanked * 4;

	const durMs = input.durationMs ?? 20_000;
	const eligiblePerf =
		durMs >= 20_000 && input.score >= 500 && (input.kills >= 5 || input.bossesDefeated > 0);
	const sectorsCleared = input.bossRush
		? input.victory
			? 3
			: input.bossesDefeated
		: input.victory
			? input.sectorReached
			: Math.max(0, input.sectorReached - 1);
	const perfBonus = eligiblePerf
		? Math.floor(input.score / 450) +
			sectorsCleared * 18 +
			input.bossesDefeated * 35 +
			(input.victory ? 120 : 0)
		: 0;
	const modeMult = input.bossRush ? 0.7 : 1.0;
	const magnetMult = 1 + Math.max(0, Math.min(5, input.creditMagnetRank)) * 0.06;
	const coinsDelta = Math.min(
		5_000,
		Math.round((crystalShards + perfBonus) * diffMult * modeMult * magnetMult)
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
