export const TARGET_GLOBAL_RANKING_VERSION = 2;

/**
 * Type guard narrowing an unknown value to a plain string-keyed record.
 *
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extracts a finite numeric metric from an untrusted record field.
 *
 * @param {Record<string, unknown>} record
 * @param {string} key
 * @returns {number | undefined}
 */
function readFiniteNumber(record, key) {
	const value = record[key];
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Normalizes a legacy (`v1` / unversioned) global ranking document onto v2 in place.
 *
 * @param {Record<string, unknown>} doc
 * @param {Date} [now]
 */
export function buildV2GlobalRankingPatch(doc, now = new Date()) {
	const existingPoints =
		typeof doc.arcadePoints === 'number' && Number.isFinite(doc.arcadePoints)
			? Math.max(0, Math.round(doc.arcadePoints))
			: 0;

	/** @type {Record<string, number>} */
	const perGamePoints = {};
	if (isRecord(doc.perGamePoints)) {
		for (const [k, v] of Object.entries(doc.perGamePoints)) {
			if (typeof v === 'number' && Number.isFinite(v)) {
				perGamePoints[k] = v;
			}
		}
	}

	/** @type {Record<string, { readonly arcadePoints: number; readonly goldMedals?: number; readonly silverMedals?: number; readonly bronzeMedals?: number; readonly raceWins?: number }>} */
	const perGameBreakdown = {};
	if (isRecord(doc.perGameBreakdown)) {
		for (const [k, entry] of Object.entries(doc.perGameBreakdown)) {
			if (!isRecord(entry)) continue;
			const pts = readFiniteNumber(entry, 'arcadePoints');
			const gold = readFiniteNumber(entry, 'goldMedals');
			const silver = readFiniteNumber(entry, 'silverMedals');
			const bronze = readFiniteNumber(entry, 'bronzeMedals');
			const wins = readFiniteNumber(entry, 'raceWins');
			perGameBreakdown[k] = {
				arcadePoints: pts ?? 0,
				...(gold !== undefined ? { goldMedals: gold } : {}),
				...(silver !== undefined ? { silverMedals: silver } : {}),
				...(bronze !== undefined ? { bronzeMedals: bronze } : {}),
				...(wins !== undefined ? { raceWins: wins } : {})
			};
		}
	}

	const activeGames = Object.values(perGamePoints).filter((val) => val > 0).length;
	const gamesPlayed =
		typeof doc.gamesPlayed === 'number' && Number.isInteger(doc.gamesPlayed) && doc.gamesPlayed >= 0
			? doc.gamesPlayed
			: existingPoints > 0
				? Math.max(1, activeGames)
				: activeGames;

	return {
		rankingVersion: TARGET_GLOBAL_RANKING_VERSION,
		revision:
			typeof doc.revision === 'number' && Number.isInteger(doc.revision) && doc.revision >= 0
				? doc.revision + 1
				: 1,
		perGamePoints,
		perGameBreakdown,
		gamesPlayed,
		updatedAt: now
	};
}
