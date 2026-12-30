import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import { stages, type StageId } from '../game/stages.js';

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

function coinMask(value: unknown): number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value & 0x7 : 0;
}

export function countDashCoins(mask: number): number {
	let n = mask & 0x7;
	let count = 0;
	while (n > 0) {
		count += n & 1;
		n >>= 1;
	}
	return count;
}

export const DASH_SAVE_SCHEMA_VERSION = 2;

export type DashSave = {
	schemaVersion: number;
	color: keyof typeof runnerColors;
	muted: boolean;
	records: Record<StageId, number>;
	coins: Record<StageId, number>;
};

export function stageRecords(read: (id: StageId) => number): Record<StageId, number> {
	const records = {} as Record<StageId, number>;
	for (const stage of stages) records[stage.id] = read(stage.id);
	return records;
}

export function parseDashSave(value: unknown): DashSave {
	const data = isPlainRecord(value) ? value : {};
	const records = isPlainRecord(data.records) ? data.records : {};
	const coins = isPlainRecord(data.coins) ? data.coins : {};
	const color = data.color;
	// Version 0 (unversioned), Version 1, and Version 2 saves normalize cleanly onto DASH_SAVE_SCHEMA_VERSION
	return {
		schemaVersion: DASH_SAVE_SCHEMA_VERSION,
		color: color === 'gold' || color === 'rose' || color === 'mint' ? color : 'sky',
		muted: data.muted === true,
		records: stageRecords((id) => percent(records[id])),
		coins: stageRecords((id) => coinMask(coins[id]))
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
		records: stageRecords((id) => Math.max(incoming.records[id], existing.records[id])),
		coins: stageRecords((id) => (incoming.coins[id] | existing.coins[id]) & 0x7)
	}),
	summarize: (save) =>
		stages
			.filter((stage) => save.records[stage.id] > 0)
			.map((stage) => stage.name + ' ' + save.records[stage.id] + '%')
			.join(' · ') || 'No stage records',
	extractMetrics: (save) => extractDashMetrics(save)
};

export function extractDashMetrics(
	save: DashSave,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	let peak = 0,
		stars = 0,
		plays = 0,
		clears = 0;
	for (const { id } of stages) {
		const pct = save.records[id] ?? 0;
		peak = Math.max(peak, pct);
		stars += pct >= 100 ? 3 : pct >= 60 ? 2 : pct >= 25 ? 1 : 0;
		if (pct > 0) plays++;
		if (pct === 100) clears++;
	}
	const unlockedLevel = Math.min(stages.length, 1 + clears);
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
