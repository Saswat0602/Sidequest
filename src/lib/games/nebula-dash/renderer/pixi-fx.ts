import { Container, Sprite, type Texture } from 'pixi.js';
import { POWERUPS } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { ARC_CAP, BEAM_CAP, ENEMY_CAP, SHOCKWAVE_CAP } from '#lib/games/nebula-dash/game/pools.js';
import type { EnemySlot, PowerupId, SpriteKey } from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor, type NebulaPalette } from '#lib/games/nebula-dash/renderer/palette.js';
import type { NebulaTextureBank } from '#lib/games/nebula-dash/renderer/sprites.js';

export const POWERUP_SPRITE_KEYS: Readonly<Record<PowerupId, SpriteKey>> = {
	overdrive: 'pu_overdrive',
	beam: 'pu_beam',
	shield: 'pu_shield',
	wingmen: 'pu_wingmen',
	chrono: 'pu_chrono',
	repair: 'pu_repair'
};

const TELEGRAPH_CAP = 12;
const BEACON_CAP = 16;
const SNIPER_SIGHT_CAP = 12;
const TURRET_CAP = 2;

export function lerpNum(prev: number, curr: number, alpha: number): number {
	return prev + (curr - prev) * alpha;
}

export function lerpAngle(prev: number, curr: number, alpha: number): number {
	let diff = curr - prev;
	while (diff > Math.PI) diff -= Math.PI * 2;
	while (diff < -Math.PI) diff += Math.PI * 2;
	return prev + diff * alpha;
}

function makePool(parent: Container, tex: Texture, cap: number, ax = 0.5, ay = 0.5): Sprite[] {
	const out: Sprite[] = [];
	for (let i = 0; i < cap; i += 1) {
		const sp = new Sprite(tex);
		sp.anchor.set(ax, ay);
		sp.visible = false;
		parent.addChild(sp);
		out.push(sp);
	}
	return out;
}

function positionSegment(
	sp: Sprite,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	thickness: number,
	tint: number,
	alpha: number
): void {
	const dx = x2 - x1;
	const dy = y2 - y1;
	const len = Math.hypot(dx, dy);
	sp.visible = true;
	sp.position.set(x1, y1);
	sp.rotation = Math.atan2(dy, dx);
	sp.width = Math.max(1, len);
	sp.height = Math.max(1, thickness);
	sp.tint = tint;
	sp.alpha = alpha;
}

/** Pure sprite-backed FX layer (zero per-frame Graphics.clear() or earcut tessellation). */
export class NebulaFxRig {
	readonly layer = new Container();
	private readonly shieldDome: Sprite;
	private readonly grazeRing: Sprite;
	private readonly empReadyRing: Sprite;
	private readonly hitboxRing: Sprite;
	private readonly hitboxCore: Sprite;
	private readonly dashBg: Sprite;
	private readonly dashFill: Sprite;
	private readonly empBg: Sprite;
	private readonly empFill: Sprite;
	private readonly telegraphs: Sprite[];
	private readonly beacons: Sprite[];
	private readonly eliteRings: Sprite[];
	private readonly sniperSights: Sprite[];
	private readonly enemyHpBg: Sprite[];
	private readonly enemyHpFill: Sprite[];
	private readonly turretSprites: Sprite[];
	private readonly turretFlashes: Sprite[];
	private readonly turretHalos: Sprite[];
	private readonly turretHpBg: Sprite[];
	private readonly turretHpFill: Sprite[];
	private readonly shockwaves: Sprite[];
	private readonly expStages: [Texture, Texture, Texture];
	private readonly ringTex: Texture;
	private readonly lockReticle: Sprite;
	private readonly beamGlows: Sprite[];
	private readonly beamCores: Sprite[];
	private readonly arcSegs: Sprite[];

