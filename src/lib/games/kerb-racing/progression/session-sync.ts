import { isValidGhostReplay, type GhostSample } from '#lib/games/kerb-racing/game/ghost.js';
import type { CarId, HandlingPresetId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';
import { createKerbScoreSubmission } from '#lib/games/kerb-racing/progression/storage.js';
import type {
	AiDifficultyId,
	SessionMode,
	SpecClass
} from '#lib/games/kerb-racing/progression/types.js';
import type { TrackDirection } from '#lib/games/kerb-racing/track/types.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import { loadReplayRecord, saveReplayRecord } from '#lib/platform/storage/replay-db.js';

export interface KerbRunScoreParams {
	readonly owner: string | null;
	readonly trackId: string;
	readonly mode: SessionMode;
	readonly trackDirection?: TrackDirection;
	readonly carId: CarId;
	readonly liveryId: LiveryId;
	readonly handling: HandlingPresetId;
	readonly lapTimeSeconds: number;
	readonly playerPosition?: number;
	readonly aiDifficulty?: AiDifficultyId;
	readonly wallHits?: number;
	readonly rewardKind?: 'lap' | 'race-finish';
	readonly completedLaps?: number;
	readonly targetLaps?: number;
	readonly specClass?: SpecClass;
	readonly engineRank?: number;
	readonly runToken: string | null;
}

export function submitVerifiedKerbScore(params: KerbRunScoreParams): void {
	if (!params.owner || params.owner !== authState.user?.id) return;
	void authState.submitGameScore(
		'kerb-racing',
		createKerbScoreSubmission({
			trackId: params.trackId,
			mode: params.mode,
			...(params.trackDirection ? { trackDirection: params.trackDirection } : {}),
			carId: params.carId,
			liveryId: params.liveryId,
			handling: params.handling,
			lapTimeSeconds: params.lapTimeSeconds,
			...(params.playerPosition !== undefined ? { playerPosition: params.playerPosition } : {}),
			...(params.aiDifficulty ? { aiDifficulty: params.aiDifficulty } : {}),
			...(params.wallHits !== undefined ? { wallHits: params.wallHits } : {}),
			...(params.rewardKind ? { rewardKind: params.rewardKind } : {}),
			...(params.completedLaps !== undefined ? { completedLaps: params.completedLaps } : {}),
			...(params.targetLaps !== undefined ? { targetLaps: params.targetLaps } : {}),
			...(params.specClass ? { specClass: params.specClass } : {}),
			...(params.engineRank !== undefined ? { engineRank: params.engineRank } : {}),
			...(params.runToken ? { runToken: params.runToken } : {})
		})
	);
}

export async function fetchOwnerTimeTrialGhost(
	owner: string | null,
	trackId: string,
	mode: SessionMode
): Promise<readonly GhostSample[] | null> {
	if (!owner || owner !== authState.user?.id || mode !== 'time-trial') return null;
	const stored = await loadReplayRecord<GhostSample>(
		owner,
		'kerb-racing',
		`${trackId}:time-trial`,
		isValidGhostReplay
	);
	return stored && owner === authState.user?.id ? stored.samples : null;
}

export function saveOwnerTimeTrialGhost(
	owner: string | null,
	trackId: string,
	mode: SessionMode,
	lapTimeSeconds: number,
	samples: readonly GhostSample[]
): void {
	if (!owner || owner !== authState.user?.id || mode !== 'time-trial') return;
	if (samples.at(-1)?.time !== lapTimeSeconds || !isValidGhostReplay(samples, lapTimeSeconds))
		return;
	void saveReplayRecord({
		ownerId: owner,
		gameSlug: 'kerb-racing',
		boardKey: `${trackId}:time-trial`,
		lapTimeSeconds,
		samples
	});
}
