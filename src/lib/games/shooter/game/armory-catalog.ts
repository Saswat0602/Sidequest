import type {
	ShooterRank,
	ShooterUpgradeId,
	ShooterUpgradeSpec,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import type { RunRewardDelta, UnlockRequirement } from '#lib/platform/progression/economy.js';

export const SHOOTER_MAX_LEVEL = 25;

export const SHOOTER_UPGRADE_ORDER: readonly ShooterUpgradeId[] = [
	'hull',
	'damage',
	'reload',
	'mobility',
	'grenade',
	'scavenger'
];

export const SHOOTER_UPGRADES: Readonly<Record<ShooterUpgradeId, ShooterUpgradeSpec>> = {
	hull: {
		id: 'hull',
		name: 'Kevlar Plating',
		desc: '+12 Max HP per rank.',
		maxRank: 5,
		baseCost: 160,
		costStep: 170
	},
	damage: {
		id: 'damage',
		name: 'High-Velocity Rounds',
		desc: '+7% weapon damage per rank.',
		maxRank: 5,
		baseCost: 200,
		costStep: 210
	},
	reload: {
		id: 'reload',
		name: 'Fast Mag Well',
		desc: '-6% reload time per rank.',
		maxRank: 5,
		baseCost: 180,
		costStep: 185
	},
	mobility: {
		id: 'mobility',
		name: 'Exo-Thrusters',
		desc: '+4% move speed & -5% dash cooldown.',
		maxRank: 5,
		baseCost: 190,
		costStep: 190
	},
	grenade: {
		id: 'grenade',
		name: 'Ordnance Pack',
		desc: '-0.65s frag cooldown & +12% blast dmg.',
		maxRank: 5,
		baseCost: 210,
		costStep: 210
	},
	scavenger: {
		id: 'scavenger',
		name: 'Field Scavenger',
		desc: '+8% Credits earned & +10% pickup radius.',
		maxRank: 5,
		baseCost: 170,
		costStep: 175
	}
};

export const WEAPON_UNLOCKS: Readonly<Record<WeaponId, UnlockRequirement>> = {
	pistol: { minLevel: 1, coinCost: 0 },
	smg: { minLevel: 1, coinCost: 0 },
	shotgun: { minLevel: 1, coinCost: 0 },
	railgun: { minLevel: 1, coinCost: 0 },
	rifle: { minLevel: 2, coinCost: 280 },
	flamer: { minLevel: 4, coinCost: 650 },
	minigun: { minLevel: 6, coinCost: 1_250 },
	plasma: { minLevel: 9, coinCost: 2_400 }
};

export function createZeroShooterUpgrades(): Record<ShooterUpgradeId, number> {
	return {
		hull: 0,
		damage: 0,
		reload: 0,
		mobility: 0,
		grenade: 0,
		scavenger: 0
	};
}

export function getShooterUpgradeCost(id: ShooterUpgradeId, currentRank: number): number {
	const spec = SHOOTER_UPGRADES[id];
	const rank = Math.max(0, Math.floor(currentRank));
	return spec.baseCost + rank * spec.costStep;
}

export interface ShooterEconomyModifiers {
	readonly maxHpBonus: number;
	readonly damageMult: number;
	readonly reloadScale: number;
	readonly speedMult: number;
	readonly dashCooldownScale: number;
	readonly grenadeCooldownScale: number;
	readonly grenadeDamageMult: number;
	readonly pickupRadiusMult: number;
	readonly creditYieldMult: number;
}

export function computeShooterEconomyModifiers(
	upgrades: Readonly<Record<ShooterUpgradeId, number>>
): ShooterEconomyModifiers {
	const clampRank = (v: number) => Math.max(0, Math.min(5, Math.floor(v)));
	const hull = clampRank(upgrades.hull);
	const dmg = clampRank(upgrades.damage);
	const rel = clampRank(upgrades.reload);
	const mob = clampRank(upgrades.mobility);
	const grn = clampRank(upgrades.grenade);
	const scv = clampRank(upgrades.scavenger);
	return {
		maxHpBonus: hull * 12,
		damageMult: 1 + dmg * 0.07,
		reloadScale: Math.max(0.6, 1 - rel * 0.06),
		speedMult: 1 + mob * 0.04,
		dashCooldownScale: Math.max(0.65, 1 - mob * 0.05),
		grenadeCooldownScale: Math.max(0.55, 1 - grn * 0.081),
		grenadeDamageMult: 1 + grn * 0.12,
		pickupRadiusMult: 1 + scv * 0.1,
		creditYieldMult: 1 + scv * 0.08
	};
}

const RANK_CREDIT_BONUS: Readonly<Record<ShooterRank, number>> = {
	none: 0,
	C: 15,
	B: 40,
	A: 85,
	S: 160
};

/** Computes deterministic Operator XP + Credits (CRD) earned from a run. */
export function computeShooterRunReward(input: {
	readonly score: number;
	readonly wavesCleared: number;
	readonly kills: number;
	readonly critKills: number;
	readonly barrelKills: number;
	readonly durationMs: number;
	readonly rank: ShooterRank;
	readonly scavengerRank?: number;
}): RunRewardDelta {
	if (input.durationMs < 6_000 || input.kills <= 0 || input.score < 50) {
		return { xpDelta: 0, coinsDelta: 0 };
	}
	const safeWaves = Math.max(0, Math.min(200, Math.floor(input.wavesCleared)));
	const safeKills = Math.max(0, Math.min(50_000, Math.floor(input.kills)));
	const safeCrits = Math.max(0, Math.min(safeKills, Math.floor(input.critKills)));
	const safeBarrels = Math.max(0, Math.min(safeKills, Math.floor(input.barrelKills)));
	const scavMult = 1 + Math.max(0, Math.min(5, Math.floor(input.scavengerRank ?? 0))) * 0.08;

	const baseXp = 35 + safeKills * 5 + safeWaves * 38 + safeCrits * 3;
	const baseCoins =
		20 +
		safeKills * 3 +
		safeWaves * 28 +
		safeCrits * 2 +
		safeBarrels * 4 +
		RANK_CREDIT_BONUS[input.rank];

	const xpDelta = Math.min(12_000, Math.round(baseXp));
	const coinsDelta = Math.min(8_000, Math.round(baseCoins * scavMult));
	return { xpDelta, coinsDelta };
}
