import type { StageThemeId } from '../game/stages.js';

export interface DashThemePalette {
	readonly outerBg: string;
	readonly corridorBg: string;
	readonly grid: string;
	readonly rail: string;
	readonly horizon: string;
	readonly blockFill: string;
	readonly blockStroke: string;
	readonly spike: string;
	readonly accent: string;
}

const NIGHT_THEMES: Readonly<Record<StageThemeId, DashThemePalette>> = {
	studio: {
		outerBg: '#171822',
		corridorBg: '#202433',
		grid: '#8594bf',
		rail: '#9cadd8',
		horizon: '#8191b5',
		blockFill: '#4d5984',
		blockStroke: '#a7b0d5',
		spike: '#ee9c96',
		accent: '#6375a8'
	},
	'sunset-grid': {
		outerBg: '#1c1614',
		corridorBg: '#281e1a',
		grid: '#b88c72',
		rail: '#d99e75',
		horizon: '#a87d65',
		blockFill: '#5d4236',
		blockStroke: '#d4a68e',
		spike: '#e88b7d',
		accent: '#c77c4e'
	},
	'cobalt-vault': {
		outerBg: '#131820',
		corridorBg: '#1a2330',
		grid: '#6c8fb8',
		rail: '#89add6',
		horizon: '#6687ad',
		blockFill: '#334d6e',
		blockStroke: '#9bb8db',
		spike: '#ea948c',
		accent: '#4f7db3'
	},
	'sage-metro': {
		outerBg: '#131917',
		corridorBg: '#1b2420',
		grid: '#6ea38d',
		rail: '#88baa4',
		horizon: '#668c7c',
		blockFill: '#345247',
		blockStroke: '#97c7b2',
		spike: '#eb9790',
		accent: '#4b8f74'
	},
	'ochre-foundry': {
		outerBg: '#181612',
		corridorBg: '#242019',
		grid: '#a6936c',
		rail: '#ccb382',
		horizon: '#948361',
		blockFill: '#544732',
		blockStroke: '#c9b58d',
		spike: '#e89388',
		accent: '#b08642'
	},
	'carbon-overdrive': {
		outerBg: '#121213',
		corridorBg: '#1b1c1f',
		grid: '#828694',
		rail: '#b7bcc9',
		horizon: '#6e7382',
		blockFill: '#383c47',
		blockStroke: '#b2b7c7',
		spike: '#e67e78',
		accent: '#8a3d39'
	}
};

const DAY_THEMES: Readonly<Record<StageThemeId, DashThemePalette>> = {
	studio: {
		outerBg: '#e3e5eb',
		corridorBg: '#f5f5f2',
		grid: '#8594bf',
		rail: '#3f4b75',
		horizon: '#6679a0',
		blockFill: '#4d5984',
		blockStroke: '#a7b0d5',
		spike: '#a83b37',
		accent: '#3f4b75'
	},
	'sunset-grid': {
		outerBg: '#ece3dc',
		corridorBg: '#f7f3ef',
		grid: '#a67b63',
		rail: '#8b4e2d',
		horizon: '#9e755e',
		blockFill: '#7a5442',
		blockStroke: '#c29b87',
		spike: '#a83b37',
		accent: '#a95826'
	},
	'cobalt-vault': {
		outerBg: '#dde5ee',
		corridorBg: '#f2f5f8',
		grid: '#6483a8',
		rail: '#255387',
		horizon: '#5f7d9f',
		blockFill: '#3c5b82',
		blockStroke: '#8fa9c9',
		spike: '#a83b37',
		accent: '#255387'
	},
	'sage-metro': {
		outerBg: '#dde7e2',
		corridorBg: '#f2f6f4',
		grid: '#5e8c78',
		rail: '#1f6e4a',
		horizon: '#5a8271',
		blockFill: '#386350',
		blockStroke: '#8fb8a5',
		spike: '#a83b37',
		accent: '#1f6e4a'
	},
	'ochre-foundry': {
		outerBg: '#eae5d8',
		corridorBg: '#f7f5ee',
		grid: '#8f7f5c',
		rail: '#785a27',
		horizon: '#8a7b5b',
		blockFill: '#66563b',
		blockStroke: '#b5a281',
		spike: '#a83b37',
		accent: '#91672b'
	},
	'carbon-overdrive': {
		outerBg: '#dfe0e3',
		corridorBg: '#f4f4f2',
		grid: '#6c707a',
		rail: '#2d3038',
		horizon: '#686b75',
		blockFill: '#454954',
		blockStroke: '#969ba8',
		spike: '#b92b27',
		accent: '#b92b27'
	}
};

export function getDashTheme(theme: StageThemeId, night: boolean): DashThemePalette {
	return night ? NIGHT_THEMES[theme] : DAY_THEMES[theme];
}

export function getDashThemeAccent(theme: StageThemeId): string {
	return NIGHT_THEMES[theme].accent;
}
