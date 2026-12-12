import type { LeaderboardPeriod } from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { LeaderboardPeriodBucket } from '#lib/server/repositories/types.js';

const BOARD_KEY_REGEX = /^[a-zA-Z0-9:_-]{1,80}$/;
const DAILY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const WEEKLY_TTL_MS = 35 * 24 * 60 * 60 * 1000;

export interface GameScoreCursor {
	readonly sortKey: number;
	readonly updatedAtMs: number;
}

export interface GlobalRankingCursor {
	readonly arcadePoints: number;
	readonly raceWins: number;
	readonly updatedAtMs: number;
}

export type ValidationResult<T> =
	{ readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: string };

export function parseLeaderboardPeriod(
	raw: string | null | undefined
): ValidationResult<LeaderboardPeriod> {
	if (raw === null || raw === undefined || raw === '') {
		return { ok: true, data: 'all-time' };
	}
	const normalized = raw.trim().toLowerCase();
	if (normalized === 'all-time' || normalized === 'daily' || normalized === 'weekly') {
		return { ok: true, data: normalized };
	}
	return { ok: false, error: 'Invalid leaderboard period. Expected all-time, daily, or weekly.' };
}

export function getLeaderboardBucketKey(
	period: LeaderboardPeriodBucket,
	now: Date = new Date()
): string {
	if (period === 'daily') {
		return now.toISOString().slice(0, 10);
	}
	// ISO-8601 UTC week calculation (YYYY-Www)
	const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
	const dayNum = utc.getUTCDay() || 7;
	utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
	const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
	const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
	return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getPeriodBucketExpiry(
	period: LeaderboardPeriodBucket,
	now: Date = new Date()
): Date {
	return new Date(now.getTime() + (period === 'daily' ? DAILY_TTL_MS : WEEKLY_TTL_MS));
}

export function encodeGameScoreCursor(cursor: GameScoreCursor): string {
	return Buffer.from(JSON.stringify({ s: cursor.sortKey, u: cursor.updatedAtMs }), 'utf8').toString(
		'base64url'
	);
}

export function decodeGameScoreCursor(
	raw: string | null | undefined
): ValidationResult<GameScoreCursor | null> {
	if (!raw || !raw.trim()) return { ok: true, data: null };
	if (raw.length > 160) return { ok: false, error: 'Cursor exceeds maximum length.' };
	try {
		const decoded: unknown = JSON.parse(Buffer.from(raw.trim(), 'base64url').toString('utf8'));
		if (
			!isPlainRecord(decoded) ||
			typeof decoded.s !== 'number' ||
			!Number.isFinite(decoded.s) ||
			typeof decoded.u !== 'number' ||
			!Number.isFinite(decoded.u)
		) {
			return { ok: false, error: 'Invalid game leaderboard cursor.' };
		}
		return { ok: true, data: { sortKey: decoded.s, updatedAtMs: decoded.u } };
	} catch {
		return { ok: false, error: 'Malformed game leaderboard cursor.' };
	}
}

export function encodeGlobalRankingCursor(cursor: GlobalRankingCursor): string {
	return Buffer.from(
		JSON.stringify({ p: cursor.arcadePoints, w: cursor.raceWins, u: cursor.updatedAtMs }),
		'utf8'
	).toString('base64url');
}

export function decodeGlobalRankingCursor(
	raw: string | null | undefined
): ValidationResult<GlobalRankingCursor | null> {
	if (!raw || !raw.trim()) return { ok: true, data: null };
	if (raw.length > 160) return { ok: false, error: 'Cursor exceeds maximum length.' };
	try {
		const decoded: unknown = JSON.parse(Buffer.from(raw.trim(), 'base64url').toString('utf8'));
		if (
			!isPlainRecord(decoded) ||
			typeof decoded.p !== 'number' ||
			!Number.isFinite(decoded.p) ||
			typeof decoded.w !== 'number' ||
			!Number.isFinite(decoded.w) ||
			typeof decoded.u !== 'number' ||
			!Number.isFinite(decoded.u)
		) {
			return { ok: false, error: 'Invalid global ranking cursor.' };
		}
		return {
			ok: true,
			data: { arcadePoints: decoded.p, raceWins: decoded.w, updatedAtMs: decoded.u }
		};
	} catch {
		return { ok: false, error: 'Malformed global ranking cursor.' };
	}
}

export interface ValidatedGameLeaderboardQuery {
	readonly boardKey: string;
	readonly period: LeaderboardPeriod;
	readonly limit: number;
	readonly cursor: string | null;
	readonly includeMe: boolean;
}

export function validateGameLeaderboardQuery(
	params: URLSearchParams
): ValidationResult<ValidatedGameLeaderboardQuery> {
	const boardKey = (params.get('boardKey') ?? 'default').trim();
	if (!BOARD_KEY_REGEX.test(boardKey)) {
		return { ok: false, error: 'Invalid leaderboard boardKey.' };
	}

	const periodRes = parseLeaderboardPeriod(params.get('period'));
	if (!periodRes.ok) return periodRes;

	const rawCursor = params.get('cursor');
	const cursorRes = decodeGameScoreCursor(rawCursor);
	if (!cursorRes.ok) return cursorRes;

	const rawLimit = Number(params.get('limit') ?? '15');
	const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 15;

	return {
		ok: true,
		data: {
			boardKey,
			period: periodRes.data,
			limit,
			cursor: rawCursor?.trim() ? rawCursor.trim() : null,
			includeMe: params.get('includeMe') === '1'
		}
	};
}

export interface ValidatedGlobalLeaderboardQuery {
	readonly limit: number;
	readonly cursor: string | null;
	readonly includeMe: boolean;
}

export function validateGlobalLeaderboardQuery(
	params: URLSearchParams
): ValidationResult<ValidatedGlobalLeaderboardQuery> {
	const rawCursor = params.get('cursor');
	const cursorRes = decodeGlobalRankingCursor(rawCursor);
	if (!cursorRes.ok) return cursorRes;

	const rawLimit = Number(params.get('limit') ?? '20');
	const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 20;

	return {
		ok: true,
		data: {
			limit,
			cursor: rawCursor?.trim() ? rawCursor.trim() : null,
			includeMe: params.get('includeMe') === '1'
		}
	};
}
