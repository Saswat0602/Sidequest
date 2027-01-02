import { getRigAnchor } from '#lib/games/torque-trials/game/rig-anchors.js';
import type { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { getFrontWheelRadius, getRearWheelRadius } from '#lib/games/torque-trials/game/vehicles.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

const RIG_SCALE = 156 / 240;
const CHASSIS_X = -78;
const CHASSIS_Y = -42;
const CHASSIS_W = 156;
const CHASSIS_H = 78;

export interface VehicleDrawState {
	readonly gasActive: boolean;
	readonly rx: number;
	readonly ry: number;
	readonly rAngle: number;
	readonly rearWX: number;
	readonly rearWY: number;
	readonly rearRot: number;
	readonly frontWX: number;
	readonly frontWY: number;
	readonly frontRot: number;
	readonly animTime: number;
	readonly reducedMotion: boolean;
	readonly showGhost: boolean;
}

function drawStrut(
	ctx: CanvasRenderingContext2D,
	strutImg: HTMLCanvasElement,
	rx: number,
	ry: number,
	cos: number,
	sin: number,
	localAnchorX: number,
	localAnchorY: number,
	wx: number,
	wy: number
): void {
	const mx = rx + cos * localAnchorX - sin * localAnchorY;
	const my = ry + sin * localAnchorX + cos * localAnchorY;
	const dx = wx - mx;
	const dy = wy - my;
	ctx.save();
	ctx.translate(mx, my);
	ctx.rotate(Math.atan2(dy, dx) - Math.PI * 0.5);
	ctx.drawImage(strutImg, -8, -4, 16, Math.max(16, Math.hypot(dx, dy) + 6));
	ctx.restore();
}

export function drawGhostRig(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	playerX: number,
	playerY: number,
	showGhost: boolean
): void {
	if (!showGhost) return;
	const ghost = sim.ghostPlayback;
	if (!ghost || ghost.length < 3 || sim.phase !== 'playing') return;
	const idx = Math.min(Math.floor(sim.elapsedSec * 20), Math.floor(ghost.length / 3) - 1);
	if (idx < 0) return;
	const base = idx * 3;
	const gx = ghost[base];
	const gy = ghost[base + 1];
	const gAngle = ghost[base + 2];
	if (Math.hypot(gx - playerX, gy - playerY) < 120) return;

	const veh = sim.getVehicle();
	const anchor = getRigAnchor(sim.vehicleId);
	const ch = sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey];
	const wheelImg = sprites.bitmaps[veh.wheelSprite as TorqueSpriteKey];
	const rearR = getRearWheelRadius(veh);
	const frontR = getFrontWheelRadius(veh);
	const drop = veh.wheelMountY + veh.suspensionRestLength * 0.7;

	ctx.save();
	ctx.globalAlpha = 0.28;
	ctx.translate(gx, gy);
	ctx.rotate(gAngle);
	ctx.drawImage(ch, CHASSIS_X, CHASSIS_Y, CHASSIS_W, CHASSIS_H);
	if (!anchor.hideWheels) {
		ctx.drawImage(wheelImg, -veh.wheelBaseHalf - rearR, drop - rearR, rearR * 2, rearR * 2);
		ctx.drawImage(wheelImg, veh.wheelBaseHalf - frontR, drop - frontR, frontR * 2, frontR * 2);
	}
	ctx.restore();
	ctx.save();
	ctx.font = '800 10px system-ui, sans-serif';
	ctx.textAlign = 'center';
	ctx.globalAlpha = 0.65;
	ctx.fillStyle = '#e8cb80';
	ctx.fillText('PB', gx, gy - 50);
	ctx.restore();
}

