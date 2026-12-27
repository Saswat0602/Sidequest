import type {
	ActivePowerupId,
	DifficultyId,
	DifficultySpec,
	EnemyArchetypeSpec,
	EnemyKind,
	ModuleId,
	ModuleSpec,
	PowerupId,
	PowerupSpec,
	ShipClassId,
	ShipClassSpec,
	ShopUpgradeId,
	ShopUpgradeSpec
} from '#lib/games/nebula-dash/game/types.js';

export const SHIP_ORDER: readonly ShipClassId[] = ['valkyrie', 'titan', 'spectre'];

export const SHIP_CLASSES: Readonly<Record<ShipClassId, ShipClassSpec>> = {
	valkyrie: {
		id: 'valkyrie',
		key: '1',
		sprite: 'player_valkyrie',
		name: 'VX-9 Valkyrie',
		shortName: 'Valkyrie',
		role: 'Interceptor · High Speed',
		accent: '#68c3c9',
		desc: 'Twin rapid-cycle plasma cannons, +18% agility, shortest Phase Dash cooldown.',
		hullBase: 100,
		shieldBase: 55,
		speedMult: 1.18,
		fireRateMult: 1.22,
		damageMult: 0.92,
		dashMult: 0.78,
		pattern: 'twin',
		innatePierce: 0,
		innateEmpMult: 1.0
	},
	titan: {
		id: 'titan',
		key: '2',
		sprite: 'player_titan',
		name: 'MK-IV Titan',
		shortName: 'Titan',
		role: 'Gunship · Armored',
		accent: '#62b38a',
		desc: 'Wide triple heavy plasma salvo, +45% Hull & +35% Shield capacity.',
		hullBase: 145,
		shieldBase: 75,
		speedMult: 0.88,
		fireRateMult: 0.86,
		damageMult: 1.18,
		dashMult: 1.12,
		pattern: 'triple',
		innatePierce: 0,
		innateEmpMult: 1.0
	},
	spectre: {
		id: 'spectre',
		key: '3',
		sprite: 'player_spectre',
		name: 'SR-7 Spectre',
		shortName: 'Spectre',
		role: 'Rail-Wing · Pierce',
		accent: '#a98cc9',
		desc: 'Innate +1 piercing rail-slugs, +30% EMP charge rate, +28% bolt damage.',
		hullBase: 95,
		shieldBase: 65,
		speedMult: 1.08,
		fireRateMult: 0.94,
		damageMult: 1.28,
		dashMult: 0.92,
		pattern: 'rail',
		innatePierce: 1,
		innateEmpMult: 1.3
	}
};

export const DIFFICULTY_ORDER: readonly DifficultyId[] = ['veteran', 'ace', 'nightmare'];

export const DIFFICULTIES: Readonly<Record<DifficultyId, DifficultySpec>> = {
	veteran: {
		id: 'veteran',
		index: 0,
		label: 'Veteran',
		hpMult: 1.0,
		bulletSpeedMult: 1.0,
		fireRateMult: 1.0,
		spawnMult: 1.0,
		eliteChance: 0.06,
		rewardMult: 1.0,
		desc: 'Balanced arcade bullet density and clear boss telegraphs.'
	},
	ace: {
		id: 'ace',
		index: 1,
		label: 'Ace Pilot',
		hpMult: 1.35,
		bulletSpeedMult: 1.18,
		fireRateMult: 1.22,
		spawnMult: 1.18,
		eliteChance: 0.12,
		rewardMult: 1.4,
		desc: 'Faster volleys, elite squadrons, +35% HP, +40% Score & Alloy.'
	},
	nightmare: {
		id: 'nightmare',
		index: 2,
		label: 'Nightmare',
		hpMult: 1.8,
		bulletSpeedMult: 1.36,
		fireRateMult: 1.48,
		spawnMult: 1.38,
		eliteChance: 0.2,
		rewardMult: 1.9,
		desc: 'Dense curtains, rapid sniper locks, fierce bosses, +90% Score.'
	}
};

export const ACTIVE_POWERUP_ORDER: readonly ActivePowerupId[] = [
	'overdrive',
	'beam',
	'shield',
	'wingmen',
	'chrono'
];

export const POWERUP_ORDER: readonly PowerupId[] = [...ACTIVE_POWERUP_ORDER, 'repair'];

