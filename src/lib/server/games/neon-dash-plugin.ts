import { MAX_REPLAY_EVENTS, replayDashRun } from '#lib/games/neon-dash/game/run.js';
import { isStageId, stages } from '#lib/games/neon-dash/game/stages.js';
import {
	dashSaveDescriptor,
	extractDashMetrics,
	type DashSave
} from '#lib/games/neon-dash/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';
import type { GameServerPlugin, ValidatedScoreInput } from './types.js';

function envelope(state: DashSave) {
	return { state, resumeSummary: dashSaveDescriptor.summarize(state) };
}

function getStageMinDurationMs(stageId: string, percent: number): number {
	const stage = stages.find((entry) => entry.id === stageId);
	if (!stage) return 4_000;
	const exactFullMs = (stage.length / (stage.bpm / 15)) * 1000;
	return Math.max(500, Math.floor((percent / 100) * exactFullMs) - 350);
}

function parseReplayEvents(raw: unknown): readonly number[] | null {
	if (!Array.isArray(raw) || raw.length > MAX_REPLAY_EVENTS) return null;
	const events: number[] = [];
	for (const entry of raw) {
		if (typeof entry !== 'number' || !Number.isInteger(entry) || entry < 0) return null;
		events.push(entry);
	}
	return events;
}

function matchesDeterministicReplay(
	raw: unknown,
	validated: ValidatedScoreInput,
	requireReplayForClear: boolean
): boolean {
	if (!isPlainRecord(raw)) return false;
	const stageId = validated.meta.stageId;
	if (!isStageId(stageId)) return false;

	if (raw.replay === undefined) {
		return !(requireReplayForClear && validated.value === 100);
	}

	const events = parseReplayEvents(raw.replay);
	if (!events) return false;

	const sim = replayDashRun(stageId, events);
	if (!sim) return false;
	if (validated.value === 100) {
		return sim.status === 'cleared' && sim.percent === 100;
	}
	return sim.percent === validated.value;
}

function reconcileDashRecords(
	incomingRaw: Record<string, unknown>,
	existingRaw: Record<string, unknown> | null,
	scores: readonly GameScoreDoc[]
): DashSave {
	const incoming = dashSaveDescriptor.parse(incomingRaw);
	const existing = existingRaw ? dashSaveDescriptor.parse(existingRaw) : null;
	const scorePulse = scores.find((s) => s.boardKey === 'neon-pulse')?.value ?? 0;
	const scoreShift = scores.find((s) => s.boardKey === 'gravity-shift')?.value ?? 0;

	return {
		schemaVersion: dashSaveDescriptor.schemaVersion,
		color: incoming.color,
		muted: incoming.muted,
		records: {
			'neon-pulse': Math.min(100, Math.max(existing?.records['neon-pulse'] ?? 0, scorePulse)),
			'gravity-shift': Math.min(100, Math.max(existing?.records['gravity-shift'] ?? 0, scoreShift))
		}
	};
}

function validateSummary(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw) || !isPlainRecord(raw.meta)) return null;
	const { stageId } = raw.meta;
	const value = raw.value;
	if (
		!isStageId(stageId) ||
		raw.boardKey !== stageId ||
		typeof value !== 'number' ||
		!Number.isInteger(value) ||
		value < 1 ||
		value > 100
	) {
		return null;
	}
	const validated: ValidatedScoreInput = {
		boardKey: stageId,
		direction: 'desc',
		value,
		formattedValue: `${value}%`,
		pointsEarned: 0,
		meta: { stageId }
	};
	return validated;
}

export const neonDashPlugin: GameServerPlugin = {
	slug: dashSaveDescriptor.slug,
	schemaVersion: dashSaveDescriptor.schemaVersion,
	validateState: (raw) => (isPlainRecord(raw) ? envelope(dashSaveDescriptor.parse(raw)) : null),
	mergeStates: (incoming, existing) =>
		envelope(
			dashSaveDescriptor.merge(
				dashSaveDescriptor.parse(incoming),
				dashSaveDescriptor.parse(existing)
			)
		),
	reconcileState: (incoming, existing, scores) =>
		envelope(reconcileDashRecords(incoming, existing, scores)),
	affectsGlobalRanking: false,
	extractMetrics: (state) => extractDashMetrics(dashSaveDescriptor.parse(state)),
	replaySimulation: {
		version: 1,
		validateSummary,
		async deriveValue(raw, board, seed) {
			if (!isStageId(board) || !isPlainRecord(raw)) return null;
			const events = parseReplayEvents(raw.replay);
			if (!events) return null;
			const { runReplayJob } = await import('./replay-verification.js');
			return runReplayJob({ version: 1, stage: board, events, seed });
		}
	},
	validateScore: (raw) => {
		const validated = validateSummary(raw);
		if (!validated || !isPlainRecord(raw)) return null;
		if (raw.replay !== undefined && !matchesDeterministicReplay(raw, validated, false)) {
			return null;
		}
		return validated;
	},
	verifyReplay: (raw, validated) => matchesDeterministicReplay(raw, validated, true),
	getMinRunDurationMs: (validated) =>
		getStageMinDurationMs(
			typeof validated.meta.stageId === 'string' ? validated.meta.stageId : '',
			validated.value
		),
	computeRankingContribution: () => ({ arcadePoints: 0 })
};
