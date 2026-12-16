import type { Graphics } from 'pixi.js';
import type {
	BarrelSnapshot,
	EnemySnapshot,
	ExplosionRingSnapshot,
	PickupSnapshot,
	PlayerSnapshot,
	ProjectileSnapshot,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import { BARREL_RADIUS, ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';
import type { ShooterPalette } from '#lib/games/shooter/renderer/pixi-palette.js';

function rx(ox: number, lx: number, ly: number, cos: number, sin: number): number {
	return ox + lx * cos - ly * sin;
}

function ry(oy: number, lx: number, ly: number, cos: number, sin: number): number {
	return oy + lx * sin + ly * cos;
}

function traceRotBox(
	g: Graphics,
	ox: number,
	oy: number,
	cos: number,
	sin: number,
	x0: number,
	y0: number,
	w: number,
	h: number
): Graphics {
	const x1 = x0 + w;
	const y1 = y0 + h;
	return g
		.moveTo(rx(ox, x0, y0, cos, sin), ry(oy, x0, y0, cos, sin))
		.lineTo(rx(ox, x1, y0, cos, sin), ry(oy, x1, y0, cos, sin))
		.lineTo(rx(ox, x1, y1, cos, sin), ry(oy, x1, y1, cos, sin))
		.lineTo(rx(ox, x0, y1, cos, sin), ry(oy, x0, y1, cos, sin))
		.closePath();
}

export function drawPickupEntity(g: Graphics, pk: PickupSnapshot, p: ShooterPalette): void {
	const color = pk.kind === 'medkit' ? p.medkitFill : p.ammoFill;
	const bob = Math.sin(pk.pulsePhase) * 2.5;
	const px = pk.x;
	const py = pk.y + bob;

	// Corner bracket pulse halo
	g.roundRect(px - 14, py - 12, 28, 24, 3).stroke({ width: 1.4, color, alpha: 0.42 });

	if (pk.kind === 'medkit') {
		// Field medkit briefcase + cross emblem
		g.rect(px - 5, py - 12, 10, 4).fill({ color: p.playerStroke });
		g.roundRect(px - 11, py - 9, 22, 17, 3)
			.fill({ color: 0xf4f4f1 })
			.stroke({ width: 2, color: p.playerStroke });
		g.rect(px - 2.5, py - 6, 5, 11).fill({ color: p.medkitFill });
		g.rect(px - 5.5, py - 3, 11, 5).fill({ color: p.medkitFill });
		return;
	}

	// Military steel ammo crate + 3 brass cartridge silhouettes
	g.roundRect(px - 12, py - 9, 24, 18, 2)
		.fill({ color })
		.stroke({ width: 2, color: p.playerStroke });
	g.rect(px - 11, py - 9, 22, 4).fill({ color: p.wallShadow, alpha: 0.4 });
	for (let s = -1; s <= 1; s++) {
		g.rect(px + s * 5 - 1.5, py - 3, 3, 9).fill({ color: p.barrelStripe });
	}
}

export function drawBarrelEntity(g: Graphics, b: BarrelSnapshot, p: ShooterPalette): void {
	const r = BARREL_RADIUS;
	const k = r * 0.62;
	const fill = b.fuseFlash > 0 ? 0xf5c948 : p.barrelFill;

	// Ground shadow
	g.ellipse(b.x + 3, b.y + 4, r, r * 0.85).fill({ color: p.wallShadow, alpha: 0.48 });

	// Chamfered octagonal steel hazmat canister
	g.moveTo(b.x - k, b.y - r)
		.lineTo(b.x + k, b.y - r)
		.lineTo(b.x + r, b.y - k)
		.lineTo(b.x + r, b.y + k)
		.lineTo(b.x + k, b.y + r)
		.lineTo(b.x - k, b.y + r)
		.lineTo(b.x - r, b.y + k)
		.lineTo(b.x - r, b.y - k)
		.closePath()
		.fill({ color: fill })
		.stroke({ width: 2.2, color: p.playerStroke });

	// Hazard band + lid rim + valve cap
	g.rect(b.x - r + 2, b.y - 4, r * 2 - 4, 8).fill({ color: p.barrelStripe, alpha: 0.92 });
	g.moveTo(b.x, b.y - 5)
		.lineTo(b.x + 5, b.y + 4)
		.lineTo(b.x - 5, b.y + 4)
		.closePath()
		.fill({ color: 0x141413 });
	g.rect(b.x + 4, b.y - 11, 5, 4).fill({ color: 0x141413 });
}

export function drawEnemyActor(
	g: Graphics,
	e: EnemySnapshot,
	ex: number,
	ey: number,
	p: ShooterPalette
): void {
	const cos = Math.cos(e.aimAngle);
	const sin = Math.sin(e.aimAngle);
	const fill = e.hitFlash > 0.25 ? 0xf4f4f1 : ENEMY_SPECS[e.kind].colorHex;

	if (e.telegraphRatio > 0) {
		g.moveTo(ex, ey)
			.lineTo(ex + cos * 170, ey + sin * 170)
			.stroke({ width: 1.8, color: 0xe05a55, alpha: 0.35 + e.telegraphRatio * 0.6 });
	}

	g.ellipse(ex + 3, ey + 4, e.radius, e.radius * 0.78).fill({ color: p.wallShadow, alpha: 0.45 });

	if (e.kind === 'rusher') {
		// Swept delta blade-stalker chassis + twin mantis scythe blades
		g.moveTo(rx(ex, 16, 0, cos, sin), ry(ey, 16, 0, cos, sin))
			.lineTo(rx(ex, -13, -13, cos, sin), ry(ey, -13, -13, cos, sin))
			.lineTo(rx(ex, -7, 0, cos, sin), ry(ey, -7, 0, cos, sin))
			.lineTo(rx(ex, -13, 13, cos, sin), ry(ey, -13, 13, cos, sin))
			.closePath()
			.fill({ color: fill })
			.stroke({ width: 2, color: p.playerStroke });
		// Twin protruding serrated pincer blades
		traceRotBox(g, ex, ey, cos, sin, 5, -10, 15, 3).fill({ color: 0xf4f4f1 });
		traceRotBox(g, ex, ey, cos, sin, 5, 7, 15, 3).fill({ color: 0xf4f4f1 });
		// Glowing amber optical slit
		traceRotBox(g, ex, ey, cos, sin, 2, -3, 6, 6).fill({ color: 0xf5c948 });
	} else if (e.kind === 'trooper') {
		// Tactical armored shoulders + angular visored helmet + rifle
		traceRotBox(g, ex, ey, cos, sin, -10, -14, 15, 28)
			.fill({ color: fill })
			.stroke({ width: 2, color: p.playerStroke });
		traceRotBox(g, ex, ey, cos, sin, 4, 2, 20, 5)
			.fill({ color: 0x22262b })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, ex, ey, cos, sin, -6, -7, 13, 14)
			.fill({ color: 0x2c343d })
			.stroke({ width: 1.5, color: p.playerStroke });
		traceRotBox(g, ex, ey, cos, sin, 4, -5, 4, 10).fill({ color: 0xf59e0b });
	} else {
		// Heavy shielded juggernaut mech: chamfered hull + front ballistic shield + twin cannons
		g.moveTo(rx(ex, -18, -19, cos, sin), ry(ey, -18, -19, cos, sin))
			.lineTo(rx(ex, 10, -21, cos, sin), ry(ey, 10, -21, cos, sin))
			.lineTo(rx(ex, 16, -12, cos, sin), ry(ey, 16, -12, cos, sin))
			.lineTo(rx(ex, 16, 12, cos, sin), ry(ey, 16, 12, cos, sin))
			.lineTo(rx(ex, 10, 21, cos, sin), ry(ey, 10, 21, cos, sin))
			.lineTo(rx(ex, -18, 19, cos, sin), ry(ey, -18, 19, cos, sin))
			.closePath()
			.fill({ color: fill })
			.stroke({ width: 2.2, color: p.playerStroke });
		// Twin shoulder autocannons
		traceRotBox(g, ex, ey, cos, sin, 8, -19, 17, 5).fill({ color: 0x22262b });
		traceRotBox(g, ex, ey, cos, sin, 8, 14, 17, 5).fill({ color: 0x22262b });
		// Front curved ballistic shield plate
		traceRotBox(g, ex, ey, cos, sin, 16, -15, 6, 30)
			.fill({ color: 0x3b4d5e })
			.stroke({ width: 1.5, color: 0xf4f4f1 });
		// Reactor visor
		traceRotBox(g, ex, ey, cos, sin, -4, -6, 10, 12).fill({ color: 0xe05a55 });
	}

	if (e.hpRatio < 1) {
		const bw = e.radius * 2.2;
		g.rect(ex - bw * 0.5, ey - e.radius - 11, bw, 4).fill({ color: p.enemyHpTrack });
		g.rect(ex - bw * 0.5, ey - e.radius - 11, bw * e.hpRatio, 4).fill({ color: 0xe05a55 });
	}
}

function drawPlayerWeaponSilhouette(
	g: Graphics,
	px: number,
	py: number,
	cos: number,
	sin: number,
	weaponId: WeaponId,
	p: ShooterPalette
): number {
	if (weaponId === 'pistol') {
		traceRotBox(g, px, py, cos, sin, 8, 1, 16, 5)
			.fill({ color: 0x222830 })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 20, 2, 3, 3).fill({ color: 0xf5c948 });
		return 25;
	}
	if (weaponId === 'smg') {
		traceRotBox(g, px, py, cos, sin, 6, 0, 22, 6)
			.fill({ color: 0x262d36 })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 14, 6, 5, 5).fill({ color: p.barrelStripe });
		return 29;
	}
	if (weaponId === 'shotgun') {
		traceRotBox(g, px, py, cos, sin, 2, 0, 26, 7)
			.fill({ color: 0x45352b })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 12, 1, 18, 4).fill({ color: 0x1d232a });
		return 31;
	}
	// railgun: twin split accelerator rails + glowing plasma core
	traceRotBox(g, px, py, cos, sin, 3, -2, 29, 3.2).fill({ color: 0x3b4d5e });
	traceRotBox(g, px, py, cos, sin, 3, 3.8, 29, 3.2).fill({ color: 0x3b4d5e });
	traceRotBox(g, px, py, cos, sin, 8, 1.2, 20, 2.6).fill({ color: 0x8cc2eb });
	return 33;
}

