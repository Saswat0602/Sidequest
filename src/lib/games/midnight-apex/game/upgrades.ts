import type {
	CarDefinition,
	MidnightApexStats,
	RunPerkDefinition,
	UpgradeDefinition
} from '#lib/games/midnight-apex/game/types.js';

export const UPGRADES: readonly UpgradeDefinition[] = [
	{
		id: 'card_twin_turbo',
		name: 'Twin-Turbo V12',
		category: 'Engine',
		rarity: 'Epic',
		maxTier: 5,
		costs: [1500, 3200, 6500, 12000, 22000],
		statTag: '+18 KM/H',
		description: '+18 KM/H Top Speed & +12% acceleration response per tier.',
		accentHex: '#38bdf8'
	},
	{
		id: 'card_plasma_nitro',
		name: 'Plasma N2O Tank',
		category: 'Nitrous',
		rarity: 'Epic',
		maxTier: 5,
		costs: [1800, 3600, 7200, 13500, 24000],
		statTag: '+25% N2O',
		description: '+25% Nitro capacity & +20 KM/H boost velocity per tier.',
		accentHex: '#22d3ee'
	},
	{
		id: 'card_carbon_chassis',
		name: 'Carbon Armor Frame',
		category: 'Chassis',
		rarity: 'Rare',
		maxTier: 5,
		costs: [1400, 2800, 5600, 10500, 19000],
		statTag: '+25 HULL',
		description: '+25 Max Chassis HP & -10% collision damage per tier.',
		accentHex: '#34d399'
	},
	{
		id: 'card_drift_slicks',
		name: 'Apex Drift Slicks',
		category: 'Handling',
		rarity: 'Rare',
		maxTier: 5,
		costs: [1300, 2600, 5200, 9800, 18000],
		statTag: '+1.8 GRIP',
		description: '+1.8 lateral grip & +20% curve stability per tier.',
		accentHex: '#fbbf24'
	},
	{
		id: 'card_ram_bumper',
		name: 'Titanium Ram Prow',
		category: 'Combat',
		rarity: 'Epic',
		maxTier: 5,
		costs: [2200, 4400, 8800, 16000, 28000],
		statTag: '+25% SLAM',
		description: '+25% Police Takedown damage & +50% Nitro burst on slam.',
		accentHex: '#fb7185'
	},
	{
		id: 'card_emp_jammer',
		name: 'EMP Pulse Gadget',
		category: 'Gadget',
		rarity: 'Legendary',
		maxTier: 3,
		costs: [5000, 12000, 25000],
		statTag: 'EMP [E]',
		description: 'Active [E] EMP blast stuns cops & cuts roadblock lasers (25s → 14s CD).',
		accentHex: '#c084fc'
	},
	{
		id: 'card_magnet_ecu',
		name: 'Credit Magnet ECU',
		category: 'Utility',
		rarity: 'Rare',
		maxTier: 3,
		costs: [2000, 5500, 12000],
		statTag: 'ALL LANES',
		description: 'Pulls Nitro cells, repairs & cash across 2 / 3 / all 4 lanes.',
		accentHex: '#60a5fa'
	},
	{
		id: 'card_overclock_ecu',
		name: 'Apex Overclock Chip',
		category: 'Mythic',
		rarity: 'Mythic',
		maxTier: 1,
		costs: [15000],
		statTag: 'GEAR 7',
		description: 'Unlocks Gear 7 Overdrive (+35 KM/H) & stronger near-miss Nitro bursts.',
		accentHex: '#f472b6'
	}
];

export const RUN_PERKS: readonly RunPerkDefinition[] = [
	{
		id: 'card_ghost_phase',
		name: 'Phase Cloak',
		tag: 'LEGENDARY',
		statTag: '2.5S GHOST',
		description: 'Phase cleanly through traffic for 2.5s whenever Nitro ignites.',
		accentHex: '#67e8f9'
	},
	{
		id: 'card_bounty_mult',
		name: 'Syndicate Bounty ×2',
		tag: 'EPIC',
		statTag: '2× CASH',
		description: 'Doubles all street cash earned from pickups, takedowns & stage clear.',
		accentHex: '#fbbf24'
	},
	{
		id: 'perk_nitro_surge',
		name: 'Cryo Nitro Injectors',
		tag: 'RARE',
		statTag: '-28% DRAIN',
		description: 'Slows Nitro consumption by 28% and tops off tank immediately.',
		accentHex: '#22d3ee'
	},
	{
		id: 'perk_armor_patch',
		name: 'Reactive Nanoweave',
		tag: 'RARE',
		statTag: '+45 HULL',
		description: 'Expands Max Chassis HP by 45 and restores full armor.',
		accentHex: '#34d399'
	},
	{
		id: 'perk_combo_focus',
		name: 'Apex Instinct',
		tag: 'EPIC',
		statTag: '+2.5S CHAIN',
		description: 'Extends Near-Miss combo timer by 2.5s & +35% ram force.',
		accentHex: '#fb7185'
	},
	{
		id: 'perk_emp_capacitor',
		name: 'Overcharge Capacitor',
		tag: 'EPIC',
		statTag: '-35% EMP CD',
		description: 'Cuts Active [E] EMP cooldown by 35% and refills Nitro on cast.',
		accentHex: '#c084fc'
	}
];

