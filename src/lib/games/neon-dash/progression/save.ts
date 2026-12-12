import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import type { StageId } from '../game/stages.js';

export const runnerColors = {
	sky: { label: 'Glacier', hex: '#8cd6e2' },
	gold: { label: 'Amber', hex: '#f5c475' },
	rose: { label: 'Rose', hex: '#e8a0b6' },
	mint: { label: 'Mint', hex: '#9cdbb4' }
} as const;

function percent(value: unknown): number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
		? value
		: 0;
}

export const DASH_SAVE_SCHEMA_VERSION = 1;

export type DashSave = {
	schemaVersion: number;
	color: keyof typeof runnerColors;
	muted: boolean;
	records: Record<StageId, number>;
};

export function parseDashSave(value: unknown): DashSave {
	const data = isPlainRecord(value) ? value : {};
	const records = isPlainRecord(data.records) ? data.records : {};
	const color = data.color;
	// Version 0 (unversioned) and Version 1 saves normalize directly onto DASH_SAVE_SCHEMA_VERSION
	return {
		schemaVersion: DASH_SAVE_SCHEMA_VERSION,
		color: color === 'gold' || color === 'rose' || color === 'mint' ? color : 'sky',
		muted: data.muted === true,
		records: {
			'neon-pulse': percent(records['neon-pulse']),
			'gravity-shift': percent(records['gravity-shift'])
		}
	};
}

export const dashSaveDescriptor: GameSaveDescriptor<DashSave> = {
	slug: 'neon-dash',
	schemaVersion: DASH_SAVE_SCHEMA_VERSION,
	createDefault: () => parseDashSave(null),
	parse: parseDashSave,
	merge: (incoming, existing) => ({
		...incoming,
		schemaVersion: DASH_SAVE_SCHEMA_VERSION,
		records: {
			'neon-pulse': Math.max(incoming.records['neon-pulse'], existing.records['neon-pulse']),
			'gravity-shift': Math.max(
				incoming.records['gravity-shift'],
				existing.records['gravity-shift']
			)
		}
	}),
	summarize: (save) =>
		`Neon Pulse ${save.records['neon-pulse']}% · Gravity Shift ${save.records['gravity-shift']}%`,
	extractMetrics: (save) => extractDashMetrics(save)
};

export function extractDashMetrics(
	save: DashSave,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	const pulse = save.records['neon-pulse'];
	const shift = save.records['gravity-shift'];
	const peak = Math.max(pulse, shift);
	const stageStars = (pct: number): number => (pct >= 100 ? 3 : pct >= 60 ? 2 : pct >= 25 ? 1 : 0);
	const stars = stageStars(pulse) + stageStars(shift);
	const unlockedLevel = pulse >= 100 ? 2 : 1;
	const plays = (pulse > 0 ? 1 : 0) + (shift > 0 ? 1 : 0);
	return {
		bestScore: peak > 0 ? `${peak}%` : null,
		stars,
		unlockedLevel,
		plays,
		lastPlayed
	};
}

export function dashScore(
	stageId: StageId,
	value: number,
	runToken?: string,
	replay?: readonly number[]
): GameScoreSubmission {
	return {
		boardKey: stageId,
		direction: 'desc',
		value,
		formattedValue: `${value}%`,
		...(runToken ? { runToken } : {}),
		...(replay ? { replay: [...replay] } : {}),
		meta: { stageId }
	};
}
