export const SUPPORT_TICKET_TTL_SECONDS = 60 * 60 * 24 * 90;

/** @type {readonly import('./index-specs.js').CollectionIndexSpec[]} */
export const SIDEQUEST_INDEX_SPECS = [
	{
		collection: 'game_telemetry_daily',
		key: { updatedAt: 1 },
		options: { expireAfterSeconds: 90 * 86400 }
	},
	{ collection: 'users', key: { handleLower: 1 }, options: { unique: true } },
	{
		collection: 'users',
		key: { deletionRetryAt: 1, _id: 1 },
		options: { partialFilterExpression: { deletionRetryAt: { $type: 'date' } } }
	},
	{
		collection: 'users',
		key: { googleSubHash: 1 },
		options: { unique: true, partialFilterExpression: { googleSubHash: { $type: 'string' } } }
	},
	{
		collection: 'users',
		key: { emailHash: 1 },
		options: { unique: true, partialFilterExpression: { emailHash: { $type: 'string' } } }
	},
	{ collection: 'sessions', key: { tokenHash: 1 }, options: { unique: true } },
	{ collection: 'sessions', key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
	{ collection: 'sessions', key: { userId: 1 }, options: {} },
	{ collection: 'auth_tokens', key: { tokenHash: 1 }, options: { unique: true } },
	{ collection: 'auth_tokens', key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
	{ collection: 'auth_tokens', key: { userId: 1, kind: 1 }, options: {} },
	{ collection: 'support_tickets', key: { createdAt: -1 }, options: {} },
	{ collection: 'support_tickets', key: { userId: 1, createdAt: -1 }, options: {} },
	{ collection: 'support_tickets', key: { replyEmailHash: 1, createdAt: -1 }, options: {} },
	{
		collection: 'support_tickets',
		key: { createdAt: 1 },
		options: { expireAfterSeconds: SUPPORT_TICKET_TTL_SECONDS }
	},
	{ collection: 'global_rankings', key: { userId: 1 }, options: { unique: true } },
	{
		collection: 'global_rankings',
		key: { rankingVersion: 1, arcadePoints: -1, raceWins: -1, updatedAt: 1, userId: 1 },
		options: {}
	},
	{ collection: 'game_states', key: { userId: 1, gameSlug: 1 }, options: { unique: true } },
	{
		collection: 'game_progress_writes',
		key: { userId: 1, gameSlug: 1, streamId: 1 },
		options: { unique: true }
	},
	{
		collection: 'game_scores',
		key: { userId: 1, gameSlug: 1, boardKey: 1 },
		options: { unique: true }
	},
	{
		collection: 'game_scores',
		key: { gameSlug: 1, boardKey: 1, sortKey: 1, updatedAt: 1, userId: 1 },
		options: {}
	},
	{
		collection: 'game_period_scores',
		key: { gameSlug: 1, boardKey: 1, period: 1, bucketKey: 1, userId: 1 },
		options: { unique: true }
	},
	{
		collection: 'game_period_scores',
		key: { gameSlug: 1, boardKey: 1, period: 1, bucketKey: 1, sortKey: 1, updatedAt: 1, userId: 1 },
		options: {}
	},
	{
		collection: 'game_period_scores',
		key: { expiresAt: 1 },
		options: { expireAfterSeconds: 0 }
	},
	{ collection: 'run_tokens', key: { runId: 1 }, options: { unique: true } },
	{ collection: 'game_period_scores', key: { userId: 1 }, options: {} },
	{ collection: 'run_tokens', key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
	{ collection: 'run_tokens', key: { userId: 1 }, options: {} },
	{
		collection: 'score_receipts',
		key: { userId: 1, gameSlug: 1, submissionId: 1 },
		options: { unique: true }
	},
	{ collection: 'rate_limits', key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
	{ collection: 'game_flags', key: { slug: 1 }, options: { unique: true } }
];

/**
 * Idempotently creates all Side Quest MongoDB indexes for a connected database.
 * Intended for out-of-band CLI sync (`scripts/db-indexes.mjs`), never production request paths.
 *
 * @param {import('mongodb').Db} db
 * @returns {Promise<{ readonly collectionCount: number; readonly indexCount: number }>}
 */
export async function ensureSideQuestIndexes(db) {
	await Promise.all(
		SIDEQUEST_INDEX_SPECS.map((spec) =>
			db.collection(spec.collection).createIndex(spec.key, spec.options)
		)
	);
	const collections = new Set(SIDEQUEST_INDEX_SPECS.map((spec) => spec.collection));
	return {
		collectionCount: collections.size,
		indexCount: SIDEQUEST_INDEX_SPECS.length
	};
}
