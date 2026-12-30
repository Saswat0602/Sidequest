import {
	NEBULA_WORLD_W,
	type DifficultySpec,
	type EnemyKind
} from '#lib/games/nebula-dash/game/types.js';
import type { EnemyPathKind } from '#lib/games/nebula-dash/game/wave-paths.js';
import type { WaveSpawnEntry } from '#lib/games/nebula-dash/game/waves.js';

interface ScriptBeat {
	readonly kind: EnemyKind;
	readonly nx: number;
	readonly pathKind: EnemyPathKind;
}

const CX = 0.5;

const vWedge = (kind: EnemyKind, count: number): ScriptBeat[] => {
	const out: ScriptBeat[] = [];
	const half = Math.floor(count / 2);
	for (let i = -half; i <= half && out.length < count; i += 1) {
		out.push({ kind, nx: CX + i * 0.14, pathKind: 'v_wedge' });
	}
	return out;
};

const sineRibbon = (kind: EnemyKind, count: number, startNx = 0.2): ScriptBeat[] => {
	const out: ScriptBeat[] = [];
	for (let i = 0; i < count; i += 1) {
		out.push({
			kind,
			nx: startNx + (i % 5) * 0.15,
			pathKind: 'sine_ribbon'
		});
	}
	return out;
};

const pincerPair = (kind: EnemyKind, pairs: number): ScriptBeat[] => {
	const out: ScriptBeat[] = [];
	for (let i = 0; i < pairs; i += 1) {
		out.push({ kind, nx: 0.14 + i * 0.06, pathKind: 'pincer_flank' });
		out.push({ kind, nx: 0.86 - i * 0.06, pathKind: 'pincer_flank' });
	}
	return out;
};

const diveLine = (kind: EnemyKind, count: number): ScriptBeat[] => {
	const out: ScriptBeat[] = [];
	for (let i = 0; i < count; i += 1) {
		out.push({ kind, nx: 0.2 + ((i * 0.23) % 0.65), pathKind: 'kamikaze_dive' });
	}
	return out;
};

