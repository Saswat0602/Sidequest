import { MongoClient, type Db } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import {
	accumulateSaveOperations,
	type SaveOperations
} from '#lib/platform/progression/save-operations.js';
import { ensureSideQuestIndexes } from '#lib/server/db/index-specs.js';
import {
	bindMongoCollections,
	type SideQuestCollections
} from '#lib/server/db/mongo-collections.js';
import { writeForActiveAccount } from '#lib/server/repositories/mongo-account-write.js';
import { createMongoGameRepository } from '#lib/server/repositories/mongo-game-repository.js';
import {
	loadUnifiedGameState,
	syncUnifiedGameState
} from '#lib/server/services/game-state-service.js';
import { submitScoreTransaction } from '#lib/server/services/score-submission-service.js';
import { scoreAttempt, seedAccount } from './mongo-score-fixture.js';

const mongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';
const baseline = {
	gamesPlayed: 4,
	totalDotsEaten: 500,
	totalGhostsEaten: 8,
	muted: false,
	showAiDebug: false
};

function change(
	slug: string,
	before: unknown,
	after: Record<string, unknown>,
	revision: number,
	previous?: SaveOperations,
	legacy?: unknown
) {
	const operations = accumulateSaveOperations(slug, before, after, previous, legacy, revision);
	if (!operations) throw new Error(`Missing progress operations for ${slug}`);
	return { ...after, _progress: operations };
}