export function getUpgradeById(id: string): UpgradeDefinition | null {
	return UPGRADES.find((u) => u.id === id) ?? null;
}

export function getRunPerkById(id: string): RunPerkDefinition | null {
	return RUN_PERKS.find((p) => p.id === id) ?? null;
}

export function getUpgradeTierCost(id: string, currentTier: number): number | null {
	const def = getUpgradeById(id);
	if (!def || currentTier < 0 || currentTier >= def.maxTier) return null;
	return def.costs[currentTier] ?? null;
}

export function computeEffectiveStats(
	car: CarDefinition,
	upgradeTiers: Readonly<Record<string, number>>,
	activePerkIds: readonly string[]
): MidnightApexStats {
	const turboLv = upgradeTiers.card_twin_turbo ?? 0;
	const nitroLv = upgradeTiers.card_plasma_nitro ?? 0;
	const hullLv = upgradeTiers.card_carbon_chassis ?? 0;
	const gripLv = upgradeTiers.card_drift_slicks ?? 0;
	const ramLv = upgradeTiers.card_ram_bumper ?? 0;
	const empLv = upgradeTiers.card_emp_jammer ?? 0;
	const magLv = upgradeTiers.card_magnet_ecu ?? 0;
	const ecuLv = upgradeTiers.card_overclock_ecu ?? 0;

	const hasGhost = activePerkIds.includes('card_ghost_phase');
	const hasBounty = activePerkIds.includes('card_bounty_mult');
	const hasCryo = activePerkIds.includes('perk_nitro_surge');
	const hasArmor = activePerkIds.includes('perk_armor_patch');
	const hasFocus = activePerkIds.includes('perk_combo_focus');
	const hasCap = activePerkIds.includes('perk_emp_capacitor');

	const empBase = empLv >= 3 ? 14 : empLv === 2 ? 19 : 25;
	const traits = car.powerTraits;
	const lateralGripMult = traits.lateralGripMult ?? (car.isF1 ? 2.2 : 1);
	const crashMass = traits.crashMass ?? (car.isF1 ? 0.78 : car.hull >= 165 ? 1.45 : 1.05);

	return {
		topSpeed: car.topSpeed + turboLv * 18 + (ecuLv > 0 ? 35 : 0),
		boostSpeed:
			car.boostSpeed + nitroLv * 20 + (traits.nitroTopSpeedBonus ?? 0) + (ecuLv > 0 ? 35 : 0),
		handling: car.handling + gripLv * 1.8,
		driftGrip: (car.driftGrip + gripLv * 0.2) * lateralGripMult,
		maxHull: car.hull + hullLv * 25 + (hasArmor ? 45 : 0),
		maxNitro: 100 + nitroLv * 25,
		nitroDrainPerSec: 29 * (traits.nitroDrainMult ?? 1) * (hasCryo ? 0.72 : 1),
		launchAccelMult: traits.launchAccelMult ?? 1,
		passiveNitroRegenPerSec: traits.passiveNitroRegenPerSec ?? 4.5,
		driftNitroFillMult: traits.driftNitroFillMult ?? 1,
		driftSpeedLossMult: traits.driftSpeedLossMult ?? 1,
		ramPower:
			car.ramPower * (1 + ramLv * 0.25) * (traits.ramPowerMult ?? 1) * (hasFocus ? 1.35 : 1),
		damageMult: Math.max(0.4, (traits.damageMult ?? 1) * (1 - hullLv * 0.1)),
		wallScrapeDamageMult: traits.wallScrapeDamageMult ?? 1,
		heatRateMult: traits.heatRateMult ?? 1,
		nearMissNitroGain: (traits.nearMissNitroGain ?? 18) + (ecuLv > 0 ? 8 : 0),
		comboWindowSec: (traits.comboWindowSec ?? 4.2) + (hasFocus ? 2.5 : 0),
		maxCombo: traits.maxCombo ?? 12,
		curveImmunity: Boolean(traits.curveImmunity || car.isF1),
		hullRegenPerSec: (traits.hullRegenRatioPerSec ?? 0) * car.hull,
		magnetLanes: magLv >= 3 ? 4 : magLv === 2 ? 3 : magLv === 1 ? 2 : 0,
		empCooldownSec: empBase * (traits.empCooldownMult ?? 1) * (hasCap ? 0.65 : 1),
		maxGear: ecuLv > 0 ? 7 : 6,
		hitboxScale: traits.hitboxScale ?? 1,
		plowSuvSafe: Boolean(traits.plowSuvSafe),
		phaseCloakOnBoost: Boolean(hasGhost || traits.phaseCloakOnBoost),
		nitroIgnitionEmp: Boolean(traits.nitroIgnitionEmp),
		chopperMineJammer: Boolean(traits.chopperMineJammer),
		drsAero: Boolean(traits.drsAero || car.isF1),
		bountyMult: (traits.bountyMult ?? 1) * (hasBounty ? 2 : 1),
		isF1: car.isF1,
		carHalfWidth: car.mesh3D.width * 0.5,
		crashMass,
		lateralGripMult
	};
}
