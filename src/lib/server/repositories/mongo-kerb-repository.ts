import type { SessionMode } from '#lib/games/kerb-racing/progression/types.js';
import type { KerbTrackLeaderboardRow } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type {
	KerbCareerDoc,
	KerbRacingRepository,
	KerbTrackRecordDoc
} from '#lib/server/repositories/types.js';

export function createMongoKerbRepository(cols: SideQuestCollections): KerbRacingRepository {
	return {
		getCareer: (userId: string) => cols.kerbCareer.findOne({ userId }),
		saveCareer: async (doc: KerbCareerDoc) => {
			await cols.kerbCareer.updateOne({ userId: doc.userId }, { $set: doc }, { upsert: true });
		},
		getUserTrackRecord: (userId: string, trackId: string, mode: SessionMode) =>
			cols.kerbRecords.findOne({ userId, trackId, mode }),
		upsertTrackRecord: async (doc: KerbTrackRecordDoc) => {
			await cols.kerbRecords.updateOne(
				{ userId: doc.userId, trackId: doc.trackId, mode: doc.mode },
				{ $set: doc },
				{ upsert: true }
			);
		},
		getTrackLeaderboard: async (
			trackId: string,
			mode: SessionMode,
			limit: number
		): Promise<KerbTrackLeaderboardRow[]> => {
			const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
			const docs = await cols.kerbRecords
				.find({ trackId, mode })
				.sort({ bestLapMs: 1, updatedAt: 1 })
				.limit(safeLimit)
				.toArray();

			return docs.map((d, idx) => ({
				rank: idx + 1,
				userId: d.userId,
				handle: d.handle,
				trackId: d.trackId,
				mode: d.mode,
				carId: d.carId,
				liveryHex: d.liveryHex,
				bestLapMs: d.bestLapMs,
				medal: d.medal,
				bestPosition: d.bestPosition,
				updatedAt: d.updatedAt.toISOString()
			}));
		}
	};
}
