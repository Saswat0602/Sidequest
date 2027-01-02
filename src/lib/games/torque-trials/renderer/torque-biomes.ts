import type { TorqueBiomeId } from '#lib/games/torque-trials/game/types.js';

export interface BiomePalette {
	readonly skyTop: string;
	readonly skyBot: string;
	readonly ridgeFar: string;
	readonly ridgeMid: string;
	readonly groundFill: string;
	readonly groundDeep: string;
	readonly topBand: string;
	readonly accentHex: string;
	readonly celestialColor: string;
	readonly hasStars: boolean;
}

const NIGHT_PALETTES: Readonly<Record<TorqueBiomeId, BiomePalette>> = {
	countryside: {
		skyTop: '#161b18',
		skyBot: '#242b23',
		ridgeFar: '#1e251e',
		ridgeMid: '#263024',
		groundFill: '#2f2820',
		groundDeep: '#1a1612',
		topBand: '#4c7344',
		accentHex: '#a95826',
		celestialColor: '#dcdcc8',
		hasStars: true
	},
	timber_gorge: {
		skyTop: '#171715',
		skyBot: '#26231d',
		ridgeFar: '#201e19',
		ridgeMid: '#2a261f',
		groundFill: '#33281f',
		groundDeep: '#19140f',
		topBand: '#7a5836',
		accentHex: '#a95826',
		celestialColor: '#e2d8be',
		hasStars: true
	},
	arctic_ice: {
		skyTop: '#14191e',
		skyBot: '#222c35',
		ridgeFar: '#1c242c',
		ridgeMid: '#26323d',
		groundFill: '#2c3944',
		groundDeep: '#161d24',
		topBand: '#a9c4dc',
		accentHex: '#6c9bd1',
		celestialColor: '#e8eff7',
		hasStars: true
	},
	desert_dunes: {
		skyTop: '#1e1813',
		skyBot: '#34261a',
		ridgeFar: '#2c2017',
		ridgeMid: '#3a2a1d',
		groundFill: '#614228',
		groundDeep: '#2c1d11',
		topBand: '#c48f56',
		accentHex: '#db8c5a',
		celestialColor: '#f0d8a8',
		hasStars: true
	},
	mudflat_ridge: {
		skyTop: '#171614',
		skyBot: '#25211c',
		ridgeFar: '#1e1b17',
		ridgeMid: '#28231d',
		groundFill: '#352a22',
		groundDeep: '#181310',
		topBand: '#6b533e',
		accentHex: '#b36b3b',
		celestialColor: '#d8d2c5',
		hasStars: true
	},
	moon_low_g: {
		skyTop: '#0d0d0e',
		skyBot: '#18181b',
		ridgeFar: '#1f1f22',
		ridgeMid: '#2a2a2e',
		groundFill: '#404044',
		groundDeep: '#202022',
		topBand: '#8c8c90',
		accentHex: '#b5b5ae',
		celestialColor: '#5c82a8',
		hasStars: true
	},
	quarry_volcano: {
		skyTop: '#1b1412',
		skyBot: '#301d16',
		ridgeFar: '#251814',
		ridgeMid: '#33201a',
		groundFill: '#2f2420',
		groundDeep: '#161110',
		topBand: '#9e472a',
		accentHex: '#d46a3c',
		celestialColor: '#e8a27a',
		hasStars: false
	},
	highway: {
		skyTop: '#18181a',
		skyBot: '#262629',
		ridgeFar: '#1f1f22',
		ridgeMid: '#2a2a2e',
		groundFill: '#2b2b2d',
		groundDeep: '#141415',
		topBand: '#646468',
		accentHex: '#d4a63f',
		celestialColor: '#e6e4d8',
		hasStars: true
	},
	forest: {
		skyTop: '#131915',
		skyBot: '#202b23',
		ridgeFar: '#1a241c',
		ridgeMid: '#233025',
		groundFill: '#2b241d',
		groundDeep: '#15120e',
		topBand: '#3f6942',
		accentHex: '#5a8f58',
		celestialColor: '#dce0cb',
		hasStars: true
	},
	canyon: {
		skyTop: '#1f1613',
		skyBot: '#35221a',
		ridgeFar: '#2b1b15',
		ridgeMid: '#3b251c',
		groundFill: '#5c3322',
		groundDeep: '#2c170f',
		topBand: '#a85a3a',
		accentHex: '#c96f44',
		celestialColor: '#f0cf9e',
		hasStars: true
	},
	cave_low_ceiling: {
		skyTop: '#121211',
		skyBot: '#1c1b19',
		ridgeFar: '#171614',
		ridgeMid: '#211f1d',
		groundFill: '#2d2a27',
		groundDeep: '#141312',
		topBand: '#645f57',
		accentHex: '#b59a6b',
		celestialColor: '#66635d',
		hasStars: false
	},
	mars: {
		skyTop: '#1c1311',
		skyBot: '#331d17',
		ridgeFar: '#2a1813',
		ridgeMid: '#3b2119',
		groundFill: '#612d1e',
		groundDeep: '#2d140d',
		topBand: '#b55638',
		accentHex: '#cf6f4e',
		celestialColor: '#e8c4a0',
		hasStars: true
	}
};

