import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import {
	parseSaveOperations,
	type SaveOperations
} from '#lib/platform/progression/save-operations.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import type { GameStateDoc, UnifiedGameRepository } from '#lib/server/repositories/types.js';
import {
	applySaveProgress,
	prepareSavePreferences,
	preserveProgressCounters
} from '#lib/server/services/game-save-merge.js';

const MAX_STATE_BYTES = 64 * 1024;
const MAX_WRITE_ATTEMPTS = 5;

export type UnifiedStateSyncResult =
	| { readonly ok: true; readonly doc: GameStateDoc }
	| { readonly ok: false; readonly status: 400 | 404 | 409 | 413; readonly error: string };

export async function loadUnifiedGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string
): Promise<UnifiedStateSyncResult> {
	const plugin = await getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };

	const existing = await gamesRepo.getGameState(user.id, slug);
	if (existing) {
		if (plugin.reconcileState) {
			const verifiedScores = await gamesRepo.listUserGameScores(user.id, slug);
			const reconciled = preserveProgressCounters(
				plugin,
				plugin.reconcileState(existing.state, existing.state, verifiedScores),
				existing.state
			);
			return {
				ok: true,
				doc: {
					...existing,
					state: reconciled.state,
					resumeSummary: reconciled.resumeSummary
				}
			};
		}
		return { ok: true, doc: existing };
	}

	const defaultValidated = plugin.validateState({});
	if (!defaultValidated) {
		return { ok: false, status: 400, error: 'Unable to initialize default state.' };
	}
	const initialState = plugin.reconcileState
		? preserveProgressCounters(
				plugin,
				plugin.reconcileState(
					defaultValidated.state,
					null,
					await gamesRepo.listUserGameScores(user.id, slug)
				),
				defaultValidated.state
			)
		: defaultValidated;
	return {
		ok: true,
		doc: {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: initialState.resumeSummary,
			state: initialState.state,
			updatedAt: new Date()
		}
	};
}

type ParsedSave =
	| {
			readonly ok: true;
			readonly validated: NonNullable<ReturnType<GameServerPlugin['validateState']>>;
			readonly operations: SaveOperations | null;
	  }
	| Extract<UnifiedStateSyncResult, { ok: false }>;

function parseStateSubmission(plugin: GameServerPlugin, rawJson: string): ParsedSave {
	if (Buffer.byteLength(rawJson, 'utf8') > MAX_STATE_BYTES) {
		return { ok: false, status: 413, error: 'Save payload exceeds 64 KB limit.' };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(rawJson);
	} catch {
		return { ok: false, status: 400, error: 'Malformed JSON payload.' };
	}

	const validated = plugin.validateState(parsed);
	if (!validated) {
		return { ok: false, status: 400, error: 'Invalid game state payload.' };
	}
	const wantsOperations = isPlainRecord(parsed) && Object.hasOwn(parsed, '_progress');
	const operations = isPlainRecord(parsed) ? parseSaveOperations(parsed._progress) : null;
	if (wantsOperations && !operations) {
		return { ok: false, status: 400, error: 'Invalid progress operations.' };
	}
	return { ok: true, validated, operations };
}

export async function syncUnifiedGameState(
	gamesRepo: UnifiedGameRepository,
	user: PublicUser,
	slug: string,
	rawJson: string,
	saveRevision?: string
): Promise<UnifiedStateSyncResult> {
	const plugin = await getGameServerPlugin(slug);
	if (!plugin) return { ok: false, status: 404, error: 'Unknown game slug.' };
	const submission = parseStateSubmission(plugin, rawJson);
	if (!submission.ok) return submission;
	const { validated, operations } = submission;
	if (operations && (!gamesRepo.getProgressWrite || !gamesRepo.saveProgressWrite)) {
		return { ok: false, status: 409, error: 'Progress sync is temporarily unavailable.' };
	}

	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await gamesRepo.getGameState(user.id, slug);
		if (existing && saveRevision && existing.lastSaveRevision === saveRevision)
			return { ok: true, doc: existing };
		const previousWrite = operations
			? ((await gamesRepo.getProgressWrite?.(user.id, slug, operations.streamId)) ?? null)
			: null;
		if (existing && operations && previousWrite && previousWrite.sequence >= operations.sequence) {
			return { ok: true, doc: existing };
		}
		const { state, preferenceWriters } = prepareSavePreferences(
			slug,
			validated.state,
			existing,
			operations
		);
		const reconciled = plugin.reconcileState
			? plugin.reconcileState(
					state,
					existing?.state ?? null,
					await gamesRepo.listUserGameScores(user.id, slug)
				)
			: existing
				? plugin.mergeStates(state, existing.state)
				: { state, resumeSummary: validated.resumeSummary };
		const progress = operations
			? applySaveProgress(plugin, reconciled, existing, operations, previousWrite, user.id)
			: null;
		const merged = progress?.merged ?? reconciled;

		if (Buffer.byteLength(JSON.stringify(merged.state), 'utf8') > MAX_STATE_BYTES) {
			return { ok: false, status: 413, error: 'Merged save payload exceeds 64 KB limit.' };
		}

		const metrics = plugin.extractMetrics?.(merged.state);
		const lastSaveRevision = saveRevision ?? existing?.lastSaveRevision;
		const nextDoc: GameStateDoc = {
			userId: user.id,
			gameSlug: slug,
			schemaVersion: plugin.schemaVersion,
			resumeSummary: merged.resumeSummary,
			...(metrics ? { metrics } : {}),
			state: merged.state,
			...(lastSaveRevision ? { lastSaveRevision } : {}),
			preferenceWriters,
			revision: (existing?.revision ?? 0) + 1,
			updatedAt: new Date()
		};
		if (!(await gamesRepo.saveGameState(nextDoc, existing?.revision ?? null))) continue;
		if (progress) await gamesRepo.saveProgressWrite?.(progress.write);
		return { ok: true, doc: nextDoc };
	}
	return { ok: false, status: 409, error: 'Save changed concurrently. Retry sync.' };
}
