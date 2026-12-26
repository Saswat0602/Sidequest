import {
	NEBULA_WORLD_W,
	type DifficultySpec,
	type EnemyKind,
	type FormationKind,
	type WaveDefinition
} from '#lib/games/nebula-dash/game/types.js';
import { pickWavePathKind, type EnemyPathKind } from '#lib/games/nebula-dash/game/wave-paths.js';

export interface WaveSpawnEntry {
	readonly kind: EnemyKind;
	readonly x: number;
	readonly pathKind?: EnemyPathKind;
}

const ENEMY_KEYS: readonly EnemyKind[] = [
	'scout',
	'dart',
	'interceptor',
	'swarmer',
	'gunship',
	'sniper',
	'sentinel',
	'minelayer',
	'carrier'
];

export function computeFormationX(
	formation: FormationKind,
	index: number,
	total: number,
	rng: () => number
): number {
	const margin = 64;
	const usableW = NEBULA_WORLD_W - margin * 2;
	const t = total > 1 ? index / (total - 1) : 0.5;
	if (formation === 'line') {
		return margin + ((index * 137 + 40) % usableW);
	}
	if (formation === 'chevron') {
		const centerDist = Math.abs(t - 0.5) * 2;
		return margin + centerDist * usableW * 0.45 + (index % 2 === 0 ? 0.05 : 0.5) * usableW * 0.5;
	}
	if (formation === 'pincer') {
		return index % 2 === 0
			? margin + rng() * 0.24 * usableW
			: NEBULA_WORLD_W - margin - rng() * 0.24 * usableW;
	}
	if (formation === 'ring') {
		const angle = (index / Math.max(1, total)) * Math.PI * 2;
		return NEBULA_WORLD_W * 0.5 + Math.cos(angle) * usableW * 0.42;
	}
	return margin + ((index % 5) / 4) * usableW * 0.9 + rng() * (usableW * 0.08);
}

export function buildWaveQueue(
	waveDef: WaveDefinition,
	diff: DifficultySpec,
	rng: () => number
): WaveSpawnEntry[] {
	const rawKinds: EnemyKind[] = [];
	for (let k = 0; k < ENEMY_KEYS.length; k += 1) {
		const kind = ENEMY_KEYS[k];
		const baseCount = waveDef.counts[kind];
		if (!baseCount || baseCount <= 0) continue;
		const scaled = Math.max(1, Math.round(baseCount * diff.spawnMult));
		for (let i = 0; i < scaled; i += 1) rawKinds.push(kind);
	}
	for (let i = rawKinds.length - 1; i > 0; i -= 1) {
		const j = Math.floor(rng() * (i + 1));
		const tmp = rawKinds[i];
		rawKinds[i] = rawKinds[j];
		rawKinds[j] = tmp;
	}
	const out: WaveSpawnEntry[] = [];
	for (let i = 0; i < rawKinds.length; i += 1) {
		const kind = rawKinds[i];
		out.push({
			kind,
			x: computeFormationX(waveDef.formation, i, rawKinds.length, rng),
			pathKind: pickWavePathKind(waveDef.formation, kind)
		});
	}
	return out;
}
