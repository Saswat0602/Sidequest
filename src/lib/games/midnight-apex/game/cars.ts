import type {
	CarDefinition,
	LiveryDefinition,
	LiveryId
} from '#lib/games/midnight-apex/game/types.js';

export const CARS: readonly CarDefinition[] = [
	{
		id: 'car_01_apex_gtr',
		name: 'APEX GT-R',
		shortName: 'APEX GT-R',
		carClass: 'C',
		unlockCost: 0,
		unlockStage: 0,
		bossUnlockOnly: false,
		unlockReq: 'Starter',
		topSpeed: 318,
		boostSpeed: 425,
		handling: 18.5,
		driftGrip: 0.92,
		hull: 100,
		ramPower: 1.0,
		engineProfile: 'v6',
		perk: 'Apex Slipstream: +15% Nitro gain on Near-Misses',
		gadget: 'Nitro Surge',
		mesh3D: {
			bodyHex: 0x06b6d4,
			accentHex: 0x67e8f9,
			trimHex: 0x0f172a,
			width: 2.15,
			length: 4.7,
			spoiler: 'gt'
		}
	},
	{
		id: 'car_02_silvia_s15',
		name: 'SILVIA DRIFT-S15',
		shortName: 'SILVIA S15',
		carClass: 'C',
		unlockCost: 4500,
		unlockStage: 1,
		bossUnlockOnly: false,
		unlockReq: 'Stage 1 · $4.5k',
		topSpeed: 312,
		boostSpeed: 418,
		handling: 22.4,
		driftGrip: 1.15,
		hull: 92,
		ramPower: 0.9,
		engineProfile: 'v6',
		perk: 'Curve Whip: Zero curve speed loss + higher drift stability',
		gadget: 'Drift Snap',
		mesh3D: {
			bodyHex: 0xc026d3,
			accentHex: 0xf5d0fe,
			trimHex: 0x1e1b4b,
			width: 2.08,
			length: 4.55,
			spoiler: 'ducktail'
		}
	},
	{
		id: 'car_03_venom_v8',
		name: 'VENOM MUSCLE V8',
		shortName: 'VENOM V8',
		carClass: 'B',
		unlockCost: 9000,
		unlockStage: 2,
		bossUnlockOnly: false,
		unlockReq: 'Stage 2 · $9k',
		topSpeed: 324,
		boostSpeed: 435,
		handling: 16.5,
		driftGrip: 0.85,
		hull: 138,
		ramPower: 1.45,
		engineProfile: 'v12',
		perk: 'Battering Ram: +35% Cop Takedown DMG & softer wall scrapes',
		gadget: 'Shock Ram',
		mesh3D: {
			bodyHex: 0xea580c,
			accentHex: 0xfde047,
			trimHex: 0x111827,
			width: 2.32,
			length: 4.95,
			spoiler: 'ducktail'
		}
	},
	{
		id: 'car_04_phantom_nsx',
		name: 'PHANTOM NSX-R',
		shortName: 'PHANTOM NSX',
		carClass: 'B',
		unlockCost: 15000,
		unlockStage: 2,
		bossUnlockOnly: false,
		unlockReq: 'Stage 2 · $15k',
		topSpeed: 334,
		boostSpeed: 448,
		handling: 20.8,
		driftGrip: 1.05,
		hull: 98,
		ramPower: 0.95,
		engineProfile: 'v6',
		perk: 'Radar Cloak: Heat builds 30% slower & 20% slimmer dodge hitbox',
		gadget: 'Stealth Jammer',
		mesh3D: {
			bodyHex: 0x059669,
			accentHex: 0x6ee7b7,
			trimHex: 0x090d1e,
			width: 2.02,
			length: 4.6,
			spoiler: 'gt'
		}
	},
	{
		id: 'car_05_valkyrie_v12',
		name: 'VALKYRIE V12',
		shortName: 'VALKYRIE V12',
		carClass: 'A',
		unlockCost: 24000,
		unlockStage: 3,
		bossUnlockOnly: false,
		unlockReq: 'Stage 3 · $24k',
		topSpeed: 352,
		boostSpeed: 472,
		handling: 21.5,
		driftGrip: 1.08,
		hull: 94,
		ramPower: 1.0,
		engineProfile: 'v12',
		perk: 'Overdrive Ignition: Nitro lasts 25% longer & +15% cruise pace',
		gadget: 'Afterburner',
		mesh3D: {
			bodyHex: 0xf59e0b,
			accentHex: 0xfef08a,
			trimHex: 0x1e293b,
			width: 2.18,
			length: 4.82,
			spoiler: 'f1'
		}
	},
	{
		id: 'car_06_interceptor_x',
		name: 'INTERCEPTOR X',
		shortName: 'INTERCEPTOR X',
		carClass: 'A',
		unlockCost: 32000,
		unlockStage: 3,
		bossUnlockOnly: false,
		unlockReq: 'Stage 3 · $32k',
		topSpeed: 330,
		boostSpeed: 442,
		handling: 17.8,
		driftGrip: 0.94,
		hull: 160,
		ramPower: 1.65,
		engineProfile: 'v12',
		perk: 'Titanium Prow: Nitro-plows SUVs & cruisers with zero hull loss',
		gadget: 'Shield Prow',
		mesh3D: {
			bodyHex: 0xe11d48,
			accentHex: 0xfda4af,
			trimHex: 0x090d16,
			width: 2.36,
			length: 4.9,
			spoiler: 'gt'
		}
	},
	{
		id: 'car_07_ronin_rx',
		name: 'RONIN TURBO-RX',
		shortName: 'RONIN RX',
		carClass: 'S',
		unlockCost: 45000,
		unlockStage: 4,
		bossUnlockOnly: false,
		unlockReq: 'Stage 4 · $45k',
		topSpeed: 358,
		boostSpeed: 482,
		handling: 23.2,
		driftGrip: 1.18,
		hull: 112,
		ramPower: 1.15,
		engineProfile: 'v6',
		perk: 'Chain Reactor: Near-Miss combo lasts 6.5s & stacks up to ×20',
		gadget: 'Combo Surge',
		mesh3D: {
			bodyHex: 0x2563eb,
			accentHex: 0xf472b6,
			trimHex: 0x0f172a,
			width: 2.14,
			length: 4.68,
			spoiler: 'gt'
		}
	},
	{
		id: 'car_08_spectre_lmdh',
		name: 'SPECTRE LMDH',
		shortName: 'SPECTRE LMDH',
		carClass: 'S',
		unlockCost: 65000,
		unlockStage: 5,
		bossUnlockOnly: false,
		unlockReq: 'Stage 5 · $65k',
		topSpeed: 370,
		boostSpeed: 496,
		handling: 24.5,
		driftGrip: 1.3,
		hull: 120,
		ramPower: 1.2,
		engineProfile: 'v12',
		perk: 'Downforce Lock: Immune to outward centrifugal curve drift',
		gadget: 'DRS Aero',
		mesh3D: {
			bodyHex: 0xf8fafc,
			accentHex: 0x22d3ee,
			trimHex: 0x1e293b,
			width: 2.24,
			length: 5.05,
			spoiler: 'f1'
		}
	},
	{
		id: 'car_09_solaris_ev',
		name: 'SOLARIS HYPER-EV',
		shortName: 'SOLARIS EV',
		carClass: 'X',
		unlockCost: 90000,
		unlockStage: 5,
		bossUnlockOnly: false,
		unlockReq: 'Stage 5 · $90k',
		topSpeed: 382,
		boostSpeed: 510,
		handling: 24.0,
		driftGrip: 1.22,
		hull: 128,
		ramPower: 1.3,
		engineProfile: 'ev',
		perk: 'EMP Ignition: Starting Nitro fires a mini EMP pushing cops aside',
		gadget: 'EMP Pulse',
		mesh3D: {
			bodyHex: 0x6366f1,
			accentHex: 0x38bdf8,
			trimHex: 0x090d1e,
			width: 2.2,
			length: 4.88,
			spoiler: 'f1'
		}
	},
	{
		id: 'car_10_omega_apex',
		name: 'OMEGA APEX-01',
		shortName: 'OMEGA APEX',
		carClass: 'X',
		unlockCost: 0,
		unlockStage: 6,
		bossUnlockOnly: true,
		unlockReq: 'Defeat Stage 6 Boss',
		topSpeed: 405,
		boostSpeed: 545,
		handling: 26.0,
		driftGrip: 1.35,
		hull: 175,
		ramPower: 1.75,
		engineProfile: 'ev',
		perk: 'Apex Sovereign: Auto-regen 3% Hull/s, 2× Nitro fill & Phase-Boost',
		gadget: 'Hyper EMP',
		mesh3D: {
			bodyHex: 0x1e293b,
			accentHex: 0xfbbf24,
			trimHex: 0x020617,
			width: 2.28,
			length: 5.0,
			spoiler: 'f1'
		}
	}
];

