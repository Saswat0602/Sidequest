import {
	createDefaultWallet,
	sanitizeNonNegativeInt,
	type RunRewardDelta,
	type UnlockRequirement,
	type WalletState
} from '#lib/platform/progression/economy.js';
import type { CarId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';
import type {
	AiDifficultyId,
	GarageUpgradeTrack,
	GarageUpgrades,
	MedalTier
} from '#lib/games/kerb-racing/progression/types.js';

export const KERB_MAX_DRIVER_LEVEL = 25;
export const MAX_GARAGE_UPGRADE_RANK = 5;

export const STARTER_CARS: readonly CarId[] = ['gt3'];
export const STARTER_LIVERIES: readonly LiveryId[] = ['crimson', 'white', 'cobalt'];

export const CAR_UNLOCK_RULES: Readonly<Record<CarId, UnlockRequirement>> = {
	gt3: { minLevel: 1, coinCost: 0 },
	drift: { minLevel: 3, coinCost: 400 },
	v10: { minLevel: 6, coinCost: 1000 }
};

export const LIVERY_UNLOCK_RULES: Readonly<Record<LiveryId, UnlockRequirement>> = {
	crimson: { minLevel: 1, coinCost: 0 },
	white: { minLevel: 1, coinCost: 0 },
	cobalt: { minLevel: 1, coinCost: 0 },
	amber: { minLevel: 2, coinCost: 150 },
	mint: { minLevel: 4, coinCost: 300 },
	slate: { minLevel: 7, coinCost: 500 }
};

export interface GarageUpgradeTrackSpec {
	readonly id: GarageUpgradeTrack;
	readonly label: string;
	readonly shortDesc: string;
	readonly baseCost: number;
	readonly costStep: number;
	readonly maxRank: number;
}

export const GARAGE_UPGRADE_TRACKS: readonly GarageUpgradeTrackSpec[] = [
	{
		id: 'engine',
		label: 'Engine',
		shortDesc: 'Top speed & throttle acceleration',
		baseCost: 120,
		costStep: 140,
		maxRank: MAX_GARAGE_UPGRADE_RANK
	},
	{
		id: 'aero',
		label: 'Aero',
		shortDesc: 'High-speed cornering downforce',
		baseCost: 110,
		costStep: 130,
		maxRank: MAX_GARAGE_UPGRADE_RANK
	},
	{
		id: 'brakes',
		label: 'Brakes',
		shortDesc: 'Late-braking bite & deceleration',
		baseCost: 100,
		costStep: 120,
		maxRank: MAX_GARAGE_UPGRADE_RANK
	},
	{
		id: 'tyres',
		label: 'Tyres',
		shortDesc: 'Lateral grip & heat cooling',
		baseCost: 115,
		costStep: 135,
		maxRank: MAX_GARAGE_UPGRADE_RANK
	},
	{
		id: 'drs',
		label: 'DRS Cap',
		shortDesc: 'Straight-line DRS boost output',
		baseCost: 130,
		costStep: 150,
		maxRank: MAX_GARAGE_UPGRADE_RANK
	}
];

export const AI_DIFFICULTY_REWARD_MULT: Readonly<Record<AiDifficultyId, number>> = {
	rookie: 0.85,
	club: 1.0,
	pro: 1.25,
	ace: 1.5
};

export function createDefaultGarageUpgrades(): GarageUpgrades {
	return { engine: 0, aero: 0, brakes: 0, tyres: 0, drs: 0 };
}

export function createDefaultKerbWallet(): WalletState {
	return createDefaultWallet();
}

export function sanitizeGarageUpgrades(raw: unknown): GarageUpgrades {
	if (!raw || typeof raw !== 'object') return createDefaultGarageUpgrades();
	const rec = raw as Record<string, unknown>;
	return {
		engine: sanitizeNonNegativeInt(rec.engine, 0, MAX_GARAGE_UPGRADE_RANK),
		aero: sanitizeNonNegativeInt(rec.aero, 0, MAX_GARAGE_UPGRADE_RANK),
		brakes: sanitizeNonNegativeInt(rec.brakes, 0, MAX_GARAGE_UPGRADE_RANK),
		tyres: sanitizeNonNegativeInt(rec.tyres, 0, MAX_GARAGE_UPGRADE_RANK),
		drs: sanitizeNonNegativeInt(rec.drs, 0, MAX_GARAGE_UPGRADE_RANK)
	};
}

export function getGarageUpgradeSpec(trackId: GarageUpgradeTrack): GarageUpgradeTrackSpec {
	return GARAGE_UPGRADE_TRACKS.find((t) => t.id === trackId) ?? GARAGE_UPGRADE_TRACKS[0];
}

export function getGarageUpgradeCost(trackId: GarageUpgradeTrack, currentRank: number): number {
	const spec = getGarageUpgradeSpec(trackId);
	const rank = sanitizeNonNegativeInt(currentRank, 0, MAX_GARAGE_UPGRADE_RANK);
	return spec.baseCost + rank * spec.costStep;
}

export function getTotalGarageRank(upgrades: GarageUpgrades): number {
	return upgrades.engine + upgrades.aero + upgrades.brakes + upgrades.tyres + upgrades.drs;
}

export function formatGarageStatDelta(trackId: GarageUpgradeTrack, rank: number): string {
	const r = sanitizeNonNegativeInt(rank, 0, MAX_GARAGE_UPGRADE_RANK);
	if (r === 0) return 'Stock';
	if (trackId === 'engine') return `+${Math.round(r * 4.5)} km/h`;
	if (trackId === 'aero') return `+${Math.round(r * 5)}% aero`;
	if (trackId === 'brakes') return `-${(r * 0.9).toFixed(1)} m brake`;
	if (trackId === 'tyres') return `+${(r * 2.4).toFixed(1)}% grip`;
	return `+${Math.round(r * 3)}% DRS`;
}

export function sanitizeUnlockedCars(raw: unknown): readonly CarId[] {
	const valid = new Set<CarId>(STARTER_CARS);
	if (Array.isArray(raw)) {
		for (const item of raw as readonly unknown[]) {
			if (item === 'gt3' || item === 'drift' || item === 'v10') valid.add(item);
		}
	}
	return [...valid];
}

export function sanitizeUnlockedLiveries(raw: unknown): readonly LiveryId[] {
	const valid = new Set<LiveryId>(STARTER_LIVERIES);
	const allowed = Object.keys(LIVERY_UNLOCK_RULES);
	if (Array.isArray(raw)) {
		for (const item of raw as readonly unknown[]) {
			if (typeof item === 'string' && allowed.includes(item)) valid.add(item as LiveryId);
		}
	}
	return [...valid];
}

export function getUtcDayKey(nowMs = Date.now()): string {
	const d = new Date(nowMs);
	const y = d.getUTCFullYear();
	const m = String(d.getUTCMonth() + 1).padStart(2, '0');
	const day = String(d.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

export interface KerbRewardInput {
	readonly kind: 'lap' | 'race-finish';
	readonly medal: MedalTier;
	readonly aiDifficulty: AiDifficultyId;
	readonly playerPosition?: number;
	readonly completedLaps?: number;
	readonly targetLaps?: number;
	readonly wallHits?: number;
	readonly isFirstWinOfDay?: boolean;
	readonly driverLevel?: number;
}

const MEDAL_LAP_BONUS: Readonly<Record<MedalTier, { xp: number; coins: number }>> = {
	none: { xp: 0, coins: 0 },
	bronze: { xp: 12, coins: 10 },
	silver: { xp: 24, coins: 20 },
	gold: { xp: 40, coins: 35 }
};

export function computeKerbRunReward(input: KerbRewardInput): RunRewardDelta {
	const diffMult = AI_DIFFICULTY_REWARD_MULT[input.aiDifficulty] ?? 1.0;
	const wallHits = sanitizeNonNegativeInt(input.wallHits, 0, 10_000);
	const clean = wallHits === 0;
	const medalBonus = MEDAL_LAP_BONUS[input.medal];
	const milestones: string[] = [];

	if (input.kind === 'lap') {
		const xp = Math.round((25 + medalBonus.xp + (clean ? 10 : 0)) * diffMult);
		const coins = Math.round((18 + medalBonus.coins + (clean ? 10 : 0)) * diffMult);
		if (clean) milestones.push('Clean Lap');
		return { xpDelta: xp, coinsDelta: coins, milestones };
	}

	const targetLaps = Math.max(1, sanitizeNonNegativeInt(input.targetLaps, 1, 20));
	const completedLaps = sanitizeNonNegativeInt(input.completedLaps, 0, 20);
	// Reject finish-bonus payout when aborting early before completing target race laps.
	if (completedLaps < targetLaps) {
		return { xpDelta: 0, coinsDelta: 0, milestones: [] };
	}

	const pos = sanitizeNonNegativeInt(input.playerPosition, 0, 20);
	const posXp = pos === 1 ? 90 : pos === 2 ? 55 : pos === 3 ? 35 : 18;
	const posCoins = pos === 1 ? 115 : pos === 2 ? 70 : pos === 3 ? 45 : 22;
	const lapScale = Math.min(targetLaps, 5) * 14;
	const cleanXp = clean ? 45 : 0;
	const cleanCoins = clean ? 55 : 0;
	const winDayXp = input.isFirstWinOfDay && pos === 1 ? 80 : 0;
	const winDayCoins = input.isFirstWinOfDay && pos === 1 ? 120 : 0;

	if (pos >= 1 && pos <= 3) milestones.push(`Podium P${pos}`);
	if (clean) milestones.push('Clean Race');
	if (winDayCoins > 0) milestones.push('First Win of Day');

	return {
		xpDelta: Math.round((lapScale + posXp + medalBonus.xp + cleanXp) * diffMult) + winDayXp,
		coinsDelta:
			Math.round((lapScale + posCoins + medalBonus.coins + cleanCoins) * diffMult) + winDayCoins,
		milestones
	};
}

export function computeKerbDrsCoolingBonus(driverLevel: number): number {
	const lv = Math.max(1, Math.min(KERB_MAX_DRIVER_LEVEL, sanitizeNonNegativeInt(driverLevel, 1)));
	return (lv - 1) * 0.005;
}
