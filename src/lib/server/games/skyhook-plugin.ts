import {
	getSkyhookCourse,
	isSkyhookCourseId,
	SKYHOOK_COURSES
} from '#lib/games/skyhook/game/courses.js';
import {
	computeMinimumCourseDurationMs,
	evaluateSkyhookMedal,
	formatSkyhookTime
} from '#lib/games/skyhook/game/rules.js';
import {
	extractSkyhookMetrics,
	mergeSkyhookSaves,
	parseSkyhookSave,
	SKYHOOK_SAVE_SCHEMA_VERSION,
	skyhookSaveDescriptor
} from '#lib/games/skyhook/progression/save.js';
import type { SkyhookCourseRecord, SkyhookSaveData } from '#lib/games/skyhook/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

function reconcileSkyhookRecords(
	incomingRaw: Record<string, unknown>,
	existingRaw: Record<string, unknown> | null,
	scores: readonly GameScoreDoc[]
): SkyhookSaveData {
	const incoming = parseSkyhookSave(incomingRaw);
	const existing = existingRaw ? parseSkyhookSave(existingRaw) : null;
	const nextRecords = { ...incoming.records };

	for (const course of SKYHOOK_COURSES) {
		const minMs = computeMinimumCourseDurationMs(course.id);
		const prev = existing?.records[course.id];
		let bestTime = prev?.bestTimeSeconds ?? null;
		let clears = Math.max(prev?.clears ?? 0, incoming.records[course.id].clears);

		for (const score of scores) {
			if (score.boardKey !== course.id || score.value < minMs) continue;
			const sec = score.value / 1000;
			if (bestTime === null || sec < bestTime) bestTime = sec;
			clears = Math.max(clears, 1);
		}

		const derived: SkyhookCourseRecord = {
			bestTimeSeconds: bestTime,
			medal: bestTime !== null ? evaluateSkyhookMedal(bestTime, course.parTimes) : 'none',
			clears,
			relicMask: (prev?.relicMask ?? 0) | incoming.records[course.id].relicMask
		};
		nextRecords[course.id] = derived;
	}

	return {
		schemaVersion: SKYHOOK_SAVE_SCHEMA_VERSION,
		selectedCourseId: incoming.selectedCourseId,
		muted: incoming.muted,
		records: nextRecords
	};
}

function envelope(state: SkyhookSaveData) {
	return {
		state: state as Record<string, unknown>,
		resumeSummary: skyhookSaveDescriptor.summarize(state)
	};
}

export const skyhookServerPlugin: GameServerPlugin = {
	slug: 'skyhook',
	schemaVersion: SKYHOOK_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		return envelope(parseSkyhookSave(raw));
	},

	mergeStates(incoming, existing) {
		return envelope(mergeSkyhookSaves(parseSkyhookSave(incoming), parseSkyhookSave(existing)));
	},

	reconcileState(incoming, existing, scores) {
		return envelope(reconcileSkyhookRecords(incoming, existing, scores));
	},

	extractMetrics(state) {
		return extractSkyhookMetrics(parseSkyhookSave(state));
	},

	validateScore(raw: unknown): ValidatedScoreInput | null {
		if (!isPlainRecord(raw) || !isPlainRecord(raw.meta)) return null;
		const { courseId } = raw.meta;
		if (!isSkyhookCourseId(courseId) || raw.boardKey !== courseId) return null;
		if (typeof raw.value !== 'number' || !Number.isFinite(raw.value)) return null;

		const timeMs = Math.round(raw.value);
		const minMs = computeMinimumCourseDurationMs(courseId);
		if (timeMs < minMs || timeMs > 600_000) return null;

		const course = getSkyhookCourse(courseId);
		const sec = timeMs / 1000;
		const medal = evaluateSkyhookMedal(sec, course.parTimes);
		const hookChains =
			typeof raw.meta.hookChains === 'number' &&
			Number.isInteger(raw.meta.hookChains) &&
			raw.meta.hookChains >= 0 &&
			raw.meta.hookChains <= 200
				? raw.meta.hookChains
				: 0;
		const pointsEarned =
			medal === 'gold' ? 120 : medal === 'silver' ? 75 : medal === 'bronze' ? 40 : 15;

		return {
			boardKey: courseId,
			direction: 'asc',
			value: timeMs,
			formattedValue: formatSkyhookTime(sec),
			pointsEarned,
			meta: {
				courseId,
				medal,
				hookChains
			}
		};
	},

	getMinRunDurationMs(validated) {
		const courseId = validated.meta.courseId;
		return isSkyhookCourseId(courseId) ? computeMinimumCourseDurationMs(courseId) : 2_500;
	},

	computeRankingContribution(scores: readonly GameScoreDoc[]) {
		const rankByCourse = new Map<string, 'gold' | 'silver' | 'bronze' | 'none'>();
		const tierWeight = { none: 0, bronze: 1, silver: 2, gold: 3 } as const;

		for (const score of scores) {
			const courseId = score.meta.courseId;
			if (!isSkyhookCourseId(courseId)) continue;
			const rawMedal = score.meta.medal;
			const medal =
				rawMedal === 'gold' || rawMedal === 'silver' || rawMedal === 'bronze' ? rawMedal : 'none';
			const prev = rankByCourse.get(courseId) ?? 'none';
			if (tierWeight[medal] >= tierWeight[prev]) {
				rankByCourse.set(courseId, medal);
			}
		}

		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		for (const medal of rankByCourse.values()) {
			if (medal === 'gold') goldMedals += 1;
			else if (medal === 'silver') silverMedals += 1;
			else if (medal === 'bronze') bronzeMedals += 1;
		}
		const arcadePoints =
			goldMedals * 120 + silverMedals * 75 + bronzeMedals * 40 + rankByCourse.size * 15;
		return { arcadePoints, goldMedals, silverMedals, bronzeMedals };
	}
};
