import type { Graphics } from 'pixi.js';
import type {
	BarrelSnapshot,
	EnemySnapshot,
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
	const baseFill = b.kind === 'cryo' ? 0x2c6e91 : b.kind === 'shock' ? 0x3b4252 : p.barrelFill;
	const stripeFill = b.kind === 'cryo' ? 0x9be2ff : b.kind === 'shock' ? 0x7dd3fc : p.barrelStripe;
	const fill = b.fuseFlash > 0 ? 0xf5c948 : baseFill;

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

	// Hazard band + distinct glyph per prop kind
	g.rect(b.x - r + 2, b.y - 4, r * 2 - 4, 8).fill({ color: stripeFill, alpha: 0.92 });
	if (b.kind === 'cryo') {
		g.rect(b.x - 1.5, b.y - 8, 3, 16).fill({ color: 0xe6f7ff });
		g.rect(b.x - 8, b.y - 1.5, 16, 3).fill({ color: 0xe6f7ff });
	} else if (b.kind === 'shock') {
		g.moveTo(b.x - 3, b.y - 8)
			.lineTo(b.x + 3, b.y - 1)
			.lineTo(b.x - 1, b.y - 1)
			.lineTo(b.x + 4, b.y + 8)
			.lineTo(b.x - 3, b.y + 1)
			.lineTo(b.x + 1, b.y + 1)
			.closePath()
			.fill({ color: 0x0f172a });
	} else {
		g.moveTo(b.x, b.y - 5)
			.lineTo(b.x + 5, b.y + 4)
			.lineTo(b.x - 5, b.y + 4)
			.closePath()
			.fill({ color: 0x141413 });
	}
	g.rect(b.x + 4, b.y - 11, 5, 4).fill({ color: 0x141413 });
}

export function drawEnemyActor(
	g: Graphics,
	e: Pick<EnemySnapshot, 'kind' | 'radius' | 'hitFlash'>,
	ex: number,
	ey: number,
	p: ShooterPalette
): void {
	const cos = 1;
	const sin = 0;
	const fill = e.hitFlash > 0.25 ? 0xf4f4f1 : ENEMY_SPECS[e.kind].colorHex;

	g.ellipse(ex + 3, ey + 4, e.radius, e.radius * 0.78).fill({ color: p.wallShadow, alpha: 0.45 });

	if (e.kind === 'shielder') {
		g.circle(ex, ey, 14).fill(fill).stroke({ width: 2, color: p.playerStroke });
		g.arc(ex, ey, 19, -Math.PI / 3, Math.PI / 3).stroke({ width: 6, color: p.playerStroke });
		g.arc(ex, ey, 19, -Math.PI / 3, Math.PI / 3).stroke({ width: 3, color: 0xb8d8e4 });
	} else if (e.kind === 'bomber') {
		g.circle(ex, ey, 15).fill(fill).stroke({ width: 2, color: p.playerStroke });
		g.circle(ex, ey, 8).stroke({ width: 3, color: 0xffda8b });
		g.circle(ex, ey, 3).fill(p.playerStroke);
	} else if (e.kind === 'juggernaut') {
		g.roundRect(ex - 23, ey - 23, 46, 46, 7)
			.fill(fill)
			.stroke({ width: 3, color: p.playerStroke });
		for (let i = -1; i <= 1; i++)
			g.moveTo(ex + i * 10 - 5, ey - 13)
				.lineTo(ex + i * 10 + 3, ey)
				.lineTo(ex + i * 10 - 5, ey + 13)
				.stroke({ width: 4, color: 0xffd199 });
	} else if (e.kind === 'rusher') {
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
	} else if (e.kind === 'sniper') {
		// Sleek hooded marksman + extended precision barrel + laser optic
		g.moveTo(rx(ex, 12, 0, cos, sin), ry(ey, 12, 0, cos, sin))
			.lineTo(rx(ex, -10, -13, cos, sin), ry(ey, -10, -13, cos, sin))
			.lineTo(rx(ex, -15, 0, cos, sin), ry(ey, -15, 0, cos, sin))
			.lineTo(rx(ex, -10, 13, cos, sin), ry(ey, -10, 13, cos, sin))
			.closePath()
			.fill({ color: fill })
			.stroke({ width: 2, color: p.playerStroke });
		// Long marksman rifle barrel
		traceRotBox(g, ex, ey, cos, sin, 2, -2, 27, 4)
			.fill({ color: 0x202329 })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, ex, ey, cos, sin, 10, -3.5, 6, 7).fill({ color: 0x3b4d5e });
		// Laser emitter lens
		traceRotBox(g, ex, ey, cos, sin, 26, -1.5, 4, 3).fill({ color: 0xe05a55 });
		// Visor diamond
		traceRotBox(g, ex, ey, cos, sin, -2, -3.5, 5, 7).fill({ color: 0xd8b4fe });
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
}