export function drawPlayerRig(
	ctx: CanvasRenderingContext2D,
	sprites: BakedTorqueSprites,
	sim: TorqueTrialsSimulation,
	st: VehicleDrawState
): void {
	const c = sim.chassis;
	const veh = sim.getVehicle();
	const anchor = getRigAnchor(sim.vehicleId);
	const cos = Math.cos(st.rAngle);
	const sin = Math.sin(st.rAngle);
	const strutImg = sprites.bitmaps.suspension_spring;

	// Angled coilover struts driven strictly from exact rig-anchor spring mounts tucked inside wheel wells
	if (!anchor.hideWheels) {
		const rearMountX = CHASSIS_X + anchor.rearX * RIG_SCALE;
		const frontMountX = CHASSIS_X + anchor.frontX * RIG_SCALE;
		const mountY = CHASSIS_Y + (anchor.springY + 6) * RIG_SCALE;
		drawStrut(ctx, strutImg, st.rx, st.ry, cos, sin, rearMountX, mountY, st.rearWX, st.rearWY);
		drawStrut(ctx, strutImg, st.rx, st.ry, cos, sin, frontMountX, mountY, st.frontWX, st.frontWY);
	}

	ctx.save();
	ctx.translate(st.rx, st.ry);
	ctx.rotate(st.rAngle);

	// Rear thruster / exhaust flame positioned from rig anchor
	const boostActive = st.gasActive || c.boostTimer > 0 || sim.powerups.turbo > 0;
	if (boostActive && sim.phase === 'playing') {
		const scaleF = sim.powerups.turbo > 0 ? 1.85 : c.boostTimer > 0 ? 1.55 : 0.92;
		const tx = CHASSIS_X + anchor.thrustX * RIG_SCALE;
		const ty = CHASSIS_Y + anchor.thrustY * RIG_SCALE;
		ctx.save();
		ctx.translate(tx, ty);
		if (anchor.thrustRot !== 0) ctx.rotate((anchor.thrustRot * Math.PI) / 180);
		ctx.drawImage(
			sprites.bitmaps.fx_thruster_flame,
			-44 * scaleF,
			-14 * scaleF * 0.65,
			46 * scaleF,
			28 * scaleF * 0.65
		);
		ctx.restore();
	}

	// Glider wings behind cab when equipped (flared open while gliding)
	if (sim.wingsEquipped) {
		const wx = CHASSIS_X + anchor.wingX * RIG_SCALE;
		const wy = CHASSIS_Y + anchor.wingY * RIG_SCALE;
		ctx.save();
		ctx.translate(wx + 24, wy + 22);
		ctx.rotate(sim.wingsDeployed ? -0.18 : -0.04);
		ctx.scale(sim.wingsDeployed ? 1.12 : 0.85, sim.wingsDeployed ? 1.05 : 0.72);
		ctx.drawImage(sprites.bitmaps.addon_wings, -24, -22, 180 * RIG_SCALE, 70 * RIG_SCALE);
		ctx.restore();
	}

	// Driver torso, neck brace, and spring-damped head/helmet seated cleanly inside the cockpit
	const isClosedCab =
		anchor.rig === 'diesel' ||
		anchor.rig === 'rally' ||
		anchor.rig === 'tank' ||
		anchor.rig === 'monster' ||
		anchor.rig === 'hovercraft';
	const seatDrop = isClosedCab ? 16 : 9;
	const torsoX = CHASSIS_X + anchor.torsoX * RIG_SCALE;
	const torsoY = CHASSIS_Y + anchor.torsoY * RIG_SCALE + seatDrop;
	const torsoSz = 80 * RIG_SCALE * 0.66;
	ctx.drawImage(sprites.bitmaps.driver_torso, torsoX, torsoY, torsoSz, torsoSz);

	const headKey: TorqueSpriteKey =
		anchor.rig === 'moonlander' || anchor.rig === 'hovercraft'
			? 'driver_helmet_astronaut'
			: anchor.rig === 'formula' || anchor.rig === 'rally' || anchor.rig === 'bike'
				? 'driver_helmet_racing'
				: 'driver_head';
	const headSz = 80 * RIG_SCALE * 0.6;
	const hx = CHASSIS_X + anchor.headX * RIG_SCALE + headSz * 0.5;
	const hy = CHASSIS_Y + anchor.headY * RIG_SCALE + headSz * 0.5 + seatDrop;
	ctx.save();
	ctx.translate(hx, hy);
	ctx.rotate(sim.headAngle);
	if (sim.stunts.neckDanger) {
		ctx.beginPath();
		ctx.arc(0, 0, 20, 0, Math.PI * 2);
		ctx.strokeStyle = 'rgba(224,90,85,0.86)';
		ctx.lineWidth = 3;
		ctx.stroke();
	}
	ctx.drawImage(sprites.bitmaps.driver_neck_brace, -15, 5, 30, 16);
	ctx.drawImage(sprites.bitmaps[headKey], -headSz * 0.5, -headSz * 0.5, headSz, headSz);
	ctx.restore();

	// Squash chassis slightly on heavy landings
	const squash = 1 - sim.landingSquash * 0.14;
	ctx.scale(1 + sim.landingSquash * 0.08, squash);
	ctx.drawImage(
		sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey],
		CHASSIS_X,
		CHASSIS_Y,
		CHASSIS_W,
		CHASSIS_H
	);

	// Protective Rollcage arc when intact
	if (sim.rollcageActive) {
		ctx.drawImage(
			sprites.bitmaps.addon_rollcage,
			CHASSIS_X,
			CHASSIS_Y + anchor.rcOffY * RIG_SCALE,
			CHASSIS_W,
			CHASSIS_H
		);
	}

	// Compact world-space Shield & Magnet brackets
	if (sim.powerups.shield > 0) {
		ctx.beginPath();
		ctx.arc(0, -2, 82, 0, Math.PI * 2);
		ctx.strokeStyle = 'rgba(124,170,224,0.72)';
		ctx.lineWidth = 2.5;
		ctx.stroke();
	}
	if (sim.powerups.magnet > 0) {
		ctx.save();
		ctx.strokeStyle = 'rgba(219,140,90,0.68)';
		ctx.lineWidth = 2.5;
		const pulse = st.reducedMotion ? 74 : 72 + Math.sin(st.animTime * 8) * 3;
		ctx.beginPath();
		ctx.arc(0, -4, pulse, -0.55, 0.55);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(0, -4, pulse, Math.PI - 0.55, Math.PI + 0.55);
		ctx.stroke();
		ctx.restore();
	}
	ctx.restore();

	// Asymmetric rear & front wheels (skipped for hovercraft/snowmobile)
	if (!anchor.hideWheels) {
		const rearR = getRearWheelRadius(veh);
		const frontR = getFrontWheelRadius(veh);
		const wheelImg = sprites.bitmaps[veh.wheelSprite as TorqueSpriteKey];
		ctx.save();
		ctx.translate(st.rearWX, st.rearWY);
		ctx.rotate(st.rearRot);
		ctx.drawImage(wheelImg, -rearR, -rearR, rearR * 2, rearR * 2);
		ctx.restore();
		ctx.save();
		ctx.translate(st.frontWX, st.frontWY);
		ctx.rotate(st.frontRot);
		ctx.drawImage(wheelImg, -frontR, -frontR, frontR * 2, frontR * 2);
		ctx.restore();
	}

	drawNearCarBadges(ctx, sim, st.rx, st.ry, st.animTime, st.reducedMotion);
}

