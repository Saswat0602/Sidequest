import {
	TORQUE_COIN_VALUES,
	TORQUE_FUEL_CAN_INTERVAL_METERS,
	TORQUE_MAGNET_RADIUS_PX,
	TORQUE_PIXELS_PER_METER
} from '#lib/games/torque-trials/game/constants.js';
import { createSeededRng } from '#lib/games/torque-trials/game/terrain-gen.js';
import { getTerrainFloorY } from '#lib/games/torque-trials/game/terrain.js';
import type {
	RuntimePickup,
	TerrainPoint,
	TorqueCoinKind,
	TorquePickupDef,
	TorquePickupKind,
	TorquePowerupKind
} from '#lib/games/torque-trials/game/types.js';

export const PICKUP_COLLECT_RADIUS_PX = 54;
export const PICKUP_WHEEL_RADIUS_PAD_PX = 24;
export const FUEL_COLLECT_RADIUS_PX = 62;
export const POWERUP_ORDER: readonly TorquePowerupKind[] = [
	'turbo',
	'magnet',
	'shield',
	'eco_fuel'
];

export function isCoinKind(kind: TorquePickupKind): kind is TorqueCoinKind {
	return kind === 'coin_5' || kind === 'coin_25' || kind === 'coin_100' || kind === 'coin_500';
}

export function isPowerupKind(kind: TorquePickupKind): kind is TorquePowerupKind {
	return kind === 'turbo' || kind === 'magnet' || kind === 'shield' || kind === 'eco_fuel';
}

export function getCoinValue(kind: TorqueCoinKind): number {
	return TORQUE_COIN_VALUES[kind];
}

export const CHEST_WOOD_COINS = 350;
export const CHEST_WOOD_GEMS = 3;
export const CHEST_GOLD_COINS = 1_200;
export const CHEST_GOLD_GEMS = 10;

export interface PickupCollectResult {
	coinsGained: number;
	coinsCount: number;
	gemsGained: number;
	chestOpened: 'wood' | 'gold' | null;
	fuelRefilled: boolean;
	powerupPicked: TorquePowerupKind | null;
	lastPickupX: number;
	lastPickupY: number;
	lastCoinValue: number;
}

export function resetPickupCollectResult(out: PickupCollectResult): void {
	out.coinsGained = 0;
	out.coinsCount = 0;
	out.gemsGained = 0;
	out.chestOpened = null;
	out.fuelRefilled = false;
	out.powerupPicked = null;
	out.lastPickupX = 0;
	out.lastPickupY = 0;
	out.lastCoinValue = 0;
}

export function toRuntimePickup(def: TorquePickupDef): RuntimePickup {
	return {
		kind: def.kind,
		x: def.x,
		y: def.y,
		baseX: def.x,
		baseY: def.y,
		collected: false,
		magnetized: false
	};
}

function chooseCoinKind(meters: number, idx: number, inArc: boolean): TorqueCoinKind {
	if (inArc && idx === 2 && meters >= 180) return meters >= 500 ? 'coin_500' : 'coin_100';
	if (meters >= 650 && idx % 4 === 0) return 'coin_100';
	if (meters >= 160 && idx % 3 === 0) return 'coin_25';
	return 'coin_5';
}

function appendCoinArc(
	out: TorquePickupDef[],
	terrain: readonly TerrainPoint[],
	startX: number,
	count: number,
	spacing: number,
	arcLift: number
): void {
	for (let i = 0; i < count; i += 1) {
		const px = startX + i * spacing;
		const floorY = getTerrainFloorY(terrain, px);
		const t = count > 1 ? i / (count - 1) : 0.5;
		const lift = arcLift > 0 ? Math.sin(t * Math.PI) * arcLift : 0;
		const meters = px / TORQUE_PIXELS_PER_METER;
		out.push({
			kind: chooseCoinKind(meters, i, arcLift > 0),
			x: px,
			y: floorY - 30 - lift
		});
	}
}

