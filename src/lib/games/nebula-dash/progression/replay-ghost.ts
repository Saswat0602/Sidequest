import type { DifficultyId } from '#lib/games/nebula-dash/game/types.js';

export const GHOST_SAMPLE_INTERVAL_SEC = 0.5;
export const MAX_GHOST_SAMPLES = 360; // 3 minutes of flight at 2 Hz

export interface NebulaGhostRecording {
	readonly score: number;
	readonly samples: readonly number[]; // flat [tTenths, x, y, tiltHundredths, ...]
}

export interface NebulaGhostPose {
	active: boolean;
	x: number;
	y: number;
	tilt: number;
}

const STORAGE_PREFIX = 'sidequest:nebula-dash:ghost:';

function storageKey(difficulty: DifficultyId): string {
	return `${STORAGE_PREFIX}${difficulty}`;
}

export function loadNebulaGhost(difficulty: DifficultyId): NebulaGhostRecording | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(storageKey(difficulty));
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (typeof parsed !== 'object' || parsed === null) return null;
		const rec = parsed as Record<string, unknown>;
		if (typeof rec.score !== 'number' || !Array.isArray(rec.samples)) return null;
		if (rec.samples.length < 4 || rec.samples.length % 4 !== 0) return null;
		const samples: number[] = [];
		const cap = MAX_GHOST_SAMPLES * 4;
		for (let i = 0; i < rec.samples.length && i < cap; i += 1) {
			const v: unknown = rec.samples[i];
			if (typeof v !== 'number' || !Number.isFinite(v)) return null;
			samples.push(Math.round(v));
		}
		return { score: Math.max(0, Math.floor(rec.score)), samples };
	} catch {
		return null;
	}
}

export function saveNebulaGhostIfBest(
	difficulty: DifficultyId,
	score: number,
	samples: readonly number[]
): boolean {
	if (typeof localStorage === 'undefined' || score <= 0 || samples.length < 8) return false;
	const existing = loadNebulaGhost(difficulty);
	if (existing && existing.score >= score) return false;
	try {
		const bounded = samples.slice(0, MAX_GHOST_SAMPLES * 4);
		const payload: NebulaGhostRecording = { score: Math.floor(score), samples: bounded };
		localStorage.setItem(storageKey(difficulty), JSON.stringify(payload));
		return true;
	} catch {
		return false;
	}
}

/** Zero-allocation linear interpolation between recorded ghost keyframes. */
export function sampleGhostAtTime(
	ghost: NebulaGhostRecording | null,
	elapsedMs: number,
	out: NebulaGhostPose
): void {
	if (!ghost || ghost.samples.length < 8) {
		out.active = false;
		return;
	}
	const s = ghost.samples;
	const count = s.length / 4;
	const tTenths = elapsedMs / 100;
	const lastT = s[(count - 1) * 4];
	if (tTenths < s[0] || tTenths > lastT) {
		out.active = false;
		return;
	}
	let lo = 0;
	let hi = count - 1;
	while (lo + 1 < hi) {
		const mid = (lo + hi) >> 1;
		if (s[mid * 4] <= tTenths) lo = mid;
		else hi = mid;
	}
	const i0 = lo * 4;
	const i1 = hi * 4;
	const span = Math.max(0.001, s[i1] - s[i0]);
	const frac = Math.max(0, Math.min(1, (tTenths - s[i0]) / span));
	out.active = true;
	out.x = s[i0 + 1] + (s[i1 + 1] - s[i0 + 1]) * frac;
	out.y = s[i0 + 2] + (s[i1 + 2] - s[i0 + 2]) * frac;
	out.tilt = (s[i0 + 3] + (s[i1 + 3] - s[i0 + 3]) * frac) / 100;
}

export class NebulaGhostRecorder {
	private samples: number[] = [];
	private nextSampleSec = 0;

	reset(): void {
		this.samples.length = 0;
		this.nextSampleSec = 0;
	}

	record(elapsedMs: number, x: number, y: number, tilt: number): void {
		if (this.samples.length >= MAX_GHOST_SAMPLES * 4) return;
		const sec = elapsedMs / 1000;
		if (sec < this.nextSampleSec) return;
		this.nextSampleSec = sec + GHOST_SAMPLE_INTERVAL_SEC;
		this.samples.push(Math.round(sec * 10), Math.round(x), Math.round(y), Math.round(tilt * 100));
	}

	getSamples(): readonly number[] {
		return this.samples;
	}
}