export const POWERUPS: Readonly<Record<PowerupId, PowerupSpec>> = {
	overdrive: {
		id: 'overdrive',
		name: 'Overdrive Core',
		sprite: 'pu_overdrive',
		color: '#d49a4c',
		duration: 10
	},
	beam: {
		id: 'beam',
		name: 'Hyper Spread',
		sprite: 'pu_beam',
		color: '#68c3c9',
		duration: 9
	},
	shield: {
		id: 'shield',
		name: 'Aegis Surge',
		sprite: 'pu_shield',
		color: '#7caae0',
		duration: 8
	},
	wingmen: {
		id: 'wingmen',
		name: 'Wingman Squad',
		sprite: 'pu_wingmen',
		color: '#62b38a',
		duration: 12
	},
	chrono: {
		id: 'chrono',
		name: 'Chrono Field',
		sprite: 'pu_chrono',
		color: '#a98cc9',
		duration: 7
	},
	repair: {
		id: 'repair',
		name: 'Nanite Repair',
		sprite: 'pu_repair',
		color: '#62b38a',
		duration: 0
	}
};

export const MODULE_ORDER: readonly ModuleId[] = [
	'multishot',
	'homing',
	'drone',
	'chain',
	'pierce',
	'dashnova',
	'cryo',
	'magnet',
	'overclock'
];

export const MODULES: Readonly<Record<ModuleId, ModuleSpec>> = {
	multishot: {
		id: 'multishot',
		name: 'Split Plasma Array',
		maxRank: 4,
		describe: (r) => `+${(r + 1) * 2} angled plasma barrels on primary volleys.`
	},
	homing: {
		id: 'homing',
		name: 'Seeker Micro-Missiles',
		maxRank: 4,
		describe: (r) => `Auto-launches ${2 + r} heat-seeking warheads every 1.05s.`
	},
	drone: {
		id: 'drone',
		name: 'Orbital Defense Drones',
		maxRank: 3,
		describe: (r) => `Maintains ${r + 1} orbiting drones that fire & block enemy shots.`
	},
	chain: {
		id: 'chain',
		name: 'Arc Lightning Coils',
		maxRank: 3,
		describe: (r) => `Primary hits chain to ${2 + r} targets for ${38 + r * 15}% damage.`
	},
	pierce: {
		id: 'pierce',
		name: 'Rail-Slug Penetrators',
		maxRank: 3,
		describe: (r) => `Shots pierce +${r + 1} targets with +${(r + 1) * 16}% bolt speed.`
	},
	dashnova: {
		id: 'dashnova',
		name: 'Phase Shockwave',
		maxRank: 3,
		describe: (r) => `Phase Dash clears bullets in a ${125 + (r + 1) * 35}px AoE blast.`
	},
	cryo: {
		id: 'cryo',
		name: 'Cryo-Core Rounds',
		maxRank: 3,
		describe: (r) => `Chills hostiles, slowing speed & fire rate by ${Math.min(60, 28 + r * 12)}%.`
	},
	magnet: {
		id: 'magnet',
		name: 'Nanite Salvage Core',
		maxRank: 3,
		describe: (r) => `+${(r + 1) * 22}% Alloy yield & heals +2 Hull every 25 Alloy (Rank 2+).`
	},
	overclock: {
		id: 'overclock',
		name: 'Hyper-Capacitor',
		maxRank: 3,
		describe: (r) => `EMP charges +${(r + 1) * 35}% faster & grants Overdrive on blast.`
	}
};

export const SHOP_UPGRADE_ORDER: readonly ShopUpgradeId[] = [
	'repair',
	'damage',
	'firerate',
	'maxhull',
	'shield',
	'speed',
	'magnet'
];