export const LIVERIES: readonly LiveryDefinition[] = [
	{
		id: 'default',
		label: 'Stock Paint',
		cost: 0,
		bodyOverride: null,
		accentOverride: null,
		trimOverride: null
	},
	{
		id: 'tokyo',
		label: 'Tokyo Cyan',
		cost: 1200,
		bodyOverride: 0x0891b2,
		accentOverride: 0x67e8f9,
		trimOverride: 0x0b1120
	},
	{
		id: 'bloodmoon',
		label: 'Crimson GT',
		cost: 1800,
		bodyOverride: 0xbe123c,
		accentOverride: 0xfda4af,
		trimOverride: 0x111113
	},
	{
		id: 'acid',
		label: 'Acid Lime',
		cost: 2200,
		bodyOverride: 0x65a30d,
		accentOverride: 0xd9f99d,
		trimOverride: 0x0f1419
	},
	{
		id: 'gold',
		label: 'Apex Gold',
		cost: 3500,
		bodyOverride: 0xd97706,
		accentOverride: 0xfef08a,
		trimOverride: 0x141413
	},
	{
		id: 'stealth',
		label: 'Matte Carbon',
		cost: 2800,
		bodyOverride: 0x262624,
		accentOverride: 0xa3e635,
		trimOverride: 0x0d0d0c
	}
];

export function getCarById(id: string): CarDefinition {
	return CARS.find((c) => c.id === id) ?? CARS[0];
}

export function getLiveryById(id: string): LiveryDefinition {
	return LIVERIES.find((l) => l.id === id) ?? LIVERIES[0];
}

export function isValidCarId(id: string): boolean {
	return CARS.some((c) => c.id === id);
}

export function isValidLiveryId(id: string): id is LiveryId {
	return LIVERIES.some((l) => l.id === id);
}
