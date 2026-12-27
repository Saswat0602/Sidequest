import { spawnBoss, spawnEnemy } from '#lib/games/nebula-dash/game/enemies.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_W,
	type DifficultySpec,
	type EnemyKind,
	type EnemySlot,
	type SectorSpec
} from '#lib/games/nebula-dash/game/types.js';
import type { WaveSpawnEntry } from '#lib/games/nebula-dash/game/waves.js';
import type { EnemyPathKind } from '#lib/games/nebula-dash/game/wave-paths.js';

export const SPAWN_TELEGRAPH_CAP = 12;
export const SPAWN_TELEGRAPH_DURATION = 0.45;
export const WAVE_BREATHING_ROOM_SEC = 2.0;

export interface SpawnTelegraph {
	active: boolean;
	kind: EnemyKind;
	x: number;
	pathKind: EnemyPathKind;
	waveIndex: number;
	remaining: number;
	duration: number;
}

export function createSpawnTelegraphPool(): SpawnTelegraph[] {
	const out: SpawnTelegraph[] = [];
	for (let i = 0; i < SPAWN_TELEGRAPH_CAP; i += 1) {
		out.push({
			active: false,
			kind: 'scout',
			x: NEBULA_WORLD_W * 0.5,
			pathKind: 'default',
			waveIndex: 0,
			remaining: 0,
			duration: 0.45
		});
	}
	return out;
}

export function clearSpawnTelegraphs(pool: SpawnTelegraph[]): void {
	for (let i = 0; i < pool.length; i += 1) pool[i].active = false;
}

export function needsSpawnTelegraph(kind: EnemyKind): boolean {
	return kind === 'sniper' || kind === 'gunship' || kind === 'carrier';
}

export function queueSpawnTelegraph(
	pool: SpawnTelegraph[],
	kind: EnemyKind,
	x: number,
	pathKind: EnemyPathKind = 'default',
	waveIndex = 0
): boolean {
	for (let i = 0; i < pool.length; i += 1) {
		const slot = pool[i];
		if (!slot.active) {
			slot.active = true;
			slot.kind = kind;
			slot.x = Math.max(40, Math.min(NEBULA_WORLD_W - 40, x));
			slot.pathKind = pathKind;
			slot.waveIndex = waveIndex;
			slot.remaining = SPAWN_TELEGRAPH_DURATION;
			slot.duration = SPAWN_TELEGRAPH_DURATION;
			return true;
		}
	}
	return false;
}

export function stepSpawnTelegraphs(
	pool: SpawnTelegraph[],
	pools: NebulaPools,
	effDt: number,
	sectorIndex: number,
	diff: DifficultySpec,
	rng: () => number,
	allocUid: () => number
): void {
	for (let i = 0; i < pool.length; i += 1) {
		const slot = pool[i];
		if (!slot.active) continue;
		slot.remaining -= effDt;
		if (slot.remaining <= 0) {
			slot.active = false;
			const spawned = spawnEnemy(
				pools,
				allocUid(),
				slot.kind,
				slot.x,
				-46,
				sectorIndex,
				diff,
				rng,
				slot.waveIndex
			);
			if (spawned) spawned.pathKind = slot.pathKind;
		}
	}
}

export function countActiveTelegraphs(pool: SpawnTelegraph[]): number {
	let n = 0;
	for (let i = 0; i < pool.length; i += 1) {
		if (pool[i].active) n += 1;
	}
	return n;
}

export function computeDailyChallengeSeed(now: Date = new Date()): number {
	const key = now.getUTCFullYear() * 10_000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
	return (Math.imul(key, 0x9e3779b1) ^ 0x4f1bbcdc) >>> 0;
}

export function formatDailyLabel(now: Date = new Date()): string {
	const y = now.getUTCFullYear();
	const m = String(now.getUTCMonth() + 1).padStart(2, '0');
	const d = String(now.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function spawnNextFromQueue(
	next: WaveSpawnEntry,
	formation: SectorSpec['waves'][number]['formation'],
	telegraphs: SpawnTelegraph[],
	pools: NebulaPools,
	sectorIndex: number,
	diff: DifficultySpec,
	rng: () => number,
	allocUid: () => number,
	waveIndex = 0
): void {
	const pathKind = next.pathKind ?? 'default';
	if (needsSpawnTelegraph(next.kind) || formation === 'pincer') {
		if (queueSpawnTelegraph(telegraphs, next.kind, next.x, pathKind, waveIndex)) return;
	}
	const spawned = spawnEnemy(
		pools,
		allocUid(),
		next.kind,
		next.x,
		-46,
		sectorIndex,
		diff,
		rng,
		waveIndex
	);
	if (spawned) spawned.pathKind = pathKind;
}

export function spawnSectorBoss(
	pools: NebulaPools,
	sector: SectorSpec,
	sectorIndex: number,
	diff: DifficultySpec,
	ev: NebulaFrameEvents,
	allocUid: () => number
): EnemySlot | null {
	if (!sector.boss) return null;
	return spawnBoss(pools, allocUid(), sector.boss, sectorIndex, diff, ev);
}

export interface WaveClearDecision {
	readonly action: 'wait' | 'next-wave' | 'boss-warning' | 'spawn-boss' | 'sector-done';
	readonly nextDelay: number;
}

export function evaluateWaveClear(
	waveClearDelay: number,
	dt: number,
	waveIndex: number,
	waveCount: number,
	hasBoss: boolean,
	bossSpawned: boolean,
	bossWarningIssued: boolean
): WaveClearDecision {
	const nextDelay = waveClearDelay + dt;
	if (waveIndex + 1 < waveCount) {
		return nextDelay >= WAVE_BREATHING_ROOM_SEC
			? { action: 'next-wave', nextDelay: 0 }
			: { action: 'wait', nextDelay };
	}
	if (hasBoss && !bossSpawned) {
		if (!bossWarningIssued) return { action: 'boss-warning', nextDelay };
		return nextDelay >= 1.65
			? { action: 'spawn-boss', nextDelay: 0 }
			: { action: 'wait', nextDelay };
	}
	return nextDelay >= 1.45
		? { action: 'sector-done', nextDelay: 0 }
		: { action: 'wait', nextDelay };
}
