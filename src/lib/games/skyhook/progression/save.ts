import {
	getSkyhookCourse,
	isSkyhookCourseId,
	SKYHOOK_COURSES,
	type SkyhookCourseId,
	type SkyhookMedal
} from '#lib/games/skyhook/game/courses.js';
import { evaluateSkyhookMedal, formatSkyhookTime } from '#lib/games/skyhook/game/rules.js';
import type { SkyhookCourseRecord, SkyhookSaveData } from '#lib/games/skyhook/progression/types.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const SKYHOOK_SAVE_SCHEMA_VERSION = 1;

const MEDAL_RANK: Readonly<Record<SkyhookMedal, number>> = {
	none: 0,
	bronze: 1,
	silver: 2,
	gold: 3
};

function parseMedal(raw: unknown): SkyhookMedal {
	return raw === 'gold' || raw === 'silver' || raw === 'bronze' ? raw : 'none';
}

function bestMedal(a: SkyhookMedal, b: SkyhookMedal): SkyhookMedal {
	return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

function parseCourseRecord(raw: unknown): SkyhookCourseRecord {
	const rec = isPlainRecord(raw) ? raw : {};
	const best =
		typeof rec.bestTimeSeconds === 'number' &&
		Number.isFinite(rec.bestTimeSeconds) &&
		rec.bestTimeSeconds > 0 &&
		rec.bestTimeSeconds <= 600
			? rec.bestTimeSeconds
			: null;
	const clears =
		typeof rec.clears === 'number' && Number.isInteger(rec.clears) && rec.clears >= 0
			? Math.min(9999, rec.clears)
			: 0;
	return { bestTimeSeconds: best, medal: parseMedal(rec.medal), clears };
}

export function createDefaultSkyhookSave(): SkyhookSaveData {
	return {
		schemaVersion: SKYHOOK_SAVE_SCHEMA_VERSION,
		selectedCourseId: 'windmill-span',
		muted: false,
		records: {
			'windmill-span': { bestTimeSeconds: null, medal: 'none', clears: 0 },
			'clockwork-viaduct': { bestTimeSeconds: null, medal: 'none', clears: 0 },
			'summit-relay': { bestTimeSeconds: null, medal: 'none', clears: 0 },
			'breeze-canyon': { bestTimeSeconds: null, medal: 'none', clears: 0 },
			'pendulum-foundry': { bestTimeSeconds: null, medal: 'none', clears: 0 },
			'spire-gauntlet': { bestTimeSeconds: null, medal: 'none', clears: 0 }
		}
	};
}

export function parseSkyhookSave(raw: unknown): SkyhookSaveData {
	const defaults = createDefaultSkyhookSave();
	if (!isPlainRecord(raw)) return defaults;
	const rawRecords = isPlainRecord(raw.records) ? raw.records : {};
	return {
		schemaVersion: SKYHOOK_SAVE_SCHEMA_VERSION,
		selectedCourseId: isSkyhookCourseId(raw.selectedCourseId)
			? raw.selectedCourseId
			: defaults.selectedCourseId,
		muted: raw.muted === true,
		records: {
			'windmill-span': parseCourseRecord(rawRecords['windmill-span']),
			'clockwork-viaduct': parseCourseRecord(rawRecords['clockwork-viaduct']),
			'summit-relay': parseCourseRecord(rawRecords['summit-relay']),
			'breeze-canyon': parseCourseRecord(rawRecords['breeze-canyon']),
			'pendulum-foundry': parseCourseRecord(rawRecords['pendulum-foundry']),
			'spire-gauntlet': parseCourseRecord(rawRecords['spire-gauntlet'])
		}
	};
}

function mergeCourseRecord(a: SkyhookCourseRecord, b: SkyhookCourseRecord): SkyhookCourseRecord {
	let bestTimeSeconds: number | null = a.bestTimeSeconds;
	if (b.bestTimeSeconds !== null) {
		bestTimeSeconds =
			bestTimeSeconds === null ? b.bestTimeSeconds : Math.min(bestTimeSeconds, b.bestTimeSeconds);
	}
	return {
		bestTimeSeconds,
		medal: bestMedal(a.medal, b.medal),
		clears: Math.max(a.clears, b.clears)
	};
}

export function mergeSkyhookSaves(local: SkyhookSaveData, cloud: SkyhookSaveData): SkyhookSaveData {
	return {
		schemaVersion: SKYHOOK_SAVE_SCHEMA_VERSION,
		selectedCourseId: local.selectedCourseId,
		muted: local.muted,
		records: {
			'windmill-span': mergeCourseRecord(
				local.records['windmill-span'],
				cloud.records['windmill-span']
			),
			'clockwork-viaduct': mergeCourseRecord(
				local.records['clockwork-viaduct'],
				cloud.records['clockwork-viaduct']
			),
			'summit-relay': mergeCourseRecord(
				local.records['summit-relay'],
				cloud.records['summit-relay']
			),
			'breeze-canyon': mergeCourseRecord(
				local.records['breeze-canyon'],
				cloud.records['breeze-canyon']
			),
			'pendulum-foundry': mergeCourseRecord(
				local.records['pendulum-foundry'],
				cloud.records['pendulum-foundry']
			),
			'spire-gauntlet': mergeCourseRecord(
				local.records['spire-gauntlet'],
				cloud.records['spire-gauntlet']
			)
		}
	};
}

export function recordSkyhookCourseClear(
	save: SkyhookSaveData,
	courseId: SkyhookCourseId,
	timeSeconds: number
): {
	readonly save: SkyhookSaveData;
	readonly medal: SkyhookMedal;
	readonly isNewBest: boolean;
} {
	const course = getSkyhookCourse(courseId);
	const prev = save.records[courseId];
	const earnedMedal = evaluateSkyhookMedal(timeSeconds, course.parTimes);
	const isNewBest = prev.bestTimeSeconds === null || timeSeconds < prev.bestTimeSeconds;
	const nextRecord: SkyhookCourseRecord = {
		bestTimeSeconds: isNewBest ? timeSeconds : prev.bestTimeSeconds,
		medal: bestMedal(prev.medal, earnedMedal),
		clears: prev.clears + 1
	};
	return {
		save: {
			...save,
			records: {
				...save.records,
				[courseId]: nextRecord
			}
		},
		medal: earnedMedal,
		isNewBest
	};
}

export function extractSkyhookMetrics(
	save: SkyhookSaveData,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	let bestTime: number | null = null;
	let stars = 0;
	let clears = 0;
	let clearedStages = 0;
	for (const course of SKYHOOK_COURSES) {
		const rec = save.records[course.id];
		clears += rec.clears;
		stars += MEDAL_RANK[rec.medal];
		if (rec.bestTimeSeconds !== null) {
			clearedStages += 1;
			if (bestTime === null || rec.bestTimeSeconds < bestTime) bestTime = rec.bestTimeSeconds;
		}
	}
	return {
		bestScore: bestTime !== null ? formatSkyhookTime(bestTime) : null,
		stars,
		unlockedLevel: Math.min(SKYHOOK_COURSES.length, clearedStages + 1),
		plays: clears,
		lastPlayed
	};
}

export const skyhookSaveDescriptor: GameSaveDescriptor<SkyhookSaveData> = {
	slug: 'skyhook',
	schemaVersion: SKYHOOK_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultSkyhookSave,
	parse: parseSkyhookSave,
	merge: mergeSkyhookSaves,
	summarize: (save) => {
		const clears = SKYHOOK_COURSES.reduce((sum, c) => sum + save.records[c.id].clears, 0);
		return clears > 0 ? `${clears} course clear${clears === 1 ? '' : 's'}` : 'Ready to grapple';
	},
	extractMetrics: (save) => extractSkyhookMetrics(save)
};

export function createSkyhookScoreSubmission(input: {
	readonly courseId: SkyhookCourseId;
	readonly timeSeconds: number;
	readonly hookChains: number;
	readonly runToken?: string;
}): GameScoreSubmission {
	const course = getSkyhookCourse(input.courseId);
	const medal = evaluateSkyhookMedal(input.timeSeconds, course.parTimes);
	const timeMs = Math.max(100, Math.round(input.timeSeconds * 1000));
	return {
		boardKey: input.courseId,
		direction: 'asc',
		value: timeMs,
		formattedValue: formatSkyhookTime(timeMs / 1000),
		...(input.runToken ? { runToken: input.runToken } : {}),
		meta: {
			courseId: input.courseId,
			medal,
			hookChains: Math.max(0, Math.round(input.hookChains))
		}
	};
}
