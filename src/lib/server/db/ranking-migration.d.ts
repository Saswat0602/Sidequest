import type { GlobalRankingBreakdown } from '#lib/server/repositories/types.js';

export const TARGET_GLOBAL_RANKING_VERSION: number;

export function buildV2GlobalRankingPatch(
	doc: object,
	now?: Date
): {
	readonly rankingVersion: number;
	readonly revision: number;
	readonly perGamePoints: Readonly<Record<string, number>>;
	readonly perGameBreakdown: Readonly<Record<string, GlobalRankingBreakdown>>;
	readonly gamesPlayed: number;
	readonly updatedAt: Date;
};
