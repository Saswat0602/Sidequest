import type { BladeId, BladeProfile, TargetKind } from '#lib/games/flip-slice/game/types.js';

export const BLADE_ORDER: readonly BladeId[] = [
	'tactical_tanto',
	'twin_sai_kunai',
	'cyber_katana',
	'crimson_cleaver',
	'plasma_scimitar',
	'solar_greatsword'
];

export const BLADE_PROFILES: Readonly<Record<BladeId, BladeProfile>> = {
	tactical_tanto: {
		id: 'tactical_tanto',
		name: 'Carbon Tanto',
		costCoins: 0,
		sprite: 'blade_tactical_tanto',
		bladeLength: 76,
		launchVx: 265,
		launchVy: 610,
		flipTorqueRadPerSec: 11.8,
		gravityScale: 1.0,
		canCleaveArmorAnySpeed: false,
		sliceHitboxBonusPx: 0,
		feverDurationBonusSec: 0,
		accent: '#94adc2',
		passiveLabel: 'Balanced Arcade Handling'
	},
	twin_sai_kunai: {
		id: 'twin_sai_kunai',
		name: 'Emerald Kunai',
		costCoins: 250,
		sprite: 'blade_twin_sai_kunai',
		bladeLength: 66,
		launchVx: 285,
		launchVy: 595,
		flipTorqueRadPerSec: 15.2,
		gravityScale: 0.94,
		canCleaveArmorAnySpeed: false,
		sliceHitboxBonusPx: 4,
		feverDurationBonusSec: 0.5,
		accent: '#62b38a',
		passiveLabel: '+28% Rapid Spin Torque'
	},
	cyber_katana: {
		id: 'cyber_katana',
		name: 'Cyber Mono-Katana',
		costCoins: 600,
		sprite: 'blade_cyber_katana',
		bladeLength: 96,
		launchVx: 275,
		launchVy: 625,
		flipTorqueRadPerSec: 11.2,
		gravityScale: 1.0,
		canCleaveArmorAnySpeed: false,
		sliceHitboxBonusPx: 14,
		feverDurationBonusSec: 1.0,
		accent: '#68c3c9',
		passiveLabel: 'Extended Reach (+20% Slice Arc)'
	},
	crimson_cleaver: {
		id: 'crimson_cleaver',
		name: 'Crimson Mech Cleaver',
		costCoins: 1100,
		sprite: 'blade_crimson_cleaver',
		bladeLength: 82,
		launchVx: 255,
		launchVy: 600,
		flipTorqueRadPerSec: 10.4,
		gravityScale: 1.08,
		canCleaveArmorAnySpeed: true,
		sliceHitboxBonusPx: 8,
		feverDurationBonusSec: 1.0,
		accent: '#e05a55',
		passiveLabel: 'Cleaves Armored Cores at Any Spin'
	},
	plasma_scimitar: {
		id: 'plasma_scimitar',
		name: 'Plasma Scimitar',
		costCoins: 1800,
		sprite: 'blade_plasma_scimitar',
		bladeLength: 88,
		launchVx: 280,
		launchVy: 635,
		flipTorqueRadPerSec: 13.0,
		gravityScale: 0.97,
		canCleaveArmorAnySpeed: false,
		sliceHitboxBonusPx: 18,
		feverDurationBonusSec: 2.0,
		accent: '#a98cc9',
		passiveLabel: 'Wide Plasma Arc & +2s Fever'
	},
	solar_greatsword: {
		id: 'solar_greatsword',
		name: 'Solar Apex Greatsword',
		costCoins: 3200,
		sprite: 'blade_solar_greatsword',
		bladeLength: 104,
		launchVx: 290,
		launchVy: 650,
		flipTorqueRadPerSec: 12.6,
		gravityScale: 0.98,
		canCleaveArmorAnySpeed: true,
		sliceHitboxBonusPx: 20,
		feverDurationBonusSec: 3.0,
		accent: '#d4ab4e',
		passiveLabel: 'Armor Pierce + Apex Reach + 3s Fever'
	}
};

export interface TargetScoringSpec {
	readonly baseScore: number;
	readonly coinValue: number;
	readonly radius: number;
	readonly feverBoost: number;
	readonly requiresArmorPierce: boolean;
}

export const TARGET_SCORING: Readonly<Record<TargetKind, TargetScoringSpec>> = {
	neon_cube: {
		baseScore: 100,
		coinValue: 2,
		radius: 22,
		feverBoost: 0.14,
		requiresArmorPierce: false
	},
	alloy_cylinder: {
		baseScore: 160,
		coinValue: 4,
		radius: 24,
		feverBoost: 0.14,
		requiresArmorPierce: false
	},
	crystal_prism: {
		baseScore: 350,
		coinValue: 10,
		radius: 24,
		feverBoost: 0.18,
		requiresArmorPierce: false
	},
	combo_orb: {
		baseScore: 200,
		coinValue: 5,
		radius: 23,
		feverBoost: 0.28,
		requiresArmorPierce: false
	},
	armored_core: {
		baseScore: 450,
		coinValue: 14,
		radius: 26,
		feverBoost: 0.22,
		requiresArmorPierce: true
	},
	coin_stack: {
		baseScore: 120,
		coinValue: 15,
		radius: 22,
		feverBoost: 0.12,
		requiresArmorPierce: false
	}
};

export function isBladeId(value: unknown): value is BladeId {
	return typeof value === 'string' && value in BLADE_PROFILES;
}