const DAY_PALETTES: Readonly<Record<TorqueBiomeId, BiomePalette>> = {
	countryside: {
		skyTop: '#dde6df',
		skyBot: '#f0f1ea',
		ridgeFar: '#c4cfc4',
		ridgeMid: '#aebda9',
		groundFill: '#8d6c4d',
		groundDeep: '#56412d',
		topBand: '#548c46',
		accentHex: '#a95826',
		celestialColor: '#f2dc9b',
		hasStars: false
	},
	timber_gorge: {
		skyTop: '#e3e2dc',
		skyBot: '#f3f1eb',
		ridgeFar: '#cfcbc0',
		ridgeMid: '#b8b2a4',
		groundFill: '#8c694a',
		groundDeep: '#523d2a',
		topBand: '#7a5836',
		accentHex: '#a95826',
		celestialColor: '#f2e0ad',
		hasStars: false
	},
	arctic_ice: {
		skyTop: '#d7e2ec',
		skyBot: '#f1f5f8',
		ridgeFar: '#c2d0dc',
		ridgeMid: '#acc0d0',
		groundFill: '#8ba1b4',
		groundDeep: '#526576',
		topBand: '#dce9f4',
		accentHex: '#3f6e9e',
		celestialColor: '#fff8de',
		hasStars: false
	},
	desert_dunes: {
		skyTop: '#eadbc7',
		skyBot: '#f6eee1',
		ridgeFar: '#dac2a4',
		ridgeMid: '#caa983',
		groundFill: '#b5804d',
		groundDeep: '#704b29',
		topBand: '#d8ab72',
		accentHex: '#a95826',
		celestialColor: '#fae5aa',
		hasStars: false
	},
	mudflat_ridge: {
		skyTop: '#dfdcdb',
		skyBot: '#f0eee9',
		ridgeFar: '#c8c2ba',
		ridgeMid: '#b3aba0',
		groundFill: '#6e5642',
		groundDeep: '#423326',
		topBand: '#5f4b39',
		accentHex: '#8a461c',
		celestialColor: '#efe2b8',
		hasStars: false
	},
	moon_low_g: {
		skyTop: '#161618',
		skyBot: '#242428',
		ridgeFar: '#303034',
		ridgeMid: '#3d3d42',
		groundFill: '#66666a',
		groundDeep: '#363638',
		topBand: '#9f9fa4',
		accentHex: '#dcdcd6',
		celestialColor: '#6d92b8',
		hasStars: true
	},
	quarry_volcano: {
		skyTop: '#e3cfc2',
		skyBot: '#f2e4d8',
		ridgeFar: '#c9aba0',
		ridgeMid: '#b28c7d',
		groundFill: '#61483f',
		groundDeep: '#382923',
		topBand: '#a95232',
		accentHex: '#9e3e1e',
		celestialColor: '#f5be89',
		hasStars: false
	},
	highway: {
		skyTop: '#e0e2e4',
		skyBot: '#f2f2ef',
		ridgeFar: '#c8cbce',
		ridgeMid: '#b4b8bc',
		groundFill: '#606266',
		groundDeep: '#383a3d',
		topBand: '#8c8f94',
		accentHex: '#b88a28',
		celestialColor: '#faebc2',
		hasStars: false
	},
	forest: {
		skyTop: '#d7e2d9',
		skyBot: '#ecf0e8',
		ridgeFar: '#b8c8ba',
		ridgeMid: '#9db49f',
		groundFill: '#7c6248',
		groundDeep: '#483829',
		topBand: '#467a44',
		accentHex: '#2f6b3a',
		celestialColor: '#f5e2a3',
		hasStars: false
	},
	canyon: {
		skyTop: '#e8d0c0',
		skyBot: '#f4e6d8',
		ridgeFar: '#d1ab93',
		ridgeMid: '#bf8f72',
		groundFill: '#8f5036',
		groundDeep: '#542d1d',
		topBand: '#b86844',
		accentHex: '#9e4d28',
		celestialColor: '#f8dbb0',
		hasStars: false
	},
	cave_low_ceiling: {
		skyTop: '#262422',
		skyBot: '#34312d',
		ridgeFar: '#2c2926',
		ridgeMid: '#3a3631',
		groundFill: '#4a453e',
		groundDeep: '#24211e',
		topBand: '#7d756a',
		accentHex: '#c2a46f',
		celestialColor: '#7a756c',
		hasStars: false
	},
	mars: {
		skyTop: '#e0c0b0',
		skyBot: '#f0d8ca',
		ridgeFar: '#c89b87',
		ridgeMid: '#b57f68',
		groundFill: '#964930',
		groundDeep: '#572819',
		topBand: '#c26040',
		accentHex: '#9e4124',
		celestialColor: '#f5d9bc',
		hasStars: false
	}
};

export function getBiomePalette(biome: TorqueBiomeId, night: boolean): BiomePalette {
	return night ? NIGHT_PALETTES[biome] : DAY_PALETTES[biome];
}