export function drawPlayerActor(
	g: Graphics,
	snap: PlayerSnapshot,
	px: number,
	py: number,
	p: ShooterPalette,
	muzzleFlashRatio: number
): void {
	const cos = Math.cos(snap.aimAngle);
	const sin = Math.sin(snap.aimAngle);

	if (snap.rolling) {
		g.moveTo(px - cos * 22, py - sin * 22)
			.lineTo(px - cos * 10 - sin * 10, py - sin * 10 + cos * 10)
			.moveTo(px - cos * 22, py - sin * 22)
			.lineTo(px - cos * 10 + sin * 10, py - sin * 10 - cos * 10)
			.stroke({ width: 2.5, color: p.playerVisor, alpha: 0.8 });
	}
	if (snap.invulnerable) {
		g.moveTo(px - 22, py - 14)
			.lineTo(px, py - 24)
			.lineTo(px + 22, py - 14)
			.lineTo(px + 22, py + 14)
			.lineTo(px, py + 24)
			.lineTo(px - 22, py + 14)
			.closePath()
			.stroke({ width: 1.8, color: p.playerVisor, alpha: 0.72 });
	}

	g.ellipse(px + 3, py + 4, 17, 14).fill({ color: p.wallShadow, alpha: 0.48 });

	// Tactical backpack rig (rear charge LED turns bright when dodge roll is ready)
	traceRotBox(g, px, py, cos, sin, -16, -9, 7, 18)
		.fill({ color: p.wallShadow })
		.stroke({ width: 1.4, color: p.playerStroke });
	traceRotBox(g, px, py, cos, sin, -15, -5, 3, 10).fill({
		color: snap.rollCooldownRatio >= 1 ? p.playerVisor : p.wallFill
	});

	// Broad chamfered armor torso & shoulder pads
	const bodyFill = snap.hurtFlash > 0.25 ? 0xe05a55 : p.playerFill;
	g.moveTo(rx(px, -10, -15, cos, sin), ry(py, -10, -15, cos, sin))
		.lineTo(rx(px, 6, -15, cos, sin), ry(py, 6, -15, cos, sin))
		.lineTo(rx(px, 12, -8, cos, sin), ry(py, 12, -8, cos, sin))
		.lineTo(rx(px, 12, 8, cos, sin), ry(py, 12, 8, cos, sin))
		.lineTo(rx(px, 6, 15, cos, sin), ry(py, 6, 15, cos, sin))
		.lineTo(rx(px, -10, 15, cos, sin), ry(py, -10, 15, cos, sin))
		.closePath()
		.fill({ color: bodyFill })
		.stroke({ width: 2.2, color: p.playerStroke });

	// Equipped firearm + aiming laser sight + muzzle flash starburst
	const muzzleDist = drawPlayerWeaponSilhouette(g, px, py, cos, sin, snap.activeWeapon, p);
	const mx = px + cos * muzzleDist;
	const my = py + sin * muzzleDist;
	if (snap.activeWeapon === 'railgun' || snap.activeWeapon === 'pistol') {
		g.moveTo(mx, my)
			.lineTo(mx + cos * 180, my + sin * 180)
			.stroke({ width: 1, color: p.spawnGate, alpha: 0.26 });
	}
	if (muzzleFlashRatio > 0) {
		const fLen = 14 * muzzleFlashRatio + 5;
		const hw = 4.5 * muzzleFlashRatio + 1.5;
		g.moveTo(mx - sin * hw, my + cos * hw)
			.lineTo(mx + cos * fLen, my + sin * fLen)
			.lineTo(mx + sin * hw, my - cos * hw)
			.closePath()
			.fill({ color: 0xfef08a, alpha: muzzleFlashRatio });
	}

	// Faceted visored helmet on top
	traceRotBox(g, px, py, cos, sin, -7, -7, 15, 14)
		.fill({ color: p.playerArmor })
		.stroke({ width: 1.8, color: p.playerStroke });
	traceRotBox(g, px, py, cos, sin, 4, -5, 4, 10).fill({ color: p.playerVisor });

	if (snap.reloading) {
		const endAngle = -Math.PI / 2 + Math.PI * 2 * snap.reloadProgress;
		g.arc(px, py, 24, -Math.PI / 2, endAngle).stroke({ width: 2.6, color: 0xe8a44a });
	}
}

