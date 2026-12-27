import { EndlessGenerator } from '#lib/games/space-waves/game/endless-generator.js';
import type { EndlessChunkDef, ObstacleDef } from '#lib/games/space-waves/game/types.js';
import type { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import type { SpaceWavesPixiScene } from '#lib/games/space-waves/renderer/pixi-scene.js';
import { getWorldTheme } from '#lib/games/space-waves/renderer/theme-palettes.js';

export interface EndlessSyncEvent {
	readonly biomeId: string;
	readonly biomeChanged: boolean;
	readonly milestoneLabel: string | null;
}

const MILESTONES: readonly number[] = [100, 150, 300, 350, 600];

export function getEndlessBiomeId(meters: number): string {
	if (meters >= 600) return 'singularity';
	if (meters >= 350) return 'lava-core';
	if (meters >= 150) return 'neon-grid';
	return 'deep-space';
}

export function getEndlessBiomeLabel(biomeId: string): string {
	switch (biomeId) {
		case 'singularity':
			return 'Singularity';
		case 'lava-core':
			return 'Lava Core';
		case 'neon-grid':
			return 'Neon Grid';
		default:
			return 'Deep Space';
	}
}

export function getEndlessSpeedMultiplier(meters: number): number {
	return 1.0 + Math.min(0.25, Math.max(0, meters) / 2400);
}

/**
 * Owns live Endless chunk generation, scratch obstacle flattening,
 * distance biome transitions (`150m / 350m / 600m`), milestone notifications,
 * and gentle capped speed scaling (`1.0x -> 1.25x`).
 */
export class EndlessStreamController {
	private readonly generator: EndlessGenerator;
	private readonly obstacleScratch: ObstacleDef[] = [];
	private lastBiomeId = 'deep-space';
	private lastMilestoneM = 0;

	constructor(chunks: readonly EndlessChunkDef[], seed = 0x2468ace1) {
		this.generator = new EndlessGenerator(chunks, seed);
	}

	public reset(seed: number, startX = 14): void {
		this.generator.reset(seed, startX);
		this.lastBiomeId = 'deep-space';
		this.lastMilestoneM = 0;
	}

	public sync(
		sim: WaveSimulation,
		scene: SpaceWavesPixiScene | null,
		worldId: string,
		collectedDiamondIds: ReadonlySet<string>
	): EndlessSyncEvent {
		const meters = sim.getMeters();
		sim.setSpeedMultiplier(getEndlessSpeedMultiplier(meters));

		const biomeId = getEndlessBiomeId(meters);
		const biomeChanged = biomeId !== this.lastBiomeId;
		if (biomeChanged) {
			this.lastBiomeId = biomeId;
			scene?.previewPalette(getWorldTheme(worldId, biomeId));
		}

		let milestoneLabel: string | null = null;
		for (let i = 0; i < MILESTONES.length; i += 1) {
			const m = MILESTONES[i];
			if (meters >= m && this.lastMilestoneM < m) {
				this.lastMilestoneM = m;
				milestoneLabel =
					m === 150 || m === 350 || m === 600
						? `${m} m · ${getEndlessBiomeLabel(biomeId)}`
						: `${m} m reached!`;
			}
		}

		const camX = scene?.getCameraLeftX() ?? Math.max(0, sim.currX - 6);
		if (this.generator.update(camX)) {
			const active = this.generator.getActive();
			this.obstacleScratch.length = 0;
			let minX = Number.POSITIVE_INFINITY;
			let maxX = Number.NEGATIVE_INFINITY;
			for (let i = 0; i < active.length; i += 1) {
				const chunk = active[i];
				if (chunk.worldStartX < minX) minX = chunk.worldStartX;
				if (chunk.worldEndX > maxX) maxX = chunk.worldEndX;
				for (let j = 0; j < chunk.obstacles.length; j += 1) {
					this.obstacleScratch.push(chunk.obstacles[j]);
				}
			}
			sim.setEndlessObstacles(this.obstacleScratch, collectedDiamondIds);
			scene?.syncEndlessObstacles(
				this.obstacleScratch,
				getWorldTheme(worldId, biomeId),
				Number.isFinite(minX) ? minX : 0,
				Number.isFinite(maxX) ? maxX : 80,
				collectedDiamondIds
			);
		}

		return { biomeId, biomeChanged, milestoneLabel };
	}
}
