import { TORQUE_PIXELS_PER_METER } from '#lib/games/torque-trials/game/constants.js';
import { getRigAnchor } from '#lib/games/torque-trials/game/rig-anchors.js';
import type { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { getTerrainFloorY } from '#lib/games/torque-trials/game/terrain.js';
import type { TorqueBiomeId, TorquePickupKind } from '#lib/games/torque-trials/game/types.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';
import type { BiomePalette } from '#lib/games/torque-trials/renderer/torque-biomes.js';

function pickupSpriteKey(kind: TorquePickupKind, isEvRig: boolean): TorqueSpriteKey {
	if (kind === 'coin_5') return 'coin_5';
	if (kind === 'coin_25') return 'coin_25';
	if (kind === 'coin_100') return 'coin_100';
	if (kind === 'coin_500') return 'coin_500';
	if (kind === 'gem') return 'pickup_gem';
	if (kind === 'chest_wood') return 'pickup_chest_wood';
	if (kind === 'chest_gold') return 'pickup_chest_gold';
	if (kind === 'battery') return 'pickup_battery';
	if (kind === 'fuel_can') return isEvRig ? 'pickup_battery' : 'pickup_fuel';
	if (kind === 'turbo') return 'pu_turbo';
	if (kind === 'magnet') return 'pu_magnet';
	if (kind === 'shield') return 'powerup_shield';
	return 'powerup_eco_fuel';
}

function scenerySpriteForBiome(biome: TorqueBiomeId, idx: number): TorqueSpriteKey | null {
	if (biome === 'countryside' || biome === 'timber_gorge' || biome === 'forest') {
		return idx % 3 === 0
			? biome === 'forest'
				? 'prop_boulder'
				: 'prop_windmill'
			: 'prop_pine_tree';
	}
	if (biome === 'highway') return idx % 2 === 0 ? 'prop_street_lamp' : 'prop_traffic_cone';
	if (biome === 'arctic_ice') return idx % 2 === 0 ? 'prop_snowman' : 'prop_pine_tree';
	if (biome === 'desert_dunes') return idx % 3 === 0 ? 'prop_pyramid' : 'prop_cactus';
	if (biome === 'canyon') return idx % 2 === 0 ? 'prop_cactus' : 'prop_boulder';
	if (biome === 'moon_low_g' || biome === 'mars') {
		return idx % 2 === 0 ? 'prop_lunar_flag' : 'prop_boulder';
	}
	if (biome === 'mudflat_ridge') return idx % 2 === 0 ? 'prop_boulder' : 'prop_pine_tree';
	if (biome === 'quarry_volcano' || biome === 'cave_low_ceiling') return 'prop_boulder';
	return null;
}

export function drawWorldTerrain(
	ctx: CanvasRenderingContext2D,
	sim: TorqueTrialsSimulation,
	pal: BiomePalette,
	viewLeft: number,
	viewRight: number
): void {
	const pts = sim.activeTerrain;
	if (pts.length < 2) return;
	ctx.beginPath();
	let started = false;
	let lastX = pts[pts.length - 1].x;
	for (let i = 0; i < pts.length; i += 1) {
		const p = pts[i];
		const nextX = i + 1 < pts.length ? pts[i + 1].x : p.x + 900;
		const prevX = i > 0 ? pts[i - 1].x : p.x - 900;
		if (nextX < viewLeft || prevX > viewRight) continue;
		if (!started) {
			ctx.moveTo(p.x - 400, 1200);
			ctx.lineTo(p.x - 400, p.y);
			started = true;
		}
		ctx.lineTo(p.x, p.y);
		lastX = p.x;
	}
	if (!started) return;
	const lastPt = pts[pts.length - 1];
	if (lastX >= lastPt.x) ctx.lineTo(lastX + 900, lastPt.y);
	ctx.lineTo(lastX + 900, 1200);
	ctx.closePath();
	ctx.fillStyle = pal.groundFill;
	ctx.fill();

	ctx.beginPath();
	started = false;
	for (let i = 0; i < pts.length; i += 1) {
		const p = pts[i];
		const nextX = i + 1 < pts.length ? pts[i + 1].x : p.x + 900;
		const prevX = i > 0 ? pts[i - 1].x : p.x - 900;
		if (nextX < viewLeft || prevX > viewRight) continue;
		if (!started) {
			ctx.moveTo(p.x - (i === 0 ? 400 : 0), p.y);
			started = true;
		} else {
			ctx.lineTo(p.x, p.y);
		}
	}
	if (lastX >= lastPt.x) ctx.lineTo(lastX + 900, lastPt.y);
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.strokeStyle = pal.groundDeep;
	ctx.lineWidth = 14;
	ctx.stroke();
	ctx.strokeStyle = pal.topBand;
	ctx.lineWidth = 9;
	ctx.stroke();
}

export function drawBiomeScenery(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	viewLeft: number,
	viewRight: number
): void {
	const spacing = 420;
	const firstIdx = Math.max(1, Math.floor(viewLeft / spacing));
	const lastIdx = Math.ceil(viewRight / spacing);
	ctx.save();
	ctx.globalAlpha = 0.78;
	for (let idx = firstIdx; idx <= lastIdx; idx += 1) {
		if ((idx * 17) % 5 === 0) continue;
		const key = scenerySpriteForBiome(sim.activeBiome, idx);
		if (!key) continue;
		const x = idx * spacing + ((idx * 73) % 140) - 70;
		const y = getTerrainFloorY(sim.activeTerrain, x);
		const sz =
			key === 'prop_pyramid'
				? 112
				: key === 'prop_windmill'
					? 92
					: key === 'prop_boulder'
						? 48
						: 68;
		ctx.drawImage(sprites.bitmaps[key], x - sz * 0.5, y - sz + 6, sz, sz);
	}
	ctx.restore();
}

export function drawDistanceSigns(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	pal: BiomePalette,
	night: boolean,
	viewLeft: number,
	viewRight: number
): void {
	const stepPx = 100 * TORQUE_PIXELS_PER_METER;
	const firstIdx = Math.max(1, Math.floor((viewLeft - sim.stage.spawn[0]) / stepPx));
	const lastIdx = Math.ceil((viewRight - sim.stage.spawn[0]) / stepPx);
	ctx.font = '800 13px system-ui, sans-serif';
	ctx.textAlign = 'center';
	for (let idx = firstIdx; idx <= lastIdx; idx += 1) {
		const x = sim.stage.spawn[0] + idx * stepPx;
		if (sim.mode === 'campaign' && x >= sim.stage.finishX - 100) continue;
		const y = getTerrainFloorY(sim.activeTerrain, x);
		const meters = idx * 100;
		if (meters % 1000 === 0) {
			ctx.drawImage(sprites.bitmaps.sign_milestone_1000m, x - 34, y - 80, 68, 82);
			continue;
		}
		if (meters % 500 === 0) {
			ctx.drawImage(sprites.bitmaps.sign_milestone_500m, x - 32, y - 78, 64, 80);
			continue;
		}
		ctx.fillStyle = pal.groundDeep;
		ctx.fillRect(x - 2, y - 48, 4, 48);
		ctx.fillStyle = night ? '#1a1a18' : '#fafaf7';
		ctx.fillRect(x - 24, y - 68, 48, 22);
		ctx.strokeStyle = pal.accentHex;
		ctx.lineWidth = 2;
		ctx.strokeRect(x - 24, y - 68, 48, 22);
		ctx.fillStyle = night ? '#f4f4f1' : '#141413';
		ctx.fillText(`${meters}m`, x, y - 52);
	}
}

export function drawWorldProps(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	viewLeft: number,
	viewRight: number
): void {
	for (let i = 0; i < sim.props.length; i += 1) {
		const pr = sim.props[i];
		if (!pr.active || pr.x + 140 < viewLeft || pr.x - 140 > viewRight) continue;
		if (pr.type === 'ramp') {
			const w = 136 * pr.scale;
			const h = 48 * pr.scale;
			const rightFloor = getTerrainFloorY(sim.activeTerrain, pr.x + w * 0.36);
			const leftFloor = getTerrainFloorY(sim.activeTerrain, pr.x - w * 0.42);
			const baseSupport = Math.max(rightFloor, leftFloor, pr.y);
			if (baseSupport > pr.y - 2) {
				ctx.fillStyle = '#451a03';
				ctx.fillRect(pr.x + w * 0.14, pr.y - 8, 10, baseSupport - pr.y + 18);
				ctx.fillRect(pr.x + w * 0.36, pr.y - 28, 12, baseSupport - pr.y + 38);
			}
			ctx.drawImage(sprites.bitmaps.prop_wooden_ramp, pr.x - w * 0.5, pr.y - h + 4, w, h);
		} else if (pr.type === 'boost_pad') {
			const yL = getTerrainFloorY(sim.activeTerrain, pr.x - 42);
			const yR = getTerrainFloorY(sim.activeTerrain, pr.x + 42);
			const padAngle = Math.atan2(yR - yL, 84);
			ctx.save();
			ctx.translate(pr.x, (yL + yR) * 0.5 - 3);
			ctx.rotate(padAngle);
			ctx.drawImage(sprites.bitmaps.prop_boost_pad, -52, -7, 104, 14);
			ctx.restore();
		} else if (pr.type === 'mud') {
			ctx.drawImage(sprites.bitmaps.prop_mud_patch, pr.x - 110, pr.y - 10, 220, 20);
		} else if (pr.type === 'ice') {
			ctx.drawImage(sprites.bitmaps.prop_ice_strip, pr.x - 110, pr.y - 8, 220, 16);
		} else if (pr.type === 'oil') {
			ctx.drawImage(sprites.bitmaps.prop_oil_slick, pr.x - 64, pr.y - 10, 128, 20);
		} else if (pr.type === 'lava') {
			ctx.drawImage(sprites.bitmaps.prop_lava_pit, pr.x - 76, pr.y - 12, 152, 26);
		} else if (pr.type === 'crate') {
			ctx.drawImage(sprites.bitmaps.prop_crate_wood, pr.x - 24, pr.y - 24, 48, 48);
		} else if (pr.type === 'barrel') {
			ctx.drawImage(sprites.bitmaps.prop_barrel_explosive, pr.x - 20, pr.y - 26, 40, 52);
		} else if (pr.type === 'checkpoint') {
			ctx.globalAlpha = pr.triggered ? 1 : 0.65;
			ctx.drawImage(sprites.bitmaps.gate_checkpoint, pr.x - 24, pr.y - 106, 48, 108);
			ctx.globalAlpha = 1;
		}
	}
}

export function drawWorldBridges(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	animTime: number,
	viewLeft: number,
	viewRight: number
): void {
	const plankImg = sprites.bitmaps.prop_bridge_plank;
	for (let i = 0; i < sim.planks.length; i += 1) {
		const p = sim.planks[i];
		if (p.x2 < viewLeft || p.x1 > viewRight || p.y > 900) continue;
		const pw = p.x2 - p.x1;
		ctx.save();
		ctx.translate((p.x1 + p.x2) * 0.5, p.y + 8);
		ctx.rotate(p.rot);
		if (!p.broken && p.loadTimer > 0) ctx.translate(Math.sin(animTime * 48) * 1.5, 0);
		ctx.drawImage(plankImg, -pw * 0.5, -10, pw, 22);
		ctx.restore();
	}
}

export function drawWorldSeesaws(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	viewLeft: number,
	viewRight: number
): void {
	const beamImg = sprites.bitmaps.seesaw_beam;
	const pivotImg = sprites.bitmaps.seesaw_pivot;
	for (let i = 0; i < sim.seesaws.length; i += 1) {
		const s = sim.seesaws[i];
		if (s.pivotX + s.halfLength < viewLeft || s.pivotX - s.halfLength > viewRight) continue;
		const groundY = getTerrainFloorY(sim.activeTerrain, s.pivotX);
		if (groundY > s.pivotY + 26) {
			ctx.fillStyle = '#1e242b';
			ctx.fillRect(s.pivotX - 18, s.pivotY + 24, 36, groundY - s.pivotY + 26);
			ctx.fillStyle = '#334155';
			ctx.fillRect(s.pivotX - 2, s.pivotY + 24, 4, groundY - s.pivotY + 26);
		}
		ctx.drawImage(pivotImg, s.pivotX - 24, s.pivotY - 10, 48, 52);
		ctx.save();
		ctx.translate(s.pivotX, s.pivotY);
		ctx.rotate(s.angle);
		ctx.drawImage(beamImg, -s.halfLength, -12, s.halfLength * 2, 24);
		ctx.restore();
	}
}

export function drawWorldPickups(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	animTime: number,
	reducedMotion: boolean,
	viewLeft: number,
	viewRight: number
): void {
	const bob = reducedMotion ? 0 : Math.sin(animTime * 4.5) * 4;
	const rig = getRigAnchor(sim.vehicleId).rig;
	const isEvRig = rig === 'moonlander' || rig === 'hovercraft';
	for (let i = 0; i < sim.pickups.length; i += 1) {
		const pk = sim.pickups[i];
		if (pk.collected || pk.x + 60 < viewLeft || pk.x - 60 > viewRight) continue;
		const key = pickupSpriteKey(pk.kind, isEvRig);
		const isFuel = pk.kind === 'fuel_can' || pk.kind === 'battery';
		const isChest = pk.kind === 'chest_wood' || pk.kind === 'chest_gold';
		const isPowerup =
			pk.kind === 'turbo' || pk.kind === 'magnet' || pk.kind === 'shield' || pk.kind === 'eco_fuel';
		const sz = isChest
			? 48
			: isFuel
				? 42
				: isPowerup || pk.kind === 'gem'
					? 40
					: pk.kind === 'coin_500'
						? 36
						: 30;
		let drawY = pk.y + (pk.magnetized ? 0 : bob);
		// Lift coins slightly above inclined launch ramps so coins never sink inside timber decks
		if (!pk.magnetized) {
			for (let r = 0; r < sim.props.length; r += 1) {
				const pr = sim.props[r];
				if (!pr.active || pr.type !== 'ramp') continue;
				const halfW = 68 * pr.scale;
				if (pk.x >= pr.x - halfW && pk.x <= pr.x + halfW) {
					const t = (pk.x - (pr.x - halfW)) / (halfW * 2);
					const deckY = pr.y - t * 44 * pr.scale;
					if (drawY > deckY - 26) drawY = deckY - 26;
					break;
				}
			}
		}
		if (isFuel || isPowerup) {
			ctx.beginPath();
			ctx.arc(pk.x, drawY, sz * 0.62, 0, Math.PI * 2);
			ctx.strokeStyle = isFuel ? 'rgba(185,43,39,0.5)' : 'rgba(232,203,128,0.48)';
			ctx.lineWidth = 2;
			ctx.stroke();
		}
		ctx.drawImage(sprites.bitmaps[key], pk.x - sz * 0.5, drawY - sz * 0.5, sz, sz);
	}
}

export function drawBestAndFinishFlags(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	viewLeft: number,
	viewRight: number
): void {
	if (sim.mode === 'endless' && sim.bestDistanceTarget > 0) {
		const bx = sim.stage.spawn[0] + sim.bestDistanceTarget * TORQUE_PIXELS_PER_METER;
		if (bx >= viewLeft && bx <= viewRight) {
			const by = getTerrainFloorY(sim.activeTerrain, bx);
			ctx.drawImage(sprites.bitmaps.sign_best, bx - 28, by - 78, 56, 80);
		}
	}
	if (sim.mode === 'campaign' && sim.stage.finishX >= viewLeft && sim.stage.finishX <= viewRight) {
		const fy = getTerrainFloorY(sim.activeTerrain, sim.stage.finishX);
		ctx.drawImage(sprites.bitmaps.gate_finish_flag, sim.stage.finishX - 28, fy - 144, 56, 148);
	}
}

export function drawCaveCeiling(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	pal: BiomePalette,
	viewLeft: number,
	viewRight: number
): void {
	const ceiling = sim.stage.ceiling;
	if (!ceiling || ceiling.length < 2) return;
	ctx.beginPath();
	let started = false;
	let lastX = 0;
	for (let i = 0; i < ceiling.length; i += 1) {
		const p = ceiling[i];
		const nextX = i + 1 < ceiling.length ? ceiling[i + 1].x : p.x + 200;
		const prevX = i > 0 ? ceiling[i - 1].x : p.x - 200;
		if (nextX < viewLeft || prevX > viewRight) continue;
		if (!started) {
			ctx.moveTo(p.x, -900);
			ctx.lineTo(p.x, p.y);
			started = true;
		} else {
			ctx.lineTo(p.x, p.y);
		}
		lastX = p.x;
	}
	if (!started) return;
	ctx.lineTo(lastX, -900);
	ctx.closePath();
	ctx.fillStyle = pal.groundDeep;
	ctx.fill();
	ctx.strokeStyle = pal.groundFill;
	ctx.lineWidth = 6;
	ctx.stroke();

	for (let i = 1; i < ceiling.length - 1; i += 2) {
		const p = ceiling[i];
		if (p.x + 40 < viewLeft || p.x - 40 > viewRight) continue;
		ctx.drawImage(sprites.bitmaps.prop_stalactite, p.x - 16, p.y - 8, 32, 42);
	}
}
