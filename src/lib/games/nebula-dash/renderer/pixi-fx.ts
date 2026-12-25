import type { Graphics } from 'pixi.js';
import { POWERUPS } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import type { EnemySlot, PowerupId, SpriteKey } from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor, type NebulaPalette } from '#lib/games/nebula-dash/renderer/palette.js';

export const POWERUP_SPRITE_KEYS: Readonly<Record<PowerupId, SpriteKey>> = {
	overdrive: 'pu_overdrive',
	beam: 'pu_beam',
	shield: 'pu_shield',
	wingmen: 'pu_wingmen',
	chrono: 'pu_chrono',
	repair: 'pu_repair'
};

export function lerpNum(prev: number, curr: number, alpha: number): number {
	return prev + (curr - prev) * alpha;
}

export function lerpAngle(prev: number, curr: number, alpha: number): number {
	let diff = curr - prev;
	while (diff > Math.PI) diff -= Math.PI * 2;
	while (diff < -Math.PI) diff += Math.PI * 2;
	return prev + diff * alpha;
}

function drawBossTurretFx(
	g: Graphics,
	boss: EnemySlot,
	bx: number,
	by: number,
	palette: NebulaPalette
): void {
	for (let t = 0; t < boss.turretCount; t += 1) {
		const tr = t === 0 ? boss.turret0 : boss.turret1;
		const tx = bx + tr.ox;
		const ty = by + tr.oy;
		const alive = tr.hp > 0;
		g.circle(tx, ty, 13).fill({
			color:
				tr.flashTimer > 0 ? 0xffffff : alive ? palette.bossTurretAlive : palette.bossTurretDead,
			alpha: alive ? 0.92 : 0.45
		});
		g.circle(tx, ty, 13).stroke({ color: 0x121211, width: 2 });
		if (alive) {
			if (tr.fireTimer < 0.55) {
				const glow = 1 - Math.max(0, tr.fireTimer / 0.55);
				g.circle(tx, ty, 17 + glow * 6).stroke({
					color: palette.telegraph,
					width: 2.2,
					alpha: 0.4 + glow * 0.55
				});
			}
			const bw = 34;
			g.rect(tx - bw * 0.5, ty - 22, bw, 4).fill({ color: palette.bossBarBg });
			g.rect(tx - bw * 0.5, ty - 22, bw * Math.max(0, tr.hp / tr.maxHp), 4).fill({
				color: palette.bossTurretAlive
			});
		}
	}
}