export function drawProjectileBolt(
	g: Graphics,
	pr: ProjectileSnapshot,
	bx: number,
	by: number
): void {
	const speed = Math.hypot(pr.vx, pr.vy) || 1;
	const ux = pr.vx / speed;
	const uy = pr.vy / speed;
	const nx = -uy;
	const ny = ux;
	if (pr.fromPlayer) {
		const len = pr.radius >= 4 ? 15 : 12;
		const hw = Math.max(1.8, pr.radius * 0.55);
		g.moveTo(bx + ux * (len * 0.6), by + uy * (len * 0.6))
			.lineTo(bx - ux * len + nx * hw, by - uy * len + ny * hw)
			.lineTo(bx - ux * len - nx * hw, by - uy * len - ny * hw)
			.closePath()
			.fill({ color: pr.colorHex });
		g.moveTo(bx + ux * 5, by + uy * 5)
			.lineTo(bx - ux * 5, by - uy * 5)
			.stroke({ width: 1.6, color: 0xffffff });
		return;
	}
	// Enemy diamond plasma bolt
	const r = pr.radius + 3;
	g.moveTo(bx + ux * r, by + uy * r)
		.lineTo(bx + nx * (r * 0.6), by + ny * (r * 0.6))
		.lineTo(bx - ux * r, by - uy * r)
		.lineTo(bx - nx * (r * 0.6), by - ny * (r * 0.6))
		.closePath()
		.fill({ color: pr.colorHex })
		.stroke({ width: 1.2, color: 0xf4f4f1 });
}

