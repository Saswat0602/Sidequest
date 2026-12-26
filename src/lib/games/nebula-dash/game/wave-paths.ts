import type { EnemyKind, FormationKind } from '#lib/games/nebula-dash/game/types.js';

export type EnemyPathKind =
	'default' | 'v_wedge' | 'sine_ribbon' | 'pincer_flank' | 'kamikaze_dive';

export function pickWavePathKind(formation: FormationKind, kind: EnemyKind): EnemyPathKind {
	if (kind === 'dart' || kind === 'swarmer') return 'kamikaze_dive';
	if (kind === 'gunship' || kind === 'carrier' || kind === 'sniper' || kind === 'sentinel') {
		return 'default';
	}
	if (formation === 'chevron') return 'v_wedge';
	if (formation === 'pincer') return 'pincer_flank';
	if (formation === 'line' || formation === 'stagger') return 'sine_ribbon';
	return 'default';
}

/**
 * Pure parametric lateral velocity helper (zero allocations) for choreographed wave formations.
 */
export function sampleWavePathVx(
	pathKind: EnemyPathKind,
	originX: number,
	age: number,
	worldCenterX: number,
	speed: number
): number {
	const t = Math.min(1, age * 0.42);
	if (pathKind === 'v_wedge') {
		const side = originX < worldCenterX ? -1 : 1;
		// Smooth quadratic Bezier pull inward then fan back outward
		const inv = 1 - t;
		return side * speed * (0.48 * inv * inv - 0.34 * t * t);
	}
	if (pathKind === 'sine_ribbon') {
		return Math.sin(age * 2.6 + originX * 0.025) * 128;
	}
	if (pathKind === 'pincer_flank') {
		const side = originX < worldCenterX ? 1 : -1;
		return side * (age < 1.35 ? 115 * (1 - t * 0.55) : -38);
	}
	return 0;
}

export function sampleWavePathVyBoost(pathKind: EnemyPathKind, age: number): number {
	if (pathKind === 'kamikaze_dive' && age > 0.65 && age < 2.2) {
		return 1.32;
	}
	return 1.0;
}