export const MUZZLE_DISTANCE: Readonly<Record<WeaponId, number>> = {
	pistol: 25,
	smg: 29,
	shotgun: 31,
	railgun: 33,
	rifle: 33,
	flamer: 31,
	minigun: 34,
	plasma: 34
};

function drawPlayerWeaponSilhouette(
	g: Graphics,
	px: number,
	py: number,
	cos: number,
	sin: number,
	weaponId: WeaponId,
	p: ShooterPalette
): void {
	if (weaponId === 'pistol') {
		traceRotBox(g, px, py, cos, sin, 8, 1, 16, 5)
			.fill({ color: 0x222830 })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 20, 2, 3, 3).fill({ color: 0xf5c948 });
		return;
	}
	if (weaponId === 'smg') {
		traceRotBox(g, px, py, cos, sin, 6, 0, 22, 6)
			.fill({ color: 0x262d36 })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 14, 6, 5, 5).fill({ color: p.barrelStripe });
		return;
	}
	if (weaponId === 'shotgun') {
		traceRotBox(g, px, py, cos, sin, 2, 0, 26, 7)
			.fill({ color: 0x45352b })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 12, 1, 18, 4).fill({ color: 0x1d232a });
		return;
	}
	if (weaponId === 'railgun') {
		traceRotBox(g, px, py, cos, sin, 3, -2, 29, 3.2).fill({ color: 0x3b4d5e });
		traceRotBox(g, px, py, cos, sin, 3, 3.8, 29, 3.2).fill({ color: 0x3b4d5e });
		traceRotBox(g, px, py, cos, sin, 8, 1.2, 20, 2.6).fill({ color: 0x8cc2eb });
		return;
	}
	if (weaponId === 'rifle') {
		traceRotBox(g, px, py, cos, sin, 3, 0, 30, 5.2)
			.fill({ color: 0x2a3b4c })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 10, -2, 8, 2.2).fill({ color: 0x63b3ed });
		return;
	}
	if (weaponId === 'flamer') {
		traceRotBox(g, px, py, cos, sin, 2, -1, 24, 7.5)
			.fill({ color: 0x452a20 })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 10, 6.2, 10, 4.2).fill({ color: 0xf97316 });
		traceRotBox(g, px, py, cos, sin, 24, 0, 6, 5.5).fill({ color: 0x24282e });
		return;
	}
	if (weaponId === 'minigun') {
		traceRotBox(g, px, py, cos, sin, 4, -2, 13, 9.5)
			.fill({ color: 0x2c343e })
			.stroke({ width: 1.2, color: p.playerStroke });
		traceRotBox(g, px, py, cos, sin, 16, -2, 17, 2.4).fill({ color: 0xeab308 });
		traceRotBox(g, px, py, cos, sin, 16, 1.6, 17, 2.4).fill({ color: 0x9aa6b2 });
		traceRotBox(g, px, py, cos, sin, 16, 5.2, 17, 2.4).fill({ color: 0xeab308 });
		return;
	}
	// plasma cannon
	traceRotBox(g, px, py, cos, sin, 2, -2.5, 29, 10)
		.fill({ color: 0x2e2545 })
		.stroke({ width: 1.2, color: p.playerStroke });
	traceRotBox(g, px, py, cos, sin, 11, 0.5, 16, 4).fill({ color: 0xc084fc });
}

export function drawPlayerBody(
	g: Graphics,
	snap: Pick<PlayerSnapshot, 'activeWeapon' | 'hurtFlash' | 'rollCooldownRatio'>,
	p: ShooterPalette
): void {
	const px = 0;
	const py = 0;
	const cos = 1;
	const sin = 0;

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

	drawPlayerWeaponSilhouette(g, px, py, cos, sin, snap.activeWeapon, p);

	// Faceted visored helmet on top
	traceRotBox(g, px, py, cos, sin, -7, -7, 15, 14)
		.fill({ color: p.playerArmor })
		.stroke({ width: 1.8, color: p.playerStroke });
	traceRotBox(g, px, py, cos, sin, 4, -5, 4, 10).fill({ color: p.playerVisor });
}

export function drawProjectileBolt(
	g: Graphics,
	pr: Pick<ProjectileSnapshot, 'fromPlayer' | 'vx' | 'vy' | 'radius' | 'colorHex'>,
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

export const EXPLOSION_CORNERS = [
	[-0.7, -1],
	[0.7, -1],
	[1, -0.7],
	[1, 0.7],
	[0.7, 1],
	[-0.7, 1],
	[-1, 0.7],
	[-1, -0.7]
] as const;

export const EXPLOSION_BASE_RADIUS = 24;

export function drawExplosionFill(g: Graphics): void {
	const corners = EXPLOSION_CORNERS.flatMap(([x, y]) => [
		x * EXPLOSION_BASE_RADIUS,
		y * EXPLOSION_BASE_RADIUS
	]);
	g.poly(corners).fill({ color: 0xdb8c5a, alpha: 0.16 });
}

export function drawReticle(g: Graphics, p: ShooterPalette): void {
	const ax = 0;
	const ay = 0;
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
}