function drawNearCarBadges(
	ctx: CanvasRenderingContext2D,
	sim: TorqueTrialsSimulation,
	rx: number,
	ry: number,
	animTime: number,
	reducedMotion: boolean
): void {
	if (sim.phase !== 'playing') return;
	const showEmpty = sim.pickups.length > 0 && sim.fuel <= 0;
	const showLow = sim.pickups.length > 0 && !showEmpty && sim.fuel <= 25;
	if (showEmpty || showLow) {
		const pulse = reducedMotion ? 1 : 0.72 + Math.abs(Math.sin(animTime * 8.5)) * 0.28;
		ctx.save();
		ctx.globalAlpha = pulse;
		const cd = sim.outOfFuelCountdownSec;
		const label = showEmpty
			? cd !== null
				? `EMPTY! ${cd.toFixed(1)}s`
				: 'EMPTY! COASTING'
			: `LOW FUEL ${Math.round(sim.fuel)}%`;
		ctx.font = '900 13px system-ui, sans-serif';
		const w = ctx.measureText(label).width + 18;
		const bx = rx - w * 0.5;
		const by = ry - 94;
		ctx.fillStyle = showEmpty ? '#7a1917' : '#b92b27';
		ctx.beginPath();
		ctx.roundRect(bx, by, w, 24, 12);
		ctx.fill();
		ctx.strokeStyle = '#ffd5d3';
		ctx.lineWidth = 1.5;
		ctx.stroke();
		ctx.fillStyle = '#fff';
		ctx.textAlign = 'center';
		ctx.fillText(label, rx, by + 16);
		ctx.restore();
		return;
	}
	if (sim.stunts.neckDanger) {
		ctx.save();
		ctx.font = '900 12px system-ui, sans-serif';
		const label = '⚠ TILT!';
		const w = ctx.measureText(label).width + 14;
		const by = ry - 92;
		ctx.fillStyle = 'rgba(20,20,19,0.88)';
		ctx.beginPath();
		ctx.roundRect(rx - w * 0.5, by, w, 22, 11);
		ctx.fill();
		ctx.strokeStyle = '#e06863';
		ctx.lineWidth = 1.5;
		ctx.stroke();
		ctx.fillStyle = '#f2b2ae';
		ctx.textAlign = 'center';
		ctx.fillText(label, rx, by + 15);
		ctx.restore();
	}
}
