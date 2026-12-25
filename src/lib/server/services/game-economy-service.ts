import {
	isValidPurchaseId,
	type PurchaseRequest,
	type PurchaseSuccessPayload,
	type RunRewardSummary
} from '#lib/platform/progression/economy.js';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameStateDoc, UnifiedGameRepository } from '#lib/server/repositories/types.js';
import { preserveProgressCounters } from '#lib/server/services/game-save-merge.js';

const MAX_PURCHASE_ATTEMPTS = 5;
const ITEM_KEY_REGEX = /^[a-zA-Z0-9_-]{2,48}$/;

export type GamePurchaseResult =
	| { readonly ok: true; readonly data: PurchaseSuccessPayload }
	| { readonly ok: false; readonly status: 400 | 404 | 409; readonly error: string };

export function parsePurchaseRequest(raw: unknown): PurchaseRequest | null {
	if (!isPlainRecord(raw)) return null;
	if (!isValidPurchaseId(raw.purchaseId)) return null;
	if (typeof raw.kind !== 'string' || !ITEM_KEY_REGEX.test(raw.kind.trim())) return null;
	if (typeof raw.itemId !== 'string' || !ITEM_KEY_REGEX.test(raw.itemId.trim())) return null;
	// Intentionally ignore any client-supplied price, cost, coins, level, or wallet fields.
	return {
		purchaseId: raw.purchaseId.trim(),
		kind: raw.kind.trim(),
		itemId: raw.itemId.trim()
	};
}

export function applyRunRewardDuringReconcile(
	plugin: GameServerPlugin,
	reconciled: { readonly state: Record<string, unknown>; readonly resumeSummary: string },
	validated: ValidatedScoreInput | undefined,
	now: Date
): {
	readonly state: Record<string, unknown>;
	readonly resumeSummary: string;
	readonly rewards?: RunRewardSummary;
} {
	if (!validated || !plugin.computeAndApplyRunReward) return reconciled;
	const applied = plugin.computeAndApplyRunReward(validated, reconciled.state, now);
	if (!applied) return reconciled;
	return {
		state: applied.state,
		resumeSummary: applied.resumeSummary,
		rewards: applied.summary
	};
}

/**
 * Reconciles server-owned game state and applies verified run rewards inside the same OCC loop
 * so `reconcileState` can never overwrite freshly credited XP or Credits.
 */
export async function refreshAuthoritativeGameState(input: {
	readonly gamesRepo: UnifiedGameRepository;
	readonly user: PublicUser;
	readonly slug: string;
	readonly plugin: GameServerPlugin;
	readonly rewardInput?: ValidatedScoreInput;
	readonly now?: Date;
}): Promise<{ readonly ok: true; readonly rewards?: RunRewardSummary } | { readonly ok: false }> {
	const { gamesRepo, user, slug, plugin, rewardInput } = input;
	if (!plugin.reconcileState && !(rewardInput && plugin.computeAndApplyRunReward)) {
		return { ok: true };
	}
	const now = input.now ?? new Date();
	const scores = plugin.reconcileState ? await gamesRepo.listUserGameScores(user.id, slug) : [];
	const defaultValidated = plugin.validateState({});
	for (let attempt = 0; attempt < MAX_PURCHASE_ATTEMPTS; attempt += 1) {
		const existing = await gamesRepo.getGameState(user.id, slug);
		const baseState = existing?.state ?? defaultValidated?.state;
		if (!baseState) return { ok: true };
		const reconciled = plugin.reconcileState
			? preserveProgressCounters(
					plugin,
					plugin.reconcileState(baseState, existing?.state ?? null, scores),
					baseState
				)
			: { state: baseState, resumeSummary: defaultValidated?.resumeSummary ?? '' };
		const next = applyRunRewardDuringReconcile(plugin, reconciled, rewardInput, now);
		const metrics = plugin.extractMetrics?.(next.state);
		const doc: GameStateDoc = {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: next.resumeSummary,
			...(metrics ? { metrics } : {}),
			state: next.state,
			...(existing?.lastSaveRevision ? { lastSaveRevision: existing.lastSaveRevision } : {}),
			...(existing?.preferenceWriters ? { preferenceWriters: existing.preferenceWriters } : {}),
			revision: (existing?.revision ?? 0) + 1,
			updatedAt: now
		};
		if (await gamesRepo.saveGameState(doc, existing?.revision ?? null)) {
			return { ok: true, ...(next.rewards ? { rewards: next.rewards } : {}) };
		}
	}
	return { ok: false };
}

export async function executeGamePurchase(input: {
	readonly gamesRepo: UnifiedGameRepository;
	readonly userId: string;
	readonly slug: string;
	readonly rawRequest: unknown;
	readonly now?: Date;
}): Promise<GamePurchaseResult> {
	const plugin = await getGameServerPlugin(input.slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };
	if (!plugin.validatePurchase) {
		return { ok: false, status: 400, error: 'Purchases are not supported for this game.' };
	}
	const req = parsePurchaseRequest(input.rawRequest);
	if (!req) return { ok: false, status: 400, error: 'Invalid purchase request payload.' };

	const now = input.now ?? new Date();
	const defaultValidated = plugin.validateState({});
	if (!defaultValidated) {
		return { ok: false, status: 400, error: 'Unable to initialize game state.' };
	}

	for (let attempt = 0; attempt < MAX_PURCHASE_ATTEMPTS; attempt += 1) {
		const existing = await input.gamesRepo.getGameState(input.userId, input.slug);
		const baseState = existing?.state ?? defaultValidated.state;
		const validated = plugin.validatePurchase(baseState, req, now);
		if (!validated.ok) {
			return { ok: false, status: validated.status, error: validated.error };
		}
		if (validated.duplicate) {
			return {
				ok: true,
				data: {
					purchaseId: req.purchaseId,
					kind: req.kind,
					itemId: req.itemId,
					coinsSpent: 0,
					duplicate: true,
					wallet: validated.wallet,
					state: validated.state,
					resumeSummary: validated.resumeSummary,
					revision: existing?.revision ?? 0
				}
			};
		}

		const nextRevision = (existing?.revision ?? 0) + 1;
		const metrics = plugin.extractMetrics?.(validated.state);
		const doc: GameStateDoc = {
			userId: input.userId,
			gameSlug: input.slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: validated.resumeSummary,
			...(metrics ? { metrics } : {}),
			state: validated.state,
			...(existing?.lastSaveRevision ? { lastSaveRevision: existing.lastSaveRevision } : {}),
			...(existing?.preferenceWriters ? { preferenceWriters: existing.preferenceWriters } : {}),
			revision: nextRevision,
			updatedAt: now
		};
		if (!(await input.gamesRepo.saveGameState(doc, existing?.revision ?? null))) continue;

		return {
			ok: true,
			data: {
				purchaseId: req.purchaseId,
				kind: req.kind,
				itemId: req.itemId,
				coinsSpent: validated.coinsSpent,
				duplicate: false,
				wallet: validated.wallet,
				state: validated.state,
				resumeSummary: validated.resumeSummary,
				revision: nextRevision
			}
		};
	}

	return { ok: false, status: 409, error: 'Account balance changed concurrently. Retry purchase.' };
}
