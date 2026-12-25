import {
	computeLevelFromXp,
	computePowerupTier,
	type RunRewardDelta
} from '#lib/platform/progression/economy.js';
import type { DifficultyId, SpriteKey } from '#lib/games/nebula-dash/game/types.js';

export const PILOT_MAX_LEVEL = 30;
export const MAX_HANGAR_LOADOUT_SIZE = 3;
export const MAX_NUKE_BOMBS = 5;
export const PILOT_POWERUP_BREAKPOINTS = [1, 4, 8, 13, 18] as const;

export type FleetShipId =
	| 'mk1_viper'
	| 'mk2_falcon'
	| 'mk3_striker'
	| 'mk4_phantom'
	| 'mk5_aegis'
	| 'mk6_seraphim'
	| 'mk7_chronos'
	| 'mk8_valkyrie';

export type ShipPatternKind =
	'vulcan' | 'twin' | 'spread' | 'rail' | 'sonic' | 'nova' | 'gravity' | 'tesla';

export type ShipUltimateId =
	| 'hyper_burst'
	| 'missile_swarm'
	| 'inferno_salvo'
	| 'void_rail'
	| 'aegis_dome'
	| 'supernova'
	| 'dual_singularity'
	| 'solar_eclipse';

export type PermUpgradeId =
	| 'cannons'
	| 'optics'
	| 'shield_matrix'
	| 'hull_plating'
	| 'afterburner'
	| 'capacitor'
	| 'credit_magnet';

export interface FleetShipSpec {
	readonly id: FleetShipId;
	readonly replayIndex: number;
	readonly sprite: SpriteKey;
	readonly name: string;
	readonly shortName: string;
	readonly role: string;
	readonly accent: string;
	readonly desc: string;
	readonly passiveLabel: string;
	readonly ultimateId: ShipUltimateId;
	readonly ultimateName: string;
	readonly ultimateCooldown: number;
	readonly minLevel: number;
	readonly coinCost: number;
	readonly hullBase: number;
	readonly shieldBase: number;
	readonly speedMult: number;
	readonly fireRateMult: number;
	readonly damageMult: number;
	readonly dashMult: number;
	readonly pattern: ShipPatternKind;
	readonly innatePierce: number;
	readonly innateEmpMult: number;
	readonly critChance: number;
	readonly phaseDodge: number;
	readonly permanentDrones: number;
	readonly chronoAuraRadius: number;
	readonly executeBonus: number;
	readonly deathAoeRatio: number;
	readonly shieldRegenBonus: number;
}

export interface PermUpgradeSpec {
	readonly id: PermUpgradeId;
	readonly name: string;
	readonly desc: string;
	readonly maxRank: number;
	readonly baseCost: number;
	readonly costStep: number;
}

export interface PowerupScalingSpec {
	readonly tier: 1 | 2 | 3 | 4 | 5;
	readonly durationMult: number;
	readonly potencyMult: number;
	readonly healFraction: number;
}

export const FLEET_SHIP_ORDER: readonly FleetShipId[] = [
	'mk1_viper',
	'mk2_falcon',
	'mk3_striker',
	'mk4_phantom',
	'mk5_aegis',
	'mk6_seraphim',
	'mk7_chronos',
	'mk8_valkyrie'
];

/** Legacy IDs preserve v1 save and replay-digest compatibility (indices 0, 1, 2). */
const LEGACY_SHIP_ALIASES: Readonly<Record<string, FleetShipId>> = {
	valkyrie: 'mk1_viper',
	titan: 'mk5_aegis',
	spectre: 'mk4_phantom'
};