describe.skipIf(!mongoUri)('Sequenced account saves on a MongoDB replica set', () => {
	let client: MongoClient;
	let db: Db;
	let cols: SideQuestCollections;

	beforeAll(async () => {
		client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5_000 });
		await client.connect();
		db = client.db(`side_quest_int_progress_${crypto.randomUUID()}`);
		cols = bindMongoCollections(db);
		await ensureSideQuestIndexes(db);
	});

	afterAll(async () => {
		if (db) await db.dropDatabase();
		if (client) await client.close();
	});

	async function account(label: string): Promise<PublicUser> {
		await seedAccount(cols, label);
		return { id: label, handle: label, authProvider: 'local', hasEmail: false };
	}

	function save(user: PublicUser, slug: string, state: object) {
		return writeForActiveAccount(cols, user.id, (session) =>
			syncUnifiedGameState(
				createMongoGameRepository(cols, session),
				user,
				slug,
				JSON.stringify(state)
			)
		);
	}

	it('adds independent offline attempts to a legacy baseline and retires stale replays', async () => {
		const user = await account('progress-devices');
		const slug = 'pacman';
		await save(user, slug, baseline);
		const first = { ...baseline, gamesPlayed: 5, totalDotsEaten: 620, totalGhostsEaten: 9 };
		const writeA = change(slug, baseline, first, 1);
		const writeB = change(
			slug,
			baseline,
			{ ...baseline, gamesPlayed: 5, totalDotsEaten: 610, totalGhostsEaten: 10 },
			1
		);
		await Promise.all([save(user, slug, writeA), save(user, slug, writeB)]);
		const writeA2 = change(
			slug,
			first,
			{ ...first, gamesPlayed: 6, totalDotsEaten: 700 },
			1,
			writeA._progress
		);
		for (const write of [writeA2, writeB, writeA, writeA2]) {
			await expect(save(user, slug, write)).resolves.toMatchObject({
				ok: true,
				doc: {
					revision: 4,
					state: { gamesPlayed: 7, totalDotsEaten: 810, totalGhostsEaten: 11 }
				}
			});
		}
		expect(await cols.progressWrites.countDocuments({ userId: user.id })).toBe(2);
	});

	it('keeps a newer preference even when it has returned to the old value', async () => {
		const user = await account('progress-preferences');
		const slug = 'pacman';
		await save(user, slug, baseline);
		const changed = { ...baseline, muted: true };
		const first = change(slug, baseline, changed, 1);
		await save(user, slug, first);
		await save(user, slug, change(slug, changed, baseline, 1, first._progress));
		const stale = change(slug, baseline, { ...changed, gamesPlayed: 5, showAiDebug: true }, 1);
		await expect(save(user, slug, stale)).resolves.toMatchObject({
			ok: true,
			doc: { state: { gamesPlayed: 5, muted: false, showAiDebug: true } }
		});
	});

	it('rolls back the state when a progress receipt fails and applies the retry once', async () => {
		const user = await account('progress-rollback');
		const slug = 'pacman';
		await save(user, slug, baseline);
		const write = change(slug, baseline, { ...baseline, gamesPlayed: 5 }, 1);
		const failed = vi
			.spyOn(cols.progressWrites, 'updateOne')
			.mockRejectedValueOnce(new Error('receipt failure'));
		try {
			await expect(save(user, slug, write)).rejects.toThrow('receipt failure');
		} finally {
			failed.mockRestore();
		}
		expect(await cols.gameStates.findOne({ userId: user.id, gameSlug: slug })).toMatchObject({
			state: baseline
		});
		expect(await cols.progressWrites.countDocuments({ userId: user.id })).toBe(0);
		for (let attempt = 0; attempt < 2; attempt += 1) {
			await expect(save(user, slug, write)).resolves.toMatchObject({
				ok: true,
				doc: { revision: 2, state: { gamesPlayed: 5 } }
			});
		}
	});

	it('imports an older queued snapshot before applying new attempts', async () => {
		const user = await account('progress-legacy-queue');
		const slug = 'pacman';
		await save(user, slug, baseline);
		const legacy = { ...baseline, gamesPlayed: 6, totalDotsEaten: 710 };
		const write = change(
			slug,
			legacy,
			{ ...legacy, gamesPlayed: 7, totalDotsEaten: 730 },
			1,
			undefined,
			legacy
		);
		await expect(save(user, slug, write)).resolves.toMatchObject({
			ok: true,
			doc: { state: { gamesPlayed: 7, totalDotsEaten: 730 } }
		});
	});

	it.each([
		['shooter', 'warehouse', 'runs'],
		['nebula-dash', 'ace', 'runs'],
		['skyhook', 'windmill-span', 'clears'],
		['kerb-racing', 'club-circuit', 'completedLaps']
	])('adds per-board counters for %s', async (slug, board, counter) => {
		const user = await account(`progress-${slug}`);
		const init = { version: 1, records: { [board]: { [counter]: 4 } } };
		await save(user, slug, init);
		const result = { version: 1, records: { [board]: { [counter]: 5 } } };
		await save(user, slug, change(slug, init, result, 1));
		await expect(save(user, slug, change(slug, init, result, 1))).resolves.toMatchObject({
			ok: true,
			doc: { state: { records: { [board]: { [counter]: 6 } } } }
		});
	});

	it('preserves the verified lap time when the corresponding progress save arrives', async () => {
		const input = await scoreAttempt(cols, 'progress-ranked', Date.now());
		await expect(submitScoreTransaction(input)).resolves.toMatchObject({ ok: true });
		const before = { version: 1, records: { 'club-circuit': { completedLaps: 0 } } };
		const after = { version: 1, records: { 'club-circuit': { completedLaps: 1 } } };
		await expect(
			save(input.user, input.gameSlug, change(input.gameSlug, before, after, 0))
		).resolves.toMatchObject({
			ok: true,
			doc: { state: { records: { 'club-circuit': { bestLapSeconds: 20.5, completedLaps: 1 } } } }
		});
	});

	it('loads a verified Shooter best before its run counter arrives', async () => {
		const user = await account('progress-shooter-ranked');
		const slug = 'shooter';
		const games = createMongoGameRepository(cols);
		await cols.gameScores.insertOne({
			userId: user.id,
			handle: user.handle,
			gameSlug: slug,
			boardKey: 'warehouse',
			direction: 'desc',
			value: 200,
			sortKey: -200,
			formattedValue: '200',
			pointsEarned: 15,
			meta: { wave: 1, kills: 2 },
			updatedAt: new Date()
		});
		await expect(loadUnifiedGameState(games, user, slug)).resolves.toMatchObject({
			ok: true,
			doc: { state: { records: { warehouse: { bestScore: 200, runs: 0 } } } }
		});
		const before = { records: { warehouse: { runs: 0 } } };
		const after = { records: { warehouse: { runs: 1 } } };
		await expect(save(user, slug, change(slug, before, after, 0))).resolves.toMatchObject({
			ok: true,
			doc: { state: { records: { warehouse: { bestScore: 200, runs: 1 } } } }
		});
	});
});