	constructor(bank: NebulaTextureBank) {
		const ringTex = bank.sprites.vfx_emp_ring;
		const shieldTex = bank.sprites.vfx_shield_dome;
		const whiteTex = bank.whitePixel;
		const sightTex = bank.sprites.env_laser_telegraph;
		const turretTex = bank.sprites.env_boss_turret;
		this.ringTex = ringTex;
		this.expStages = [bank.sprites.vfx_exp_01, bank.sprites.vfx_exp_02, bank.sprites.vfx_exp_03];
		this.lockReticle = new Sprite(bank.sprites.env_lock_reticle);
		this.lockReticle.anchor.set(0.5);
		this.lockReticle.visible = false;
		this.layer.addChild(this.lockReticle);

		this.telegraphs = makePool(this.layer, whiteTex, TELEGRAPH_CAP, 0.5, 0);
		this.beacons = makePool(this.layer, ringTex, BEACON_CAP);
		this.eliteRings = makePool(this.layer, ringTex, ENEMY_CAP);
		this.sniperSights = makePool(this.layer, sightTex, SNIPER_SIGHT_CAP, 0.5, 0);
		this.shockwaves = makePool(this.layer, ringTex, SHOCKWAVE_CAP);
		this.beamGlows = makePool(this.layer, bank.sprites.wpn_boss_laser, BEAM_CAP, 0.5, 0);
		this.beamCores = makePool(this.layer, whiteTex, BEAM_CAP, 0, 0.5);
		this.arcSegs = makePool(this.layer, whiteTex, ARC_CAP * 2, 0, 0.5);

		this.turretHalos = makePool(this.layer, ringTex, TURRET_CAP);
		this.turretSprites = makePool(this.layer, turretTex, TURRET_CAP);
		this.turretFlashes = makePool(this.layer, turretTex, TURRET_CAP);
		for (let i = 0; i < this.turretFlashes.length; i += 1) {
			this.turretFlashes[i].blendMode = 'add';
		}
		this.turretHpBg = makePool(this.layer, whiteTex, TURRET_CAP, 0, 0.5);
		this.turretHpFill = makePool(this.layer, whiteTex, TURRET_CAP, 0, 0.5);

		this.enemyHpBg = makePool(this.layer, whiteTex, ENEMY_CAP, 0, 0.5);
		this.enemyHpFill = makePool(this.layer, whiteTex, ENEMY_CAP, 0, 0.5);

		this.shieldDome = new Sprite(shieldTex);
		this.shieldDome.anchor.set(0.5);
		this.grazeRing = new Sprite(ringTex);
		this.grazeRing.anchor.set(0.5);
		this.empReadyRing = new Sprite(ringTex);
		this.empReadyRing.anchor.set(0.5);
		this.hitboxRing = new Sprite(ringTex);
		this.hitboxRing.anchor.set(0.5);
		this.hitboxCore = new Sprite(bank.sparkDot);
		this.hitboxCore.anchor.set(0.5);
		this.dashBg = new Sprite(whiteTex);
		this.dashBg.anchor.set(0.5, 1);
		this.dashFill = new Sprite(whiteTex);
		this.dashFill.anchor.set(0.5, 1);
		this.empBg = new Sprite(whiteTex);
		this.empBg.anchor.set(0.5, 1);
		this.empFill = new Sprite(whiteTex);
		this.empFill.anchor.set(0.5, 1);

		this.layer.addChild(
			this.shieldDome,
			this.grazeRing,
			this.empReadyRing,
			this.hitboxRing,
			this.hitboxCore,
			this.dashBg,
			this.dashFill,
			this.empBg,
			this.empFill
		);
	}

	sync(sim: NebulaSimulation, px: number, py: number, alpha: number, palette: NebulaPalette): void {
		this.syncPlayerIndicators(sim, px, py, palette);
		this.syncTelegraphsAndBeacons(sim, alpha, palette);
		this.syncEnemiesAndTurrets(sim, px, py, alpha, palette);
		this.syncShockwavesBeamsArcs(sim, alpha, palette);
	}

