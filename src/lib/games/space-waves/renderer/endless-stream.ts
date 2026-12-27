import { EndlessGenerator } from '#lib/games/space-waves/game/endless-generator.js';
import type { EndlessChunkDef, ObstacleDef } from '#lib/games/space-waves/game/types.js';
import type { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import type { SpaceWavesPixiScene } from '#lib/games/space-waves/renderer/pixi-scene.js';
import { getWorldTheme } from '#lib/games/space-waves/renderer/theme-palettes.js';

/**
 * Owns live Endless chunk generation, scratch obstacle flattening, and
 * syncing streamed chunks to both the 240 Hz simulation and PixiJS scene.
 */
export class EndlessStreamController {
	private readonly generator: EndlessGenerator;
	private readonly obstacleScratch: ObstacleDef[] = [];

	constructor(chunks: readonly EndlessChunkDef[], seed = 0x2468ace1) {
		this.generator = new EndlessGenerator(chunks, seed);
	}

	public reset(seed: number, startX = 14): void {
		this.generator.reset(seed, startX);
	}

	public sync(
		sim: WaveSimulation,
		scene: SpaceWavesPixiScene | null,
		worldId: string,
		collectedDiamondIds: ReadonlySet<string>,
		overridePaletteId?: string
	): void {
		const camX = scene?.getCameraLeftX() ?? Math.max(0, sim.currX - 6);
		if (!this.generator.update(camX)) return;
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
			getWorldTheme(worldId, overridePaletteId),
			Number.isFinite(minX) ? minX : 0,
			Number.isFinite(maxX) ? maxX : 80,
			collectedDiamondIds
		);
	}
}
