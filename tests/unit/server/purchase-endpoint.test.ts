import { describe, expect, it, vi } from 'vitest';
import {
	appendPurchaseId,
	applyRunRewardToWallet,
	createDefaultWallet,
	normalizeWallet,
	sanitizePurchaseIdList,
	spendWalletCoins,
	type WalletState
} from '#lib/platform/progression/economy.js';
import { submitServerPurchase } from '#lib/platform/progression/purchase-client.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import type { GameStateDoc, UnifiedGameRepository } from '#lib/server/repositories/types.js';
import {
	executeGamePurchase,
	parsePurchaseRequest,
	refreshAuthoritativeGameState
} from '#lib/server/services/game-economy-service.js';

interface TestState extends Record<string, unknown> {
	readonly wallet: WalletState;
	readonly unlocked: readonly string[];
	readonly recentPurchaseIds: readonly string[];
}

function makeTestPlugin(): GameServerPlugin<TestState> {
	return {
		slug: 'test-econ',
		schemaVersion: 1,
		validateState: (raw) => {
			const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
			const state: TestState = {
				wallet: normalizeWallet(rec.wallet, 10),
				unlocked: Array.isArray(rec.unlocked) ? (rec.unlocked as string[]) : ['starter'],
				recentPurchaseIds: sanitizePurchaseIdList(rec.recentPurchaseIds)
			};
			return { state, resumeSummary: `Lv.${state.wallet.level}` };
		},
		mergeStates: (incoming, existing) => ({
			state: {
				wallet: existing.wallet,
				unlocked: existing.unlocked,
				recentPurchaseIds: existing.recentPurchaseIds
			},
			resumeSummary: `Lv.${existing.wallet.level}`
		}),
		reconcileState: (_incoming, existing) => {
			const state = existing ?? {
				wallet: createDefaultWallet(),
				unlocked: ['starter'],
				recentPurchaseIds: []
			};
			return { state, resumeSummary: `Lv.${state.wallet.level}` };
		},
		validateScore: () => null,
		computeAndApplyRunReward: (validated, state) => {
			const summary = applyRunRewardToWallet(
				state.wallet,
				{ xpDelta: 220, coinsDelta: validated.pointsEarned },
				10
			);
			const next: TestState = { ...state, wallet: summary.wallet };
			return { state: next, resumeSummary: `Lv.${summary.newLevel}`, summary };
		},
		validatePurchase: (state, req) => {
			if (state.recentPurchaseIds.includes(req.purchaseId)) {
				return {
					ok: true,
					duplicate: true,
					coinsSpent: 0,
					wallet: state.wallet,
					state,
					resumeSummary: `Lv.${state.wallet.level}`
				};
			}
			if (req.kind !== 'ship' || req.itemId !== 'falcon') {
				return { ok: false, status: 400, error: 'Unknown item.' };
			}
			if (state.unlocked.includes('falcon')) {
				return { ok: false, status: 409, error: 'Already unlocked.' };
			}
			const wallet = spendWalletCoins(state.wallet, 250);
			if (!wallet) return { ok: false, status: 409, error: 'Insufficient Credits.' };
			const next: TestState = {
				wallet,
				unlocked: [...state.unlocked, 'falcon'],
				recentPurchaseIds: appendPurchaseId(state.recentPurchaseIds, req.purchaseId)
			};
			return {
				ok: true,
				duplicate: false,
				coinsSpent: 250,
				wallet,
				state: next,
				resumeSummary: `Lv.${wallet.level}`
			};
		},
		computeRankingContribution: () => ({ arcadePoints: 0 })
	};
}

function makeGamesRepo(initial?: GameStateDoc) {
	let current: GameStateDoc | null = initial ?? null;
	return {
		get doc() {
			return current;
		},
		repo: {
			getGameState: () => Promise.resolve(current),
			listUserGameStates: () => Promise.resolve([]),
			saveGameState: (doc, prevRev) => {
				if ((current?.revision ?? null) !== prevRev) return Promise.resolve(false);
				current = doc;
				return Promise.resolve(true);
			},
			getUserScore: () => Promise.resolve(null),
			listUserGameScores: () => Promise.resolve([]),
			upsertGameScore: () => Promise.resolve(true),
			getLeaderboard: () => Promise.resolve([])
		} satisfies UnifiedGameRepository
	};
}

vi.mock('#lib/server/games/registry.js', () => ({
	getGameServerPlugin: (slug: string) =>
		Promise.resolve(slug === 'test-econ' ? (makeTestPlugin() as unknown as GameServerPlugin) : null)
}));