	private syncPlayerIndicators(
		sim: NebulaSimulation,
		px: number,
		py: number,
		palette: NebulaPalette
	): void {
		const p = sim.player;
		this.shieldDome.visible = p.shield > 0;
		if (p.shield > 0) {
			const ratio = p.shield / Math.max(1, p.maxShield);
			const surge = p.powerups.shield > 0;
			this.shieldDome.position.set(px, py);
			this.shieldDome.width = surge ? 76 : 68;
			this.shieldDome.height = surge ? 76 : 68;
			this.shieldDome.tint = surge ? palette.shieldSurge : palette.shieldRing;
			this.shieldDome.alpha = (surge ? 0.45 : 0.22) + ratio * 0.36;
		}
		this.grazeRing.visible = p.grazeFlashTimer > 0;
		if (p.grazeFlashTimer > 0) {
			this.grazeRing.position.set(px, py);
			this.grazeRing.width = 88;
			this.grazeRing.height = 88;
			this.grazeRing.tint = palette.grazeRing;
			this.grazeRing.alpha = Math.min(0.8, p.grazeFlashTimer * 3.5);
		}
		const maxDashCd = Math.max(0.1, sim.getDashCooldownMax());
		const dashReady = Math.max(0, Math.min(1, 1 - p.dashCooldown / maxDashCd));
		const showDash = dashReady < 0.995;
		this.dashBg.visible = showDash;
		this.dashFill.visible = showDash;
		if (showDash) {
			const bx = px - 36;
			const by = py + 15;
			this.dashBg.position.set(bx, by);
			this.dashBg.width = 3;
			this.dashBg.height = 30;
			this.dashBg.tint = palette.bossBarBg;
			this.dashBg.alpha = 0.65;
			this.dashFill.position.set(bx, by);
			this.dashFill.width = 3;
			this.dashFill.height = Math.max(1, 30 * dashReady);
			this.dashFill.tint = 0xa8dce0;
			this.dashFill.alpha = 0.85;
		}
		const empFrac = Math.max(0, Math.min(1, p.empCharge / 100));
		const showEmp = empFrac > 0.04;
		this.empBg.visible = showEmp;
		this.empFill.visible = showEmp;
		if (showEmp) {
			const bx = px + 36;
			const by = py + 15;
			this.empBg.position.set(bx, by);
			this.empBg.width = 3;
			this.empBg.height = 30;
			this.empBg.tint = palette.bossBarBg;
			this.empBg.alpha = 0.65;
			this.empFill.position.set(bx, by);
			this.empFill.width = 3;
			this.empFill.height = Math.max(1, 30 * empFrac);
			this.empFill.tint = palette.shieldRing;
			this.empFill.alpha = empFrac >= 1 ? 0.65 + 0.3 * Math.sin(sim.simTime * 10) : 0.72;
		}
		const showCore = sim.phase === 'playing' || sim.phase === 'warping';
		this.hitboxRing.visible = showCore;
		this.hitboxCore.visible = showCore;
		if (showCore) {
			const pulse = 0.86 + 0.14 * Math.sin(sim.simTime * 11);
			this.hitboxRing.position.set(px, py);
			this.hitboxRing.width = 18 * pulse;
			this.hitboxRing.height = 18 * pulse;
			this.hitboxRing.tint = p.invulnTimer > 0 ? palette.grazeRing : palette.shieldRing;
			this.hitboxRing.alpha = 0.55;
			this.hitboxCore.position.set(px, py);
			this.hitboxCore.width = 10;
			this.hitboxCore.height = 10;
			this.hitboxCore.tint = 0xffffff;
			this.hitboxCore.alpha = 0.95;
		}
		this.empReadyRing.visible = empFrac >= 1;
		if (empFrac >= 1) {
			const pulse = 74 + Math.sin(sim.simTime * 8) * 6;
			this.empReadyRing.position.set(px, py);
			this.empReadyRing.width = pulse;
			this.empReadyRing.height = pulse;
			this.empReadyRing.tint = palette.shieldRing;
			this.empReadyRing.alpha = 0.25 + 0.18 * Math.sin(sim.simTime * 10);
		}
	}