export function generatePickupsForRange(
	seed: number,
	terrain: readonly TerrainPoint[],
	startX: number,
	endX: number,
	fuelIntervalMeters: number = TORQUE_FUEL_CAN_INTERVAL_METERS,
	nextFuelXInit?: number
): { readonly pickups: TorquePickupDef[]; readonly nextFuelX: number } {
	const rng = createSeededRng(seed);
	const out: TorquePickupDef[] = [];
	const fuelIntervalPx = Math.max(1_600, Math.round(fuelIntervalMeters * TORQUE_PIXELS_PER_METER));
	let nextFuelX = nextFuelXInit ?? startX + Math.round(fuelIntervalPx * 0.85);
	let x = startX + 260;
	let powerupIdx = Math.floor(rng() * POWERUP_ORDER.length);
	let nextPowerupX = startX + 1_350 + Math.round(rng() * 850);

	while (x < endX - 240) {
		// Guaranteed reachable Fuel Can before tank empties
		if (x >= nextFuelX) {
			const floorY = getTerrainFloorY(terrain, x);
			out.push({ kind: 'fuel_can', x, y: floorY - 34 });
			nextFuelX = x + fuelIntervalPx;
			x += 180;
			continue;
		}

		// Rare Gems & Wood/Gold Treasure Chests at rewarding distance bands
		const curMeters = (x - startX) / TORQUE_PIXELS_PER_METER;
		if (curMeters > 260 && rng() < 0.045) {
			const floorY = getTerrainFloorY(terrain, x);
			const kind: TorquePickupKind =
				curMeters > 720 && rng() < 0.28 ? 'chest_gold' : rng() < 0.42 ? 'chest_wood' : 'gem';
			out.push({ kind, x, y: floorY - (kind === 'gem' ? 52 : 34) });
			x += 220;
			continue;
		}

		// Non-overlapping powerup placed slightly higher for rewarding line choice
		if (x >= nextPowerupX && Math.abs(x - nextFuelX) > 220) {
			const floorY = getTerrainFloorY(terrain, x);
			const kind = POWERUP_ORDER[powerupIdx % POWERUP_ORDER.length];
			powerupIdx += 1;
			out.push({ kind, x, y: floorY - 56 });
			nextPowerupX = x + 3_200 + Math.round(rng() * 1_600);
			x += 160;
			continue;
		}

		// Coin strings hugging rolling hills or soaring jump arcs
		const isArc = rng() < 0.34;
		const count = isArc ? 5 : 4 + Math.floor(rng() * 3);
		const spacing = isArc ? 56 : 52;
		const arcLift = isArc ? 62 + rng() * 28 : 0;
		// Stop before overlapping the next Fuel Can
		if (x + count * spacing < nextFuelX - 100) {
			appendCoinArc(out, terrain, x, count, spacing, arcLift);
			x += count * spacing + 220 + rng() * 240;
		} else {
			x = nextFuelX;
		}
	}

	// Ensure at least one final Fuel Can if range ends near the interval edge
	if (nextFuelX <= endX - 160) {
		const floorY = getTerrainFloorY(terrain, nextFuelX);
		out.push({ kind: 'fuel_can', x: nextFuelX, y: floorY - 34 });
		nextFuelX += fuelIntervalPx;
	}

	return { pickups: out, nextFuelX };
}

export interface PickupHitBody {
	readonly cx: number;
	readonly cy: number;
	readonly prevX?: number;
	readonly prevY?: number;
	readonly rearX?: number;
	readonly rearY?: number;
	readonly frontX?: number;
	readonly frontY?: number;
	readonly rearRadius?: number;
	readonly frontRadius?: number;
}

function pointWithin(px: number, py: number, ax: number, ay: number, r: number): boolean {
	const dx = ax - px;
	const dy = ay - py;
	return dx * dx + dy * dy <= r * r;
}