export function drawExplosionShockwave(g: Graphics, exp: ExplosionRingSnapshot): void {
	const progress = 1 - exp.lifeRatio;
	const r = 24 + progress * exp.maxRadius;
	const k = r * 0.7;
	g.moveTo(exp.x - k, exp.y - r)
		.lineTo(exp.x + k, exp.y - r)
		.lineTo(exp.x + r, exp.y - k)
		.lineTo(exp.x + r, exp.y + k)
		.lineTo(exp.x + k, exp.y + r)
		.lineTo(exp.x - k, exp.y + r)
		.lineTo(exp.x - r, exp.y + k)
		.lineTo(exp.x - r, exp.y - k)
		.closePath()
		.fill({ color: 0xdb8c5a, alpha: exp.lifeRatio * 0.16 })
		.stroke({ width: 4, color: 0xe05a55, alpha: exp.lifeRatio * 0.92 });
}

export function drawDynamicReticle(g: Graphics, snap: PlayerSnapshot, p: ShooterPalette): void {
	const ax = snap.aimX;
	const ay = snap.aimY;
	const s = 12;
	const c = 5;
	g.moveTo(ax - s, ay - s + c)
		.lineTo(ax - s, ay - s)
		.lineTo(ax - s + c, ay - s)
		.moveTo(ax + s - c, ay - s)
		.lineTo(ax + s, ay - s)
		.lineTo(ax + s, ay - s + c)
		.moveTo(ax + s, ay + s - c)
		.lineTo(ax + s, ay + s)
		.lineTo(ax + s - c, ay + s)
		.moveTo(ax - s + c, ay + s)
		.lineTo(ax - s, ay + s)
		.lineTo(ax - s, ay + s - c)
		.stroke({ width: 1.8, color: p.reticle, alpha: 0.92 });
	g.rect(ax - 1.5, ay - 1.5, 3, 3).fill({ color: p.spawnGate });
	if (snap.reloading) {
		g.arc(ax, ay, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * snap.reloadProgress).stroke({
			width: 2,
			color: 0xe8a44a
		});
	}
}