	private syncTelegraphsAndBeacons(
		sim: NebulaSimulation,
		alpha: number,
		palette: NebulaPalette
	): void {
		let tgIdx = 0;
		for (let i = 0; i < sim.telegraphs.length && tgIdx < TELEGRAPH_CAP; i += 1) {
			const tg = sim.telegraphs[i];
			if (!tg.active) continue;
			const sp = this.telegraphs[tgIdx++];
			const t = 1 - Math.max(0, tg.remaining / Math.max(0.01, tg.duration));
			sp.visible = true;
			sp.position.set(tg.x, 8);
			sp.width = 2 + t * 2;
			sp.height = 84;
			sp.tint =
				tg.kind === 'sniper' || tg.kind === 'carrier' ? palette.bossTurretAlive : palette.telegraph;
			sp.alpha = 0.22 + t * 0.52;
		}
		for (let i = tgIdx; i < TELEGRAPH_CAP; i += 1) this.telegraphs[i].visible = false;

		const pulse = 0.5 + 0.5 * Math.sin(sim.simTime * 7.5);
		let bIdx = 0;
		for (let i = 0; i < sim.pools.pickups.length && bIdx < BEACON_CAP; i += 1) {
			const o = sim.pools.pickups[i];
			if (!o.active || o.kind !== 'powerup') continue;
			const sp = this.beacons[bIdx++];
			const sz = 44 + pulse * 10;
			sp.visible = true;
			sp.position.set(lerpNum(o.prevX, o.x, alpha), lerpNum(o.prevY, o.y, alpha));
			sp.width = sz;
			sp.height = sz;
			sp.tint = hexToPixiColor(POWERUPS[o.powerupId].color);
			sp.alpha = 0.42 + pulse * 0.35;
		}
		for (let i = bIdx; i < BEACON_CAP; i += 1) this.beacons[i].visible = false;
	}

