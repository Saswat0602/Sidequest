import type { SectorSpec } from '#lib/games/nebula-dash/game/types.js';

export const CAMPAIGN_SECTOR_COUNT = 6;

export const CAMPAIGN_SECTORS: readonly SectorSpec[] = [
	{
		num: 1,
		name: 'Orbital Perimeter',
		accent: '#68c3c9',
		waves: [
			{ formation: 'line', counts: { scout: 8, interceptor: 3 }, interval: 0.64 },
			{ formation: 'chevron', counts: { scout: 8, interceptor: 5, swarmer: 6 }, interval: 0.56 },
			{ formation: 'pincer', counts: { interceptor: 6, swarmer: 6, gunship: 3 }, interval: 0.52 }
		],
		boss: null
	},
	{
		num: 2,
		name: 'Iron Vanguard Blockade',
		accent: '#d66970',
		waves: [
			{
				formation: 'chevron',
				counts: { interceptor: 6, dart: 4, swarmer: 6, gunship: 3, sniper: 2 },
				interval: 0.5
			},
			{
				formation: 'pincer',
				counts: { scout: 5, sentinel: 2, sniper: 4, gunship: 3, carrier: 1 },
				interval: 0.46
			}
		],
		boss: {
			id: 'vanguard',
			sprite: 'boss_vanguard',
			name: 'Iron Vanguard Dreadnought',
			hp: 1750,
			color: '#d66970',
			width: 176,
			height: 132,
			scrapReward: 95,
			phases: 2,
			hasTurrets: true
		}
	},
	{
		num: 3,
		name: 'Asteroid Killzone',
		accent: '#d49a4c',
		waves: [
			{
				formation: 'stagger',
				counts: { interceptor: 6, dart: 4, swarmer: 9, minelayer: 2, sniper: 4, carrier: 2 },
				interval: 0.44
			},
			{
				formation: 'chevron',
				counts: { gunship: 4, sentinel: 2, sniper: 5, swarmer: 9, carrier: 2 },
				interval: 0.41
			},
			{
				formation: 'pincer',
				counts: { interceptor: 7, dart: 4, gunship: 4, minelayer: 2, sniper: 4, carrier: 2 },
				interval: 0.39
			}
		],
		boss: null
	},
	{
		num: 4,
		name: 'Solaris Citadel',
		accent: '#c88c42',
		waves: [
			{
				formation: 'line',
				counts: { swarmer: 10, dart: 4, gunship: 4, sentinel: 2, sniper: 5, carrier: 2 },
				interval: 0.39
			},
			{
				formation: 'pincer',
				counts: { interceptor: 8, minelayer: 3, gunship: 5, sniper: 5, carrier: 3 },
				interval: 0.36
			}
		],
		boss: {
			id: 'citadel',
			sprite: 'boss_citadel',
			name: 'Solaris Citadel Carrier',
			hp: 2650,
			color: '#d4ab4e',
			width: 186,
			height: 146,
			scrapReward: 135,
			phases: 2,
			hasTurrets: true
		}
	},
	{
		num: 5,
		name: 'Ion Storm Gauntlet',
		accent: '#a98cc9',
		waves: [
			{
				formation: 'chevron',
				counts: { interceptor: 12, swarmer: 16, sniper: 6, gunship: 5 },
				interval: 0.35
			},
			{
				formation: 'stagger',
				counts: { gunship: 7, carrier: 3, sniper: 6, swarmer: 16 },
				interval: 0.33
			},
			{
				formation: 'pincer',
				counts: { interceptor: 12, gunship: 7, carrier: 4, sniper: 6 },
				interval: 0.31
			}
		],
		boss: {
			id: 'leviathan',
			sprite: 'boss_leviathan',
			name: 'Cyber Leviathan',
			hp: 3650,
			color: '#a98cc9',
			width: 212,
			height: 142,
			scrapReward: 185,
			phases: 3,
			hasTurrets: true
		}
	},
	{
		num: 6,
		name: 'Singularity Nexus',
		accent: '#c48cb8',
		waves: [
			{
				formation: 'chevron',
				counts: { interceptor: 12, gunship: 6, sniper: 6, carrier: 3 },
				interval: 0.33
			},
			{
				formation: 'pincer',
				counts: { swarmer: 20, gunship: 7, carrier: 4, sniper: 6 },
				interval: 0.3
			}
		],
		boss: {
			id: 'omega',
			sprite: 'boss_omega',
			name: 'Omega Singularity Mothership',
			hp: 4600,
			color: '#c48cb8',
			width: 248,
			height: 172,
			scrapReward: 250,
			phases: 3,
			hasTurrets: true
		}
	}
];

export const BOSS_RUSH_SECTORS: readonly SectorSpec[] = [
	{
		num: 1,
		backdropTier: CAMPAIGN_SECTORS[1].num,
		name: 'Boss Rush · Blockade',
		accent: CAMPAIGN_SECTORS[1].accent,
		waves: [],
		boss: CAMPAIGN_SECTORS[1].boss
	},
	{
		num: 2,
		backdropTier: CAMPAIGN_SECTORS[3].num,
		name: 'Boss Rush · Citadel',
		accent: CAMPAIGN_SECTORS[3].accent,
		waves: [],
		boss: CAMPAIGN_SECTORS[3].boss
	},
	{
		num: 3,
		backdropTier: CAMPAIGN_SECTORS[5].num,
		name: 'Boss Rush · Singularity',
		accent: CAMPAIGN_SECTORS[5].accent,
		waves: [],
		boss: CAMPAIGN_SECTORS[5].boss
	}
];

export function buildBossRushSector(sectorIndex: number): SectorSpec {
	const safeIdx = Math.max(0, Math.min(BOSS_RUSH_SECTORS.length - 1, Math.floor(sectorIndex)));
	return BOSS_RUSH_SECTORS[safeIdx];
}

export function buildSectorSpec(sectorIndex: number): SectorSpec {
	const safeIdx = Math.max(0, Math.floor(sectorIndex));
	if (safeIdx < CAMPAIGN_SECTORS.length) {
		return CAMPAIGN_SECTORS[safeIdx];
	}
	const num = safeIdx + 1;
	const scale = 1 + (safeIdx - CAMPAIGN_SECTORS.length + 1) * 0.35;
	return {
		num,
		name: `Void Overdrive ${num}`,
		accent: '#c48cb8',
		waves: [
			{
				formation: 'chevron',
				counts: {
					interceptor: Math.round(12 * scale),
					gunship: Math.round(6 * scale),
					sniper: Math.round(6 * scale),
					carrier: Math.round(3 * scale)
				},
				interval: 0.3
			},
			{
				formation: 'pincer',
				counts: {
					swarmer: Math.round(20 * scale),
					gunship: Math.round(7 * scale),
					carrier: Math.round(4 * scale),
					sniper: Math.round(6 * scale)
				},
				interval: 0.28
			}
		],
		boss:
			num % 2 === 0
				? {
						id: 'omega',
						sprite: 'boss_omega',
						name: `Omega Leviathan MK-${num}`,
						hp: Math.round(5200 * scale),
						color: '#c48cb8',
						width: 248,
						height: 172,
						scrapReward: 260,
						phases: 3,
						hasTurrets: true
					}
				: null
	};
}
