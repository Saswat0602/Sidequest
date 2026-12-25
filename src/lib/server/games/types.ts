import type {
	PurchaseRequest,
	RunRewardSummary,
	WalletState
} from '#lib/platform/progression/economy.js';
import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

export interface ValidatedScoreInput {
	readonly boardKey: string;
	readonly direction: 'asc' | 'desc';
	readonly value: number;
	readonly formattedValue: string;
	readonly pointsEarned: number;
	readonly meta: Readonly<Record<string, string | number | boolean>>;
}

export interface GameRankingContribution {
	readonly arcadePoints: number;
	readonly goldMedals?: number;
	readonly silverMedals?: number;
	readonly bronzeMedals?: number;
	readonly raceWins?: number;
}

export interface GameServerPlugin<
	TState extends Record<string, unknown> = Record<string, unknown>
> {
	readonly slug: string;
	readonly schemaVersion: number;
	readonly validateState: (raw: unknown) => {
		readonly state: TState;
		readonly resumeSummary: string;
	} | null;
	readonly mergeStates: (
		incoming: TState,
		existing: TState
	) => {
		readonly state: TState;
		readonly resumeSummary: string;
	};
	readonly affectsGlobalRanking?: boolean;
	readonly validateScore: (raw: unknown) => ValidatedScoreInput | null;
	readonly replaySimulation?: {
		readonly version: number;
		readonly validateSummary: (raw: unknown) => ValidatedScoreInput | null;
		readonly deriveValue: (raw: unknown, board: string, seed: string) => Promise<number | null>;
	};
	readonly verifyReplay?: (raw: unknown, validated: ValidatedScoreInput) => boolean;
	readonly reconcileState?: (
		incoming: TState,
		existing: TState | null,
		scores: readonly GameScoreDoc[]
	) => {
		readonly state: TState;
		readonly resumeSummary: string;
	};
	readonly getMinRunDurationMs?: (validated: ValidatedScoreInput) => number;
	readonly mergeScoreMeta?: (
		best: GameScoreDoc['meta'],
		submitted: GameScoreDoc['meta'],
		previous: GameScoreDoc['meta']
	) => GameScoreDoc['meta'];
	readonly extractMetrics?: (state: TState) => UnifiedGameMetrics;
	readonly progressRecordLimits?: (state: TState) => Readonly<Record<string, number>>;
	readonly computeAndApplyRunReward?: (
		validated: ValidatedScoreInput,
		state: TState,
		now: Date
	) => {
		readonly state: TState;
		readonly resumeSummary: string;
		readonly summary: RunRewardSummary;
	} | null;
	readonly validatePurchase?: (
		currentState: TState,
		request: PurchaseRequest,
		now: Date
	) =>
		| {
				readonly ok: true;
				readonly duplicate: boolean;
				readonly coinsSpent: number;
				readonly wallet: WalletState;
				readonly state: TState;
				readonly resumeSummary: string;
		  }
		| { readonly ok: false; readonly status: 400 | 409; readonly error: string };
	readonly computeRankingContribution: (scores: readonly GameScoreDoc[]) => GameRankingContribution;
}