	private syncEnemiesAndTurrets(
		sim: NebulaSimulation,
		px: number,
		py: number,
		alpha: number,
		palette: NebulaPalette
	): void {
		let sIdx = 0;
		let bossRef: EnemySlot | null = null;
		let bx = 0;
		let by = 0;
		for (let i = 0; i < sim.pools.enemies.length; i += 1) {
			const e = sim.pools.enemies[i];
			const ring = this.eliteRings[i];
			const hpBg = this.enemyHpBg[i];
			const hpFill = this.enemyHpFill[i];
			if (!e.active || e.pendingKill) {
				ring.visible = false;
				hpBg.visible = false;
				hpFill.visible = false;
				continue;
			}
			const ex = lerpNum(e.prevX, e.x, alpha);
			const ey = lerpNum(e.prevY, e.y, alpha);
			if (e.isElite && !e.isBoss) {
				ring.visible = true;
				ring.position.set(ex, ey);
				const rsz = (e.radius + 9) * 2;
				ring.width = rsz;
				ring.height = rsz;
				ring.tint = palette.scrapColor;
				ring.alpha = 0.65;
			} else {
				ring.visible = false;
			}
			if (e.kind === 'sniper' && e.telegraphTimer > 0 && sIdx < SNIPER_SIGHT_CAP) {
				const sight = this.sniperSights[sIdx++];
				sight.visible = true;
				sight.position.set(ex, ey);
				sight.rotation = e.aimAngle - Math.PI * 0.5;
				sight.width = 18;
				sight.height = 1100;
				sight.tint = palette.telegraph;
				sight.alpha = 0.55;
			}
			if (!e.isBoss && e.hp < e.maxHp) {
				const bw = Math.max(26, e.drawW * 0.72);
				const barX = ex - bw * 0.5;
				const barY = ey - e.drawH * 0.55 - 8;
				hpBg.visible = true;
				hpBg.position.set(barX, barY);
				hpBg.width = bw;
				hpBg.height = 4;
				hpBg.tint = palette.bossBarBg;
				hpBg.alpha = 0.85;
				hpFill.visible = true;
				hpFill.position.set(barX, barY);
				hpFill.width = Math.max(1, bw * Math.max(0, e.hp / e.maxHp));
				hpFill.height = 4;
				hpFill.tint = hexToPixiColor(e.color);
				hpFill.alpha = 0.92;
			} else {
				hpBg.visible = false;
				hpFill.visible = false;
			}
			if (e.isBoss && e.turretCount > 0) {
				bossRef = e;
				bx = ex;
				by = ey;
			}
		}
		for (let i = sIdx; i < SNIPER_SIGHT_CAP; i += 1) this.sniperSights[i].visible = false;
		this.lockReticle.visible = sIdx > 0;
		if (sIdx > 0) {
			this.lockReticle.position.set(px, py);
			this.lockReticle.rotation = sim.simTime * 2.2;
			this.lockReticle.width = 62;
			this.lockReticle.height = 62;
			this.lockReticle.alpha = 0.72;
		}

		for (let t = 0; t < TURRET_CAP; t += 1) {
			const sp = this.turretSprites[t];
			const fl = this.turretFlashes[t];
			const halo = this.turretHalos[t];
			const hpBg = this.turretHpBg[t];
			const hpFill = this.turretHpFill[t];
			if (!bossRef || t >= bossRef.turretCount) {
				sp.visible = false;
				fl.visible = false;
				halo.visible = false;
				hpBg.visible = false;
				hpFill.visible = false;
				continue;
			}
			const tr = t === 0 ? bossRef.turret0 : bossRef.turret1;
			const tx = bx + tr.ox;
			const ty = by + tr.oy;
			const alive = tr.hp > 0;
			const aimAng = Math.atan2(py - ty, px - tx);
			const kick = alive && (tr.recoilTimer ?? 0) > 0 ? ((tr.recoilTimer ?? 0) / 0.16) * 6 : 0;
			const rx = tx - Math.cos(aimAng) * kick;
			const ry = ty - Math.sin(aimAng) * kick;
			sp.visible = true;
			sp.position.set(rx, ry);
			sp.width = 34;
			sp.height = 38;
			sp.rotation = alive ? aimAng - Math.PI * 0.5 : 0;
			sp.tint = alive ? 0xffffff : palette.bossTurretDead;
			sp.alpha = alive ? 0.95 : 0.42;
			if (alive && tr.flashTimer > 0) {
				fl.visible = true;
				fl.position.set(rx, ry);
				fl.width = 34;
				fl.height = 38;
				fl.rotation = sp.rotation;
				fl.tint = 0xffffff;
				fl.alpha = Math.min(0.92, tr.flashTimer * 14);
			} else {
				fl.visible = false;
			}

			if (alive && tr.fireTimer < 0.55) {
				const glow = 1 - Math.max(0, tr.fireTimer / 0.55);
				halo.visible = true;
				halo.position.set(tx, ty);
				const hs = 38 + glow * 16;
				halo.width = hs;
				halo.height = hs;
				halo.tint = palette.telegraph;
				halo.alpha = 0.35 + glow * 0.5;
			} else {
				halo.visible = false;
			}
			hpBg.visible = alive;
			hpFill.visible = alive;
			if (alive) {
				const bw = 34;
				hpBg.position.set(tx - bw * 0.5, ty - 24);
				hpBg.width = bw;
				hpBg.height = 4;
				hpBg.tint = palette.bossBarBg;
				hpBg.alpha = 0.88;
				hpFill.position.set(tx - bw * 0.5, ty - 24);
				hpFill.width = Math.max(1, bw * Math.max(0, tr.hp / Math.max(1, tr.maxHp)));
				hpFill.height = 4;
				hpFill.tint = palette.bossTurretAlive;
				hpFill.alpha = 0.95;
			}
		}
	}