export const FLEET_SHIPS: Readonly<Record<FleetShipId, FleetShipSpec>> = {
	mk1_viper: {
		id: 'mk1_viper',
		replayIndex: 0,
		sprite: 'player_mk1_viper',
		name: 'MK-I Viper',
		shortName: 'Viper',
		role: 'Interceptor · Agile',
		accent: '#68c3c9',
		desc: 'Compact interceptor with high fire rate and nimble afterburners.',
		passiveLabel: 'Agile Afterburner (+15% Speed, +15% Fire Rate)',
		ultimateId: 'hyper_burst',
		ultimateName: 'Hyper-Burst Volley',
		ultimateCooldown: 14,
		minLevel: 1,
		coinCost: 0,
		hullBase: 100,
		shieldBase: 55,
		speedMult: 1.15,
		fireRateMult: 1.15,
		damageMult: 0.94,
		dashMult: 0.8,
		pattern: 'vulcan',
		innatePierce: 0,
		innateEmpMult: 1.0,
		critChance: 0.2,
		phaseDodge: 0,
		permanentDrones: 0,
		chronoAuraRadius: 0,
		executeBonus: 0,
		deathAoeRatio: 0,
		shieldRegenBonus: 0
	},
	mk2_falcon: {
		id: 'mk2_falcon',
		replayIndex: 3,
		sprite: 'player_mk2_falcon',
		name: 'MK-II Twin Falcon',
		shortName: 'Falcon',
		role: 'Striker · Crit',
		accent: '#7caae0',
		desc: 'Armor-melting twin plasma lances with elevated critical optics.',
		passiveLabel: 'Twin-Link Overclock (+35% Crit Chance)',
		ultimateId: 'missile_swarm',
		ultimateName: '8-Missile Falcon Swarm',
		ultimateCooldown: 15,
		minLevel: 2,
		coinCost: 250,
		hullBase: 120,
		shieldBase: 65,
		speedMult: 1.12,
		fireRateMult: 1.06,
		damageMult: 1.06,
		dashMult: 0.88,
		pattern: 'twin',
		innatePierce: 0,
		innateEmpMult: 1.05,
		critChance: 0.35,
		phaseDodge: 0,
		permanentDrones: 0,
		chronoAuraRadius: 0,
		executeBonus: 0,
		deathAoeRatio: 0,
		shieldRegenBonus: 0
	},
	mk3_striker: {
		id: 'mk3_striker',
		replayIndex: 4,
		sprite: 'player_mk3_striker',
		name: 'MK-III Crimson Striker',
		shortName: 'Striker',
		role: 'Brawler · Burn AoE',
		accent: '#d66970',
		desc: 'Wide inferno shard fan whose kills detonate into shrapnel bursts.',
		passiveLabel: 'Armor Shredder (+22% DMG, Death AoE Blast)',
		ultimateId: 'inferno_salvo',
		ultimateName: 'Inferno 9-Way Salvo',
		ultimateCooldown: 16,
		minLevel: 4,
		coinCost: 650,
		hullBase: 145,
		shieldBase: 70,
		speedMult: 1.02,
		fireRateMult: 0.96,
		damageMult: 1.22,
		dashMult: 0.96,
		pattern: 'spread',
		innatePierce: 0,
		innateEmpMult: 1.0,
		critChance: 0.16,
		phaseDodge: 0,
		permanentDrones: 0,
		chronoAuraRadius: 0,
		executeBonus: 0,
		deathAoeRatio: 0.45,
		shieldRegenBonus: 0
	},
	mk4_phantom: {
		id: 'mk4_phantom',
		replayIndex: 2,
		sprite: 'player_mk4_phantom',
		name: 'MK-IV Void Phantom',
		shortName: 'Phantom',
		role: 'Rail-Wing · Pierce',
		accent: '#a98cc9',
		desc: 'Piercing rail-slugs and phase evasion built for sniper corridors.',
		passiveLabel: 'Phase Piercer (+1 Pierce, 20% Phase Dodge)',
		ultimateId: 'void_rail',
		ultimateName: 'Void 5-Beam Hyper Rail',
		ultimateCooldown: 16,
		minLevel: 6,
		coinCost: 1250,
		hullBase: 110,
		shieldBase: 75,
		speedMult: 1.14,
		fireRateMult: 0.94,
		damageMult: 1.28,
		dashMult: 0.86,
		pattern: 'rail',
		innatePierce: 1,
		innateEmpMult: 1.28,
		critChance: 0.22,
		phaseDodge: 0.2,
		permanentDrones: 0,
		chronoAuraRadius: 0,
		executeBonus: 0,
		deathAoeRatio: 0,
		shieldRegenBonus: 0
	},
	mk5_aegis: {
		id: 'mk5_aegis',
		replayIndex: 1,
		sprite: 'player_mk5_aegis',
		name: 'MK-V Aegis Titan',
		shortName: 'Aegis',
		role: 'Vanguard · Bullet Clear',
		accent: '#62b38a',
		desc: 'Heavy hull firing bullet-erasing sonic crescents with fast shield recovery.',
		passiveLabel: 'Auto-Regen Aegis (+65% Shield Regen)',
		ultimateId: 'aegis_dome',
		ultimateName: 'Aegis EMP Dome',
		ultimateCooldown: 17,
		minLevel: 9,
		coinCost: 2200,
		hullBase: 185,
		shieldBase: 105,
		speedMult: 0.92,
		fireRateMult: 0.9,
		damageMult: 1.2,
		dashMult: 1.08,
		pattern: 'sonic',
		innatePierce: 0,
		innateEmpMult: 1.12,
		critChance: 0.14,
		phaseDodge: 0,
		permanentDrones: 0,
		chronoAuraRadius: 0,
		executeBonus: 0,
		deathAoeRatio: 0,
		shieldRegenBonus: 0.65
	},
	mk6_seraphim: {
		id: 'mk6_seraphim',
		replayIndex: 5,
		sprite: 'player_mk6_seraphim',
		name: 'MK-VI Nova Seraphim',
		shortName: 'Seraphim',
		role: 'Carrier · Chain Nova',
		accent: '#d4ab4e',
		desc: 'Launches charged nova orbs accompanied by two permanent orbit drones.',
		passiveLabel: 'Celestial Wingmen (2 Orbit Drones, +30% DMG)',
		ultimateId: 'supernova',
		ultimateName: 'Supernova Judgment',
		ultimateCooldown: 18,
		minLevel: 12,
		coinCost: 3600,
		hullBase: 195,
		shieldBase: 110,
		speedMult: 1.08,
		fireRateMult: 0.96,
		damageMult: 1.3,
		dashMult: 0.92,
		pattern: 'nova',
		innatePierce: 1,
		innateEmpMult: 1.22,
		critChance: 0.24,
		phaseDodge: 0.08,
		permanentDrones: 2,
		chronoAuraRadius: 0,
		executeBonus: 0,
		deathAoeRatio: 0,
		shieldRegenBonus: 0.2
	},
	mk7_chronos: {
		id: 'mk7_chronos',
		replayIndex: 6,
		sprite: 'player_mk7_chronos',
		name: 'MK-VII Chronos Sovereign',
		shortName: 'Chronos',
		role: 'Control · Gravity',
		accent: '#5fb4ad',
		desc: 'Slows nearby enemy bullets inside a dilation aura while launching singularity wells.',
		passiveLabel: 'Chrono Dilation Aura (140px / 55% Slow + 2 Drones)',
		ultimateId: 'dual_singularity',
		ultimateName: 'Dual Singularity Collapse',
		ultimateCooldown: 19,
		minLevel: 16,
		coinCost: 5500,
		hullBase: 215,
		shieldBase: 125,
		speedMult: 1.12,
		fireRateMult: 1.02,
		damageMult: 1.36,
		dashMult: 0.88,
		pattern: 'gravity',
		innatePierce: 1,
		innateEmpMult: 1.3,
		critChance: 0.24,
		phaseDodge: 0.12,
		permanentDrones: 2,
		chronoAuraRadius: 140,
		executeBonus: 0,
		deathAoeRatio: 0,
		shieldRegenBonus: 0.25
	},
	mk8_valkyrie: {
		id: 'mk8_valkyrie',
		replayIndex: 7,
		sprite: 'player_mk8_valkyrie',
		name: 'MK-VIII Eclipse Valkyrie',
		shortName: 'Eclipse',
		role: 'Apex · Tesla Execute',
		accent: '#c48cb8',
		desc: 'Apex interceptor wielding chaining storm arcs and solar execution damage.',
		passiveLabel: 'Solar Execution (+30% DMG vs <40% HP, 25% Dodge)',
		ultimateId: 'solar_eclipse',
		ultimateName: 'Solar Eclipse Overdrive',
		ultimateCooldown: 18,
		minLevel: 20,
		coinCost: 8000,
		hullBase: 235,
		shieldBase: 140,
		speedMult: 1.2,
		fireRateMult: 1.14,
		damageMult: 1.44,
		dashMult: 0.78,
		pattern: 'tesla',
		innatePierce: 2,
		innateEmpMult: 1.35,
		critChance: 0.3,
		phaseDodge: 0.25,
		permanentDrones: 2,
		chronoAuraRadius: 0,
		executeBonus: 0.3,
		deathAoeRatio: 0.25,
		shieldRegenBonus: 0.3
	}
};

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

export function isFleetShipId(value: unknown): value is FleetShipId {
	return typeof value === 'string' && value in FLEET_SHIPS;
}

export function resolveCanonicalShipId(value: unknown): FleetShipId {
	if (isFleetShipId(value)) return value;
	if (typeof value === 'string' && value in LEGACY_SHIP_ALIASES) {
		return LEGACY_SHIP_ALIASES[value];
	}
	return 'mk1_viper';
}

export function getFleetReplayIndex(id: string): number {
	return FLEET_SHIPS[resolveCanonicalShipId(id)].replayIndex;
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