export function drawVectorFx(
	g: Graphics,
	sim: NebulaSimulation,
	px: number,
	py: number,
	alpha: number,
	palette: NebulaPalette
): void {
	g.clear();
	const p = sim.player;

	if (p.shield > 0) {
		const ratio = p.shield / Math.max(1, p.maxShield);
		g.circle(px, py, 32).stroke({
			color: p.powerups.shield > 0 ? palette.shieldSurge : palette.shieldRing,
			width: p.powerups.shield > 0 ? 3 : 1.75,
			alpha: 0.25 + ratio * 0.45
		});
	}
	if (p.grazeFlashTimer > 0) {
		g.circle(px, py, 44).stroke({
			color: palette.grazeRing,
			width: 2,
			alpha: Math.min(0.8, p.grazeFlashTimer * 3.5)
		});
	}

	// Diegetic Dash (left arc) and EMP (right arc) around the fighter so eyes stay on bullets
	const dashReady = Math.max(0, Math.min(1, 1 - p.dashCooldown / 1.4));
	if (dashReady < 0.995) {
		const dashStart = Math.PI * 0.72;
		g.moveTo(px + Math.cos(dashStart) * 37, py + Math.sin(dashStart) * 37)
			.arc(px, py, 37, dashStart, dashStart + Math.PI * 0.56 * dashReady)
			.stroke({
				color: 0xa8dce0,
				width: 2,
				alpha: 0.55
			});
	}
	const empFrac = Math.max(0, Math.min(1, p.empCharge / 100));
	if (empFrac > 0.04) {
		const empEnd = Math.PI * 0.28 - Math.PI * 0.56 * empFrac;
		g.moveTo(px + Math.cos(empEnd) * 37, py + Math.sin(empEnd) * 37)
			.arc(px, py, 37, empEnd, Math.PI * 0.28)
			.stroke({
				color: palette.shieldRing,
				width: empFrac >= 1 ? 2.8 : 2,
				alpha: empFrac >= 1 ? 0.55 + 0.35 * Math.sin(sim.simTime * 10) : 0.42
			});
	}

	// Enemy spawn telegraphing chevrons (0.45s lead-in before pincer/sniper/heavy spawns)
	for (let i = 0; i < sim.telegraphs.length; i += 1) {
		const tg = sim.telegraphs[i];
		if (!tg.active) continue;
		const t = 1 - Math.max(0, tg.remaining / Math.max(0.01, tg.duration));
		const tc =
			tg.kind === 'sniper' || tg.kind === 'carrier' ? palette.bossTurretAlive : palette.telegraph;
		const alphaLine = 0.2 + t * 0.55;
		g.moveTo(tg.x, 8)
			.lineTo(tg.x, 96)
			.stroke({ color: tc, width: 1.5, alpha: alphaLine * 0.55 });
		g.moveTo(tg.x - 10, 18 + t * 18)
			.lineTo(tg.x, 30 + t * 18)
			.lineTo(tg.x + 10, 18 + t * 18)
			.stroke({ color: tc, width: 2.2, alpha: alphaLine });
	}

	// Power-up pickup beacon rings so drops stay crisp inside bullet curtains
	const pulse = 0.5 + 0.5 * Math.sin(sim.simTime * 7.5);
	for (let i = 0; i < sim.pools.pickups.length; i += 1) {
		const o = sim.pools.pickups[i];
		if (!o.active || o.kind !== 'powerup') continue;
		const ox = lerpNum(o.prevX, o.x, alpha);
		const oy = lerpNum(o.prevY, o.y, alpha);
		const pColor = hexToPixiColor(POWERUPS[o.powerupId].color);
		g.circle(ox, oy, 20 + pulse * 5).stroke({
			color: pColor,
			width: 2,
			alpha: 0.45 + pulse * 0.4
		});
	}

	// Sniper telegraphs, elite gold rings, enemy health bars & boss turret pips
	for (let i = 0; i < sim.pools.enemies.length; i += 1) {
		const e = sim.pools.enemies[i];
		if (!e.active || e.pendingKill) continue;
		const ex = lerpNum(e.prevX, e.x, alpha);
		const ey = lerpNum(e.prevY, e.y, alpha);
		if (e.isElite && !e.isBoss) {
			g.circle(ex, ey, e.radius + 7).stroke({
				color: palette.scrapColor,
				width: 1.8,
				alpha: 0.72
			});
		}
		if (e.kind === 'sniper' && e.telegraphTimer > 0) {
			const lx = ex + Math.cos(e.aimAngle) * 1100;
			const ly = ey + Math.sin(e.aimAngle) * 1100;
			g.moveTo(ex, ey).lineTo(lx, ly).stroke({ color: palette.telegraph, width: 1.8, alpha: 0.68 });
		}
		if (!e.isBoss && e.hp < e.maxHp) {
			const bw = Math.max(26, e.drawW * 0.72);
			const bx = ex - bw * 0.5;
			const by = ey - e.drawH * 0.55 - 8;
			g.rect(bx, by, bw, 4).fill({ color: palette.bossBarBg, alpha: 0.85 });
			g.rect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4).fill({
				color: hexToPixiColor(e.color),
				alpha: 0.92
			});
		}
		if (e.isBoss && e.turretCount > 0) {
			drawBossTurretFx(g, e, ex, ey, palette);
		}
	}

	// Shockwaves
	for (let i = 0; i < sim.pools.shockwaves.length; i += 1) {
		const sw = sim.pools.shockwaves[i];
		if (!sw.active) continue;
		const r = lerpNum(sw.prevRadius, sw.radius, alpha);
		const ratio = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
		g.circle(sw.x, sw.y, r).stroke({
			color: hexToPixiColor(sw.color),
			width: Math.max(1, sw.lineWidth * ratio),
			alpha: ratio * 0.85
		});
	}

	// Boss sweeping beams
	if (sim.bossSlot && sim.bossSlot.active && !sim.bossSlot.pendingKill) {
		const bx = lerpNum(sim.bossSlot.prevX, sim.bossSlot.x, alpha);
		const by = lerpNum(sim.bossSlot.prevY, sim.bossSlot.y, alpha);
		for (let i = 0; i < sim.pools.beams.length; i += 1) {
			const bm = sim.pools.beams[i];
			if (!bm.active) continue;
			const ang = lerpAngle(bm.prevAngle, bm.angle, alpha);
			const sx = bx + bm.ox;
			const sy = by + bm.oy;
			const ex = sx + Math.cos(ang) * 1200;
			const ey = sy + Math.sin(ang) * 1200;
			if (bm.telegraph > 0) {
				g.moveTo(sx, sy).lineTo(ex, ey).stroke({
					color: palette.telegraph,
					width: 3,
					alpha: 0.65
				});
			} else {
				const bColor = hexToPixiColor(bm.color);
				g.moveTo(sx, sy).lineTo(ex, ey).stroke({ color: bColor, width: bm.width, alpha: 0.72 });
				g.moveTo(sx, sy)
					.lineTo(ex, ey)
					.stroke({ color: 0xffffff, width: bm.width * 0.35, alpha: 0.88 });
			}
		}
	}

	// Chain lightning arcs
	for (let i = 0; i < sim.pools.arcs.length; i += 1) {
		const arc = sim.pools.arcs[i];
		if (!arc.active) continue;
		const ratio = Math.max(0, arc.life / Math.max(0.01, arc.maxLife));
		const mx = (arc.x1 + arc.x2) * 0.5 + ((i & 1) === 0 ? 12 : -12);
		const my = (arc.y1 + arc.y2) * 0.5 + ((i & 2) === 0 ? -9 : 9);
		g.moveTo(arc.x1, arc.y1)
			.lineTo(mx, my)
			.lineTo(arc.x2, arc.y2)
			.stroke({ color: palette.arcCore, width: 2.6 * ratio, alpha: ratio });
	}
}