export const SHOP_UPGRADES: Readonly<Record<ShopUpgradeId, ShopUpgradeSpec>> = {
	repair: {
		id: 'repair',
		name: 'Hull Nanite Repair',
		desc: 'Restores +45% Max Hull integrity.',
		baseCost: 22,
		costStep: 10,
		maxLevel: 99,
		repeatable: true
	},
	damage: {
		id: 'damage',
		name: 'Plasma Amp Core',
		desc: '+18% primary & missile damage.',
		baseCost: 30,
		costStep: 22,
		maxLevel: 8,
		repeatable: false
	},
	firerate: {
		id: 'firerate',
		name: 'Cyclic Accelerator',
		desc: '+14% primary weapon fire rate.',
		baseCost: 32,
		costStep: 24,
		maxLevel: 7,
		repeatable: false
	},
	maxhull: {
		id: 'maxhull',
		name: 'Titanium Bulkheads',
		desc: '+35 Max Hull & restores +35 Hull.',
		baseCost: 28,
		costStep: 20,
		maxLevel: 7,
		repeatable: false
	},
	shield: {
		id: 'shield',
		name: 'Aegis Matrix',
		desc: '+25 Max Shield & +25% recharge rate.',
		baseCost: 30,
		costStep: 22,
		maxLevel: 7,
		repeatable: false
	},
	speed: {
		id: 'speed',
		name: 'Vector Thrusters',
		desc: '+10% speed & shorter Phase Dash cooldown.',
		baseCost: 26,
		costStep: 18,
		maxLevel: 6,
		repeatable: false
	},
	magnet: {
		id: 'magnet',
		name: 'Tractor Beam',
		desc: '+35% Alloy & Power-Up magnet range.',
		baseCost: 20,
		costStep: 16,
		maxLevel: 5,
		repeatable: false
	}
};

export const ENEMY_ARCHETYPES: Readonly<Record<EnemyKind, EnemyArchetypeSpec>> = {
	scout: {
		kind: 'scout',
		sprite: 'enemy_scout',
		size: 46,
		radius: 22,
		hp: 54,
		speed: 155,
		score: 110,
		scrap: 6,
		color: '#7caae0',
		fireRate: 1.75
	},
	interceptor: {
		kind: 'interceptor',
		sprite: 'enemy_interceptor',
		size: 52,
		radius: 24,
		hp: 84,
		speed: 220,
		score: 165,
		scrap: 8,
		color: '#a98cc9',
		fireRate: 1.4
	},
	swarmer: {
		kind: 'swarmer',
		sprite: 'enemy_swarmer',
		size: 40,
		radius: 18,
		hp: 34,
		speed: 295,
		score: 90,
		scrap: 4,
		color: '#d98c5a',
		fireRate: 99
	},
	gunship: {
		kind: 'gunship',
		sprite: 'enemy_gunship',
		size: 66,
		radius: 32,
		hp: 225,
		speed: 92,
		score: 310,
		scrap: 15,
		color: '#d66970',
		fireRate: 1.55
	},
	sniper: {
		kind: 'sniper',
		sprite: 'enemy_sniper',
		size: 54,
		radius: 25,
		hp: 125,
		speed: 118,
		score: 260,
		scrap: 13,
		color: '#d4ab4e',
		fireRate: 2.35
	},
	carrier: {
		kind: 'carrier',
		sprite: 'enemy_carrier',
		size: 74,
		radius: 36,
		hp: 320,
		speed: 74,
		score: 400,
		scrap: 20,
		color: '#5fb4ad',
		fireRate: 2.85
	},
	dart: {
		kind: 'dart',
		sprite: 'enemy_dart',
		size: 46,
		radius: 21,
		hp: 72,
		speed: 245,
		score: 150,
		scrap: 7,
		color: '#d98c5a',
		fireRate: 99
	},
	sentinel: {
		kind: 'sentinel',
		sprite: 'enemy_sentinel',
		size: 62,
		radius: 29,
		hp: 280,
		speed: 98,
		score: 360,
		scrap: 18,
		color: '#68c3c9',
		fireRate: 1.95
	},
	minelayer: {
		kind: 'minelayer',
		sprite: 'enemy_minelayer',
		size: 58,
		radius: 27,
		hp: 240,
		speed: 108,
		score: 310,
		scrap: 15,
		color: '#d49a4c',
		fireRate: 2.45
	}
};

export function isShipClassId(value: unknown): value is ShipClassId {
	return value === 'valkyrie' || value === 'titan' || value === 'spectre';
}

export function isDifficultyId(value: unknown): value is DifficultyId {
	return value === 'veteran' || value === 'ace' || value === 'nightmare';
}

export function getShipIndex(id: ShipClassId): number {
	return SHIP_ORDER.indexOf(id);
}

export function getDifficultyIndex(id: DifficultyId): number {
	return DIFFICULTIES[id].index;
}