describe('game economy service and purchase API contract', () => {
	it('ignores client-supplied price/cost/coin fields during purchase parsing', () => {
		const req = parsePurchaseRequest({
			purchaseId: 'buy_falcon_01',
			kind: 'ship',
			itemId: 'falcon',
			cost: 0,
			price: 0,
			coins: 999_999
		});
		expect(req).toEqual({ purchaseId: 'buy_falcon_01', kind: 'ship', itemId: 'falcon' });
		expect(parsePurchaseRequest({ purchaseId: 'x', kind: 'ship', itemId: 'falcon' })).toBeNull();
	});

	it('applies run rewards inside refreshAuthoritativeGameState without reconcile clobbering', async () => {
		const store = makeGamesRepo({
			userId: 'u1',
			gameSlug: 'test-econ',
			schemaVersion: 1,
			resumeSummary: 'Lv.1',
			revision: 2,
			lastSaveRevision: 'saverev_0001',
			preferenceWriters: { muted: { revision: 2, streamId: 'stream_0001' } },
			state: { wallet: createDefaultWallet(), unlocked: ['starter'], recentPurchaseIds: [] },
			updatedAt: new Date()
		});
		const plugin = makeTestPlugin() as unknown as GameServerPlugin;
		const res = await refreshAuthoritativeGameState({
			gamesRepo: store.repo,
			user: { id: 'u1', handle: 'Pilot', authProvider: 'local', hasEmail: false },
			slug: 'test-econ',
			plugin,
			rewardInput: {
				boardKey: 'veteran',
				direction: 'desc',
				value: 5000,
				formattedValue: '5,000',
				pointsEarned: 300,
				meta: {}
			}
		});
		expect(res.ok).toBe(true);
		if (!res.ok) return;
		expect(res.rewards?.leveledUp).toBe(true);
		expect(res.rewards?.wallet.coins).toBe(300);
		expect(store.doc?.lastSaveRevision).toBe('saverev_0001');
		expect(store.doc?.preferenceWriters).toEqual({
			muted: { revision: 2, streamId: 'stream_0001' }
		});
	});

	it('executes idempotent purchase, blocks double-spend, and rejects offline client calls', async () => {
		const store = makeGamesRepo({
			userId: 'u1',
			gameSlug: 'test-econ',
			schemaVersion: 1,
			resumeSummary: 'Lv.2',
			revision: 4,
			lastSaveRevision: 'saverev_0002',
			preferenceWriters: { muted: { revision: 4, streamId: 'stream_0002' } },
			state: {
				wallet: { xp: 220, level: 2, coins: 300, lifetimeCoins: 300 },
				unlocked: ['starter'],
				recentPurchaseIds: []
			},
			updatedAt: new Date()
		});

		const first = await executeGamePurchase({
			gamesRepo: store.repo,
			userId: 'u1',
			slug: 'test-econ',
			rawRequest: { purchaseId: 'buy_falcon_01', kind: 'ship', itemId: 'falcon', price: 0 }
		});
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		expect(first.data.duplicate).toBe(false);
		expect(first.data.coinsSpent).toBe(250);
		expect(first.data.wallet.coins).toBe(50);
		expect(store.doc?.lastSaveRevision).toBe('saverev_0002');
		expect(store.doc?.revision).toBe(5);

		// Retry with identical purchaseId returns idempotent success without extra debit.
		const replay = await executeGamePurchase({
			gamesRepo: store.repo,
			userId: 'u1',
			slug: 'test-econ',
			rawRequest: { purchaseId: 'buy_falcon_01', kind: 'ship', itemId: 'falcon' }
		});
		expect(replay.ok).toBe(true);
		if (replay.ok) {
			expect(replay.data.duplicate).toBe(true);
			expect(replay.data.coinsSpent).toBe(0);
			expect(replay.data.wallet.coins).toBe(50);
		}

		// Second distinct purchase fails cleanly.
		const second = await executeGamePurchase({
			gamesRepo: store.repo,
			userId: 'u1',
			slug: 'test-econ',
			rawRequest: { purchaseId: 'buy_falcon_02', kind: 'ship', itemId: 'falcon' }
		});
		expect(second).toEqual({ ok: false, status: 409, error: 'Already unlocked.' });

		const offline = await submitServerPurchase({
			slug: 'test-econ',
			accountId: 'u1',
			request: { purchaseId: 'buy_falcon_03', kind: 'ship', itemId: 'falcon' },
			online: false
		});
		expect(offline).toEqual({ ok: false, status: 0, error: 'Connect to spend Credits.' });
	});
});
