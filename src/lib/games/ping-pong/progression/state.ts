import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
export type Mode = 'solo' | 'duo';
export type Difficulty = 'rookie' | 'pro' | 'overlord';
export type Rules = 'classic' | 'overdrive';
export interface Settings {
	mode: Mode;
	ai: Difficulty;
	rules: Rules;
	target: number;
	muted: boolean;
}
export const defaults: Settings = {
	mode: 'solo',
	ai: 'pro',
	rules: 'overdrive',
	target: 7,
	muted: false
};
export function parseSave(raw: unknown) {
	const data = isPlainRecord(raw) ? raw : {};
	const settings: Settings = {
		mode: data.mode === 'duo' ? 'duo' : 'solo',
		ai: data.ai === 'rookie' || data.ai === 'overlord' ? data.ai : 'pro',
		rules: data.rules === 'classic' ? 'classic' : 'overdrive',
		target: data.target === 5 || data.target === 11 ? data.target : 7,
		muted: data.muted === true
	};
	const bestRally =
		typeof data.bestRally === 'number' && Number.isSafeInteger(data.bestRally)
			? Math.max(0, data.bestRally)
			: 0;
	const ids: unknown[] = Array.isArray(data.winIds) ? data.winIds : [];
	const winIds = [
		...new Set(ids.filter((v): v is string => typeof v === 'string' && /^[a-f0-9]{32}$/i.test(v)))
	];
	return { ...settings, bestRally, winIds };
}
export type PongSave = ReturnType<typeof parseSave>;
export function mergeSave(incoming: PongSave, existing: PongSave): PongSave {
	return {
		...incoming,
		bestRally: Math.max(incoming.bestRally, existing.bestRally),
		winIds: [...new Set([...existing.winIds, ...incoming.winIds])]
	};
}
export function summarize(s: PongSave) {
	return `${s.winIds.length} solo wins · Best rally ${s.bestRally}`;
}
export function extractPongMetrics(
	s: PongSave,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	const stars = s.winIds.length >= 5 ? 3 : s.winIds.length >= 2 ? 2 : s.winIds.length >= 1 ? 1 : 0;
	return {
		bestScore: s.bestRally > 0 ? `${s.bestRally} rally` : null,
		stars,
		unlockedLevel: 1,
		plays: s.winIds.length,
		lastPlayed
	};
}