function hitPickupBody(
	px: number,
	py: number,
	body: PickupHitBody,
	bodyR: number,
	wheelPad: number
): boolean {
	if (pointWithin(px, py, body.cx, body.cy, bodyR)) return true;
	if (
		body.prevX !== undefined &&
		body.prevY !== undefined &&
		pointWithin(px, py, (body.prevX + body.cx) * 0.5, (body.prevY + body.cy) * 0.5, bodyR)
	) {
		return true;
	}
	if (body.rearX !== undefined && body.rearY !== undefined) {
		if (pointWithin(px, py, body.rearX, body.rearY, (body.rearRadius ?? 24) + wheelPad)) {
			return true;
		}
	}
	if (body.frontX !== undefined && body.frontY !== undefined) {
		if (pointWithin(px, py, body.frontX, body.frontY, (body.frontRadius ?? 24) + wheelPad)) {
			return true;
		}
	}
	return false;
}

/**
 * Zero-allocation multi-point swept pickup collection + Coin Magnet attraction step.
 * Tests chassis center, swept mid-point, rear wheel hub, and front wheel hub so tall
 * suspension rigs (Crawler, Monster, Tractor) never drive right over ground coins.
 * Magnet deliberately ignores Fuel Cans so fuel risk/reward stays authentic.
 */
export function stepPickups(
	pickups: RuntimePickup[],
	cx: number,
	cy: number,
	magnetActive: boolean,
	dt: number,
	out: PickupCollectResult,
	body?: PickupHitBody
): void {
	resetPickupCollectResult(out);
	const magnetR2 = TORQUE_MAGNET_RADIUS_PX * TORQUE_MAGNET_RADIUS_PX;
	const pullRate = 1 - Math.exp(-11 * dt);
	const hitBody: PickupHitBody = body ?? { cx, cy };

	for (let i = 0; i < pickups.length; i += 1) {
		const pk = pickups[i];
		if (pk.collected) continue;
		const dx = cx - pk.x;
		const dy = cy - pk.y;
		// Fast coarse X reject for long courses
		if (dx > TORQUE_MAGNET_RADIUS_PX || dx < -TORQUE_MAGNET_RADIUS_PX) continue;
		const d2 = dx * dx + dy * dy;

		const coin = isCoinKind(pk.kind);
		if (coin && magnetActive && (pk.magnetized || d2 <= magnetR2)) {
			pk.magnetized = true;
			pk.x += dx * pullRate;
			pk.y += dy * pullRate;
		}

		const isRefill = pk.kind === 'fuel_can' || pk.kind === 'battery';
		const collectR = isRefill ? FUEL_COLLECT_RADIUS_PX : PICKUP_COLLECT_RADIUS_PX;
		const wheelPad = isRefill ? PICKUP_WHEEL_RADIUS_PAD_PX + 6 : PICKUP_WHEEL_RADIUS_PAD_PX;
		if (hitPickupBody(pk.x, pk.y, hitBody, collectR, wheelPad)) {
			pk.collected = true;
			out.lastPickupX = pk.x;
			out.lastPickupY = pk.y;
			if (coin) {
				const v = TORQUE_COIN_VALUES[pk.kind];
				out.coinsGained += v;
				out.coinsCount += 1;
				out.lastCoinValue = v;
			} else if (pk.kind === 'gem') {
				out.gemsGained += 1;
			} else if (pk.kind === 'chest_wood') {
				out.coinsGained += CHEST_WOOD_COINS;
				out.gemsGained += CHEST_WOOD_GEMS;
				out.chestOpened = 'wood';
			} else if (pk.kind === 'chest_gold') {
				out.coinsGained += CHEST_GOLD_COINS;
				out.gemsGained += CHEST_GOLD_GEMS;
				out.chestOpened = 'gold';
			} else if (isRefill) {
				out.fuelRefilled = true;
			} else {
				out.powerupPicked = pk.kind;
			}
		}
	}
}

/** Validates max gap between consecutive Fuel Cans across a stage (in meters). */
export function computeMaxFuelGapMeters(
	pickups: readonly TorquePickupDef[],
	startX: number,
	endX: number
): number {
	let prev = startX;
	let maxGap = 0;
	for (let i = 0; i < pickups.length; i += 1) {
		const p = pickups[i];
		if (p.kind !== 'fuel_can') continue;
		if (p.x - prev > maxGap) maxGap = p.x - prev;
		prev = p.x;
	}
	if (endX - prev > maxGap) maxGap = endX - prev;
	return maxGap / TORQUE_PIXELS_PER_METER;
}