	private syncShockwavesBeamsArcs(
		sim: NebulaSimulation,
		alpha: number,
		palette: NebulaPalette
	): void {
		for (let i = 0; i < sim.pools.shockwaves.length; i += 1) {
			const sw = sim.pools.shockwaves[i];
			const sp = this.shockwaves[i];
			if (!sw.active) {
				sp.visible = false;
				continue;
			}
			const r = lerpNum(sw.prevRadius, sw.radius, alpha);
			const ratio = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
			const progress = 1 - ratio;
			const isKillBlast = sw.maxRadius >= 48 && sw.maxRadius <= 115 && sw.color !== '#68c3c9';
			sp.visible = true;
			if (isKillBlast) {
				sp.texture =
					progress < 0.33
						? this.expStages[0]
						: progress < 0.66
							? this.expStages[1]
							: this.expStages[2];
				sp.tint = 0xffffff;
			} else {
				sp.texture = this.ringTex;
				sp.tint = hexToPixiColor(sw.color);
			}
			sp.position.set(sw.x, sw.y);
			sp.width = r * 2;
			sp.height = r * 2;
			sp.alpha = ratio * 0.9;
		}

		const boss =
			sim.bossSlot && sim.bossSlot.active && !sim.bossSlot.pendingKill ? sim.bossSlot : null;
		const bx = boss ? lerpNum(boss.prevX, boss.x, alpha) : 0;
		const by = boss ? lerpNum(boss.prevY, boss.y, alpha) : 0;
		for (let i = 0; i < sim.pools.beams.length; i += 1) {
			const bm = sim.pools.beams[i];
			const glow = this.beamGlows[i];
			const core = this.beamCores[i];
			if (!boss || !bm.active) {
				glow.visible = false;
				core.visible = false;
				continue;
			}
			const ang = lerpAngle(bm.prevAngle, bm.angle, alpha);
			const sx = bx + bm.ox;
			const sy = by + bm.oy;
			if (bm.telegraph > 0) {
				glow.visible = false;
				positionSegment(
					core,
					sx,
					sy,
					sx + Math.cos(ang) * 1200,
					sy + Math.sin(ang) * 1200,
					3,
					palette.telegraph,
					0.65
				);
			} else {
				glow.visible = true;
				glow.position.set(sx, sy);
				glow.rotation = ang - Math.PI * 0.5;
				glow.width = bm.width * 1.45;
				glow.height = 1200;
				glow.tint = hexToPixiColor(bm.color);
				glow.alpha = 0.72;
				positionSegment(
					core,
					sx,
					sy,
					sx + Math.cos(ang) * 1200,
					sy + Math.sin(ang) * 1200,
					Math.max(2, bm.width * 0.35),
					0xffffff,
					0.88
				);
			}
		}

		for (let i = 0; i < sim.pools.arcs.length; i += 1) {
			const arc = sim.pools.arcs[i];
			const s0 = this.arcSegs[i * 2];
			const s1 = this.arcSegs[i * 2 + 1];
			if (!arc.active) {
				s0.visible = false;
				s1.visible = false;
				continue;
			}
			const ratio = Math.max(0, arc.life / Math.max(0.01, arc.maxLife));
			const mx = (arc.x1 + arc.x2) * 0.5 + ((i & 1) === 0 ? 12 : -12);
			const my = (arc.y1 + arc.y2) * 0.5 + ((i & 2) === 0 ? -9 : 9);
			const w = Math.max(1, 2.6 * ratio);
			positionSegment(s0, arc.x1, arc.y1, mx, my, w, palette.arcCore, ratio);
			positionSegment(s1, mx, my, arc.x2, arc.y2, w, palette.arcCore, ratio);
		}
	}
}
