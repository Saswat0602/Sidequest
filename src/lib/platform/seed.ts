/**
 * Returns the canonical UTC date string (`YYYY-MM-DD`) used for Daily Seed runs.
 */
export function getDailySeedKey(date: Date = new Date()): string {
	return date.toISOString().slice(0, 10);
}

/**
 * Computes a deterministic unsigned 32-bit FNV-1a integer seed for the current UTC day
 * and optional game/mode salt.
 */
export function getDailySeedNumber(salt = 'sidequest', date: Date = new Date()): number {
	const input = `${getDailySeedKey(date)}:${salt}`;
	let hash = 0x811c9dc5;
	for (let i = 0; i < input.length; i += 1) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

/**
 * Fast deterministic Mulberry32 PRNG for reproducible Daily Seed tracks, boards, and waves.
 */
export function createSeededRng(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