const CAMPAIGN_SCRIPTS: Readonly<Record<string, readonly ScriptBeat[]>> = {
	// Sector 1: Orbital Perimeter (opening arcade rhythm)
	'0:0': [...vWedge('scout', 5), ...pincerPair('interceptor', 2), ...sineRibbon('scout', 3, 0.25)],
	'0:1': [...sineRibbon('scout', 6, 0.18), ...diveLine('swarmer', 5), ...vWedge('interceptor', 5)],
	'0:2': [
		...pincerPair('interceptor', 3),
		{ kind: 'gunship', nx: 0.25, pathKind: 'default' },
		{ kind: 'gunship', nx: 0.75, pathKind: 'default' },
		...diveLine('swarmer', 4),
		...vWedge('swarmer', 3),
		{ kind: 'gunship', nx: 0.5, pathKind: 'default' }
	],
	// Sector 2: Iron Vanguard Blockade
	'1:0': [
		...vWedge('interceptor', 5),
		...diveLine('dart', 4),
		{ kind: 'sniper', nx: 0.18, pathKind: 'default' },
		{ kind: 'sniper', nx: 0.82, pathKind: 'default' },
		...pincerPair('gunship', 1)
	],
	'1:1': [
		{ kind: 'sentinel', nx: 0.34, pathKind: 'default' },
		{ kind: 'sentinel', nx: 0.66, pathKind: 'default' },
		...sineRibbon('scout', 5, 0.2),
		{ kind: 'sniper', nx: 0.22, pathKind: 'default' },
		{ kind: 'sniper', nx: 0.78, pathKind: 'default' },
		{ kind: 'carrier', nx: 0.5, pathKind: 'default' }
	],
	// Sector 3: Asteroid Killzone
	'2:0': [
		...pincerPair('minelayer', 1),
		...diveLine('dart', 4),
		...sineRibbon('interceptor', 5, 0.2),
		{ kind: 'carrier', nx: 0.32, pathKind: 'default' },
		{ kind: 'carrier', nx: 0.68, pathKind: 'default' }
	],
	'2:1': [
		{ kind: 'sentinel', nx: 0.3, pathKind: 'default' },
		{ kind: 'sentinel', nx: 0.7, pathKind: 'default' },
		...vWedge('gunship', 3),
		...diveLine('swarmer', 6),
		{ kind: 'sniper', nx: 0.5, pathKind: 'default' }
	],
	'2:2': [
		...pincerPair('interceptor', 3),
		...pincerPair('minelayer', 1),
		{ kind: 'gunship', nx: 0.28, pathKind: 'default' },
		{ kind: 'gunship', nx: 0.72, pathKind: 'default' },
		...diveLine('dart', 4)
	],
	// Sector 4: Solaris Citadel
	'3:0': [
		...diveLine('swarmer', 6),
		{ kind: 'sentinel', nx: 0.28, pathKind: 'default' },
		{ kind: 'sentinel', nx: 0.72, pathKind: 'default' },
		...vWedge('gunship', 3),
		...pincerPair('sniper', 2)
	],
	'3:1': [
		...pincerPair('minelayer', 2),
		...sineRibbon('interceptor', 6, 0.16),
		{ kind: 'carrier', nx: 0.25, pathKind: 'default' },
		{ kind: 'carrier', nx: 0.75, pathKind: 'default' }
	],
	// Sector 5: Ion Storm Gauntlet
	'4:0': [
		...vWedge('interceptor', 7),
		...diveLine('dart', 4),
		...pincerPair('sentinel', 2),
		...pincerPair('sniper', 2)
	],
	'4:1': [
		...sineRibbon('gunship', 5, 0.18),
		...pincerPair('minelayer', 2),
		{ kind: 'carrier', nx: 0.28, pathKind: 'default' },
		{ kind: 'carrier', nx: 0.72, pathKind: 'default' },
		...diveLine('swarmer', 8)
	],
	'4:2': [
		...pincerPair('interceptor', 4),
		...pincerPair('sentinel', 2),
		...pincerPair('gunship', 2),
		...pincerPair('sniper', 2),
		{ kind: 'carrier', nx: 0.5, pathKind: 'default' }
	],
	// Sector 6: Singularity Nexus
	'5:0': [
		...vWedge('interceptor', 7),
		...diveLine('dart', 5),
		...pincerPair('sentinel', 2),
		...pincerPair('sniper', 2),
		{ kind: 'carrier', nx: 0.5, pathKind: 'default' }
	],
	'5:1': [
		...diveLine('swarmer', 8),
		...pincerPair('minelayer', 2),
		...pincerPair('gunship', 3),
		...pincerPair('sniper', 2),
		{ kind: 'carrier', nx: 0.3, pathKind: 'default' },
		{ kind: 'carrier', nx: 0.7, pathKind: 'default' }
	]
};

/**
 * Returns a hand-authored deterministic WaveSpawnEntry queue (reversed for pop()) for Sectors 1-6,
 * or null when Endless / unscripted sectors should fall back to procedural wave queues.
 */
export function buildScriptedWaveQueue(
	sectorIndex: number,
	waveIndex: number,
	diff: DifficultySpec
): WaveSpawnEntry[] | null {
	const script = CAMPAIGN_SCRIPTS[`${sectorIndex}:${waveIndex}`];
	if (!script || script.length === 0) return null;
	const margin = 60;
	const usableW = NEBULA_WORLD_W - margin * 2;
	const entries: WaveSpawnEntry[] = [];
	const extraRounds = Math.min(
		10,
		Math.max(0, waveIndex) * 3 + (diff.id === 'nightmare' ? 4 : diff.id === 'ace' ? 2 : 0)
	);
	for (let i = 0; i < script.length; i += 1) {
		const beat = script[i];
		const clampedNx = Math.max(0.06, Math.min(0.94, beat.nx));
		entries.push({
			kind: beat.kind,
			x: margin + clampedNx * usableW,
			pathKind: beat.pathKind
		});
	}
	for (let r = 0; r < extraRounds; r += 1) {
		const beat = script[r % script.length];
		const clampedNx = Math.max(0.06, Math.min(0.94, 1 - beat.nx));
		entries.push({
			kind: beat.kind,
			x: margin + clampedNx * usableW,
			pathKind: beat.pathKind
		});
	}
	entries.reverse();
	return entries;
}
