import {
	evaluateMedal,
	recordLapCompletion,
	recordRaceFinishUnlock
} from '#lib/games/kerb-racing/progression/career.js';
import {
	CAR_UNLOCK_RULES,
	LIVERY_UNLOCK_RULES
} from '#lib/games/kerb-racing/progression/economy.js';
import {
	applyKerbPurchase,
	applyKerbReward
} from '#lib/games/kerb-racing/progression/economy-ops.js';
import { submitVerifiedKerbScore } from '#lib/games/kerb-racing/progression/session-sync.js';
import { parseCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
import type {
	CareerSaveData,
	MedalTier,
	SpecClass
} from '#lib/games/kerb-racing/progression/types.js';
import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
import type { SessionResultSummary } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
import type { RunRewardSummary } from '#lib/platform/progression/economy.js';
import {
	createPurchaseId,
	submitServerPurchase
} from '#lib/platform/progression/purchase-client.js';

export type KerbPurchaseKind = 'car' | 'livery' | 'upgrade';

export interface KerbPurchaseOutcome {
	readonly ok: boolean;
	readonly nextSave?: CareerSaveData;
	readonly revision?: number;
	readonly error?: string;
}

export async function executeKerbPurchase(input: {
	readonly save: CareerSaveData;
	readonly owner: string | null;
	readonly signedInId: string | null;
	readonly online: boolean;
	readonly kind: KerbPurchaseKind;
	readonly itemId: string;
}): Promise<KerbPurchaseOutcome> {
	const { save, owner, signedInId, online, kind, itemId } = input;
	const purchaseId = createPurchaseId(`kerb_${kind}`);
	if (owner && owner === signedInId) {
		const res = await submitServerPurchase({
			slug: 'kerb-racing',
			accountId: owner,
			online,
			request: { purchaseId, kind, itemId }
		});
		if (!res.ok) return { ok: false, error: res.error };
		const nextSave = parseCareerSave(JSON.stringify(res.purchase.state), TRACK_CATALOG);
		return { ok: true, nextSave, revision: res.purchase.revision };
	}
	const local = applyKerbPurchase(save, { purchaseId, kind, itemId });
	return local.ok ? { ok: true, nextSave: local.save } : { ok: false, error: local.error };
}

export function findNewlyUnlockedItems(prevLevel: number, nextLevel: number): readonly string[] {
	if (nextLevel <= prevLevel) return [];
	const items: string[] = [];
	for (const [id, rule] of Object.entries(CAR_UNLOCK_RULES)) {
		if (rule.minLevel > prevLevel && rule.minLevel <= nextLevel) {
			items.push(
				id === 'drift' ? 'S15 Drift available' : id === 'v10' ? 'Formula V10 available' : id
			);
		}
	}
	for (const [id, rule] of Object.entries(LIVERY_UNLOCK_RULES)) {
		if (rule.minLevel > prevLevel && rule.minLevel <= nextLevel) {
			items.push(`${id[0].toUpperCase()}${id.slice(1)} livery available`);
		}
	}
	return items;
}

export function withUnlockMilestones(summary: RunRewardSummary): RunRewardSummary {
	const extra = findNewlyUnlockedItems(summary.previousLevel, summary.newLevel);
	if (extra.length === 0) return summary;
	return { ...summary, unlockedMilestones: [...summary.unlockedMilestones, ...extra] };
}

export function getMedalAudioCue(medal: MedalTier): 'star_1' | 'star_2' | 'star_3' | null {
	if (medal === 'gold') return 'star_3';
	if (medal === 'silver') return 'star_2';
	return medal === 'bronze' ? 'star_1' : null;
}

export function processLapCompletionOutcome(input: {
	readonly save: CareerSaveData;
	readonly activeTrack: TrackDefinition;
	readonly lapTimeSeconds: number;
	readonly lapWallHits: number;
	readonly owner: string | null;
	readonly isSignedIn: boolean;
	readonly specClass: SpecClass;
	readonly runToken: string | null;
}): {
	readonly nextSave: CareerSaveData;
	readonly rewards: RunRewardSummary | null;
	readonly isNewBest: boolean;
	readonly unlockedTrackName: string | null;
} {
	const outcome = recordLapCompletion(
		input.save,
		input.activeTrack,
		input.lapTimeSeconds,
		TRACK_CATALOG
	);
	let nextSave = outcome.save;
	let rewards: RunRewardSummary | null = null;
	if (!input.isSignedIn) {
		const rewarded = applyKerbReward(nextSave, {
			kind: 'lap',
			medal: outcome.medalEarned,
			aiDifficulty: nextSave.aiDifficulty,
			wallHits: input.lapWallHits
		});
		nextSave = rewarded.save;
		rewards = withUnlockMilestones(rewarded.summary);
	} else {
		submitVerifiedKerbScore({
			owner: input.owner,
			trackId: input.activeTrack.id,
			mode: nextSave.selectedMode,
			trackDirection: nextSave.trackDirection,
			carId: nextSave.selectedCarId,
			liveryId: nextSave.selectedLiveryId,
			handling: nextSave.selectedHandling,
			lapTimeSeconds: input.lapTimeSeconds,
			aiDifficulty: nextSave.aiDifficulty,
			wallHits: input.lapWallHits,
			rewardKind: 'lap',
			specClass: input.specClass,
			engineRank: nextSave.selectedMode === 'time-trial' ? 0 : nextSave.carUpgrades.engine,
			runToken: input.runToken
		});
	}
	return {
		nextSave,
		rewards,
		isNewBest: outcome.isNewBest,
		unlockedTrackName: outcome.unlockedTrackId ? getTrackById(outcome.unlockedTrackId).name : null
	};
}

export function processRaceFinishOutcome(input: {
	readonly save: CareerSaveData;
	readonly activeTrack: TrackDefinition;
	readonly summary: SessionResultSummary;
	readonly owner: string | null;
	readonly isSignedIn: boolean;
	readonly specClass: SpecClass;
	readonly runToken: string | null;
}): {
	readonly medal: MedalTier;
	readonly nextSave: CareerSaveData | null;
	readonly rewards: RunRewardSummary | null;
	readonly unlockedTrackName: string | null;
} {
	const medal =
		input.summary.bestLapSeconds !== null
			? evaluateMedal(input.summary.bestLapSeconds, input.activeTrack.parTimes)
			: 'none';
	if (input.summary.mode !== 'race') {
		return { medal, nextSave: null, rewards: null, unlockedTrackName: null };
	}
	const targetLaps = input.summary.targetLaps ?? input.save.raceLaps;
	const completedLaps = input.summary.lapTimes.length;
	const isDnf = Boolean(input.summary.dnf) || completedLaps < targetLaps;
	const unlock = isDnf
		? { save: input.save, unlockedTrackId: null }
		: recordRaceFinishUnlock(
				input.save,
				input.activeTrack,
				input.summary.playerPosition,
				TRACK_CATALOG
			);
	let nextSave = unlock.save;
	let rewards: RunRewardSummary | null = null;
	if (!input.isSignedIn) {
		const rewarded = applyKerbReward(nextSave, {
			kind: 'race-finish',
			medal,
			aiDifficulty: nextSave.aiDifficulty,
			playerPosition: input.summary.playerPosition,
			completedLaps,
			targetLaps,
			wallHits: input.summary.wallHits ?? 0
		});
		nextSave = rewarded.save;
		rewards = withUnlockMilestones(rewarded.summary);
	} else if (!isDnf && input.summary.bestLapSeconds !== null) {
		submitVerifiedKerbScore({
			owner: input.owner,
			trackId: input.activeTrack.id,
			mode: input.summary.mode,
			trackDirection: nextSave.trackDirection,
			carId: nextSave.selectedCarId,
			liveryId: nextSave.selectedLiveryId,
			handling: nextSave.selectedHandling,
			lapTimeSeconds: input.summary.bestLapSeconds,
			playerPosition: input.summary.playerPosition,
			aiDifficulty: nextSave.aiDifficulty,
			wallHits: input.summary.wallHits ?? 0,
			rewardKind: 'race-finish',
			completedLaps,
			targetLaps,
			specClass: input.specClass,
			engineRank: nextSave.carUpgrades.engine,
			runToken: input.runToken
		});
	}
	return {
		medal,
		nextSave,
		rewards,
		unlockedTrackName: unlock.unlockedTrackId ? getTrackById(unlock.unlockedTrackId).name : null
	};
}
