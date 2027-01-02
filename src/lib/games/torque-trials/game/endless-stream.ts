import { TORQUE_PIXELS_PER_METER } from '#lib/games/torque-trials/game/constants.js';
import { generatePickupsForRange, toRuntimePickup } from '#lib/games/torque-trials/game/pickups.js';
import {
	BIOME_PRESETS,
	computeFuelIntervalMeters,
	generateEndlessChunk,
	getEndlessBiomeAt
} from '#lib/games/torque-trials/game/terrain-gen.js';
import type {
	RuntimePickup,
	RuntimeProp,
	RuntimeSeesaw,
	TerrainPoint,
	TorqueBiomeId
} from '#lib/games/torque-trials/game/types.js';

export interface EndlessStreamState {
	seed: number;
	nextChunk: number;
	endX: number;
	endY: number;
	nextFuelX: number;
}

export function initEndlessStreamState(
	stageId: string,
	terrain: readonly TerrainPoint[]
): EndlessStreamState {
	const parsed = Number(stageId.replace('tt_endless_', ''));
	const endX = terrain.length > 0 ? terrain[terrain.length - 1].x : 4_800;
	const endY = terrain.length > 0 ? terrain[terrain.length - 1].y : 420;
	return {
		seed: Number.isFinite(parsed) && parsed > 0 ? parsed : 20261228,
		nextChunk: 4,
		endX,
		endY,
		nextFuelX: 140 + Math.round(88 * TORQUE_PIXELS_PER_METER * 3.85)
	};
}

export interface EndlessStepContext {
	readonly stream: EndlessStreamState;
	readonly chassisX: number;
	readonly maxMeters: number;
	readonly currentBiome: TorqueBiomeId;
	readonly terrain: TerrainPoint[];
	readonly seesaws: RuntimeSeesaw[];
	readonly props: RuntimeProp[];
	readonly pickups: RuntimePickup[];
}

export interface EndlessStepResult {
	readonly biomeChangedTo: TorqueBiomeId | null;
	readonly biomeLabel: string | null;
	readonly gravity: number | null;
	readonly fuelDrainFactor: number | null;
}

export function advanceEndlessStream(ctx: EndlessStepContext): EndlessStepResult {
	let biomeChangedTo: TorqueBiomeId | null = null;
	let biomeLabel: string | null = null;
	let gravity: number | null = null;
	let fuelDrainFactor: number | null = null;

	const nextBiome = getEndlessBiomeAt(ctx.maxMeters);
	if (nextBiome !== ctx.currentBiome) {
		const preset = BIOME_PRESETS[nextBiome];
		biomeChangedTo = nextBiome;
		biomeLabel = preset.label;
		gravity = preset.gravity;
		fuelDrainFactor = preset.fuelDrainFactor;
	}

	while (ctx.chassisX + 1_800 > ctx.stream.endX) {
		const chunk = generateEndlessChunk(
			ctx.stream.seed,
			ctx.stream.nextChunk,
			ctx.stream.endX,
			ctx.stream.endY
		);
		const prevLen = ctx.terrain.length;
		for (let i = 0; i < chunk.terrain.length; i += 1) ctx.terrain.push(chunk.terrain[i]);
		for (let i = 0; i < chunk.seesaws.length; i += 1) {
			const s = chunk.seesaws[i];
			ctx.seesaws.push({
				id: s.id,
				pivotX: s.pivotX,
				pivotY: s.pivotY,
				halfLength: s.halfLength,
				maxAngleRad: (s.maxAngleDeg * Math.PI) / 180,
				returnStiffness: s.returnStiffness,
				angle: 0,
				angVel: 0,
				hitStopCooldown: 0
			});
		}
		for (let i = 0; i < chunk.props.length; i += 1) {
			const pr = chunk.props[i];
			ctx.props.push({
				type: pr.type,
				x: pr.x,
				y: pr.y,
				angleRad: ((pr.angleDeg ?? 0) * Math.PI) / 180,
				scale: pr.scale ?? 1,
				active: true,
				triggered: false
			});
		}
		const range = generatePickupsForRange(
			(ctx.stream.seed + ctx.stream.nextChunk * 997) >>> 0,
			ctx.terrain.slice(Math.max(0, prevLen - 2)),
			ctx.stream.endX,
			chunk.endX,
			computeFuelIntervalMeters(ctx.maxMeters, 104),
			ctx.stream.nextFuelX
		);
		ctx.stream.nextFuelX = range.nextFuelX;
		for (let i = 0; i < range.pickups.length; i += 1) {
			ctx.pickups.push(toRuntimePickup(range.pickups[i]));
		}
		ctx.stream.endX = chunk.endX;
		ctx.stream.endY = chunk.endY;
		ctx.stream.nextChunk += 1;
	}

	pruneBehind(ctx, ctx.chassisX - 1_500);
	return { biomeChangedTo, biomeLabel, gravity, fuelDrainFactor };
}

function pruneBehind(ctx: EndlessStepContext, pruneX: number): void {
	if (ctx.terrain.length > 160 && ctx.terrain[0].x < pruneX) {
		let cut = 0;
		while (cut < ctx.terrain.length - 80 && ctx.terrain[cut + 1].x < pruneX) {
			cut += 1;
		}
		if (cut > 0) ctx.terrain.splice(0, cut);
	}
	if (ctx.pickups.length > 120) {
		let keep = 0;
		for (let i = 0; i < ctx.pickups.length; i += 1) {
			const pk = ctx.pickups[i];
			if (!pk.collected && pk.x >= pruneX) {
				ctx.pickups[keep] = pk;
				keep += 1;
			}
		}
		ctx.pickups.length = keep;
	}
	if (ctx.props.length > 24) {
		let keep = 0;
		for (let i = 0; i < ctx.props.length; i += 1) {
			if (ctx.props[i].x >= pruneX) {
				ctx.props[keep] = ctx.props[i];
				keep += 1;
			}
		}
		ctx.props.length = keep;
	}
	if (ctx.seesaws.length > 12) {
		let keep = 0;
		for (let i = 0; i < ctx.seesaws.length; i += 1) {
			if (ctx.seesaws[i].pivotX >= pruneX) {
				ctx.seesaws[keep] = ctx.seesaws[i];
				keep += 1;
			}
		}
		ctx.seesaws.length = keep;
	}
}
