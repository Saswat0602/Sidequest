import { addFlash, addShake, spawnShockwave } from '#lib/games/nebula-dash/game/abilities.js';
import { POWERUP_ORDER } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_W,
	type DifficultySpec,
	type EnemySlot,
	type PlayerState,
	type TurretState
} from '#lib/games/nebula-dash/game/types.js';

export function spawnEnemyBullet(
	pools: NebulaPools,
	x: number,
	y: number,
	vx: number,
	vy: number,
	damage: number,
	color: string,
	radius: number,
	isMine = false
): void {
	const b = pools.acquire(pools.enemyBullets);
	if (!b) return;
	b.x = x;
	b.y = y;
	b.prevX = x;
	b.prevY = y;
	b.vx = vx;
	b.vy = vy;
	b.damage = damage;
	b.color = color;
	b.radius = radius;
	b.pierce = 0;
	b.homing = false;
	b.cryo = 0;
	b.life = isMine ? 7.5 : 6;
	b.isMine = isMine;
	b.grazed = false;
	b.spriteKey = isMine
		? 'wpn_nuke_torpedo'
		: radius >= 7.5
			? 'wpn_enemy_chakram'
			: Math.abs(vy) >= 340
				? 'wpn_enemy_needle'
				: 'wpn_enemy_orb';
	b.specialTag = 'none';
	b.lastHitA = -1;
	b.lastHitB = -1;
	b.lastHitC = -1;
	b.lastHitD = -1;
}

function stepBossTurret(
	boss: EnemySlot,
	t: TurretState,
	player: PlayerState,
	diff: DifficultySpec,
	dt: number,
	slowMult: number,
	pools: NebulaPools,
	ev: NebulaFrameEvents
): void {
	if (t.hp <= 0) return;
	if (t.flashTimer > 0) t.flashTimer = Math.max(0, t.flashTimer - dt);
	if ((t.recoilTimer ?? 0) > 0) t.recoilTimer = Math.max(0, (t.recoilTimer ?? 0) - dt);
	t.fireTimer -= dt * slowMult * diff.fireRateMult;
	if (t.fireTimer > 0) return;
	t.fireTimer = Math.max(0.85, 1.85 - boss.phaseNum * 0.25);
	t.recoilTimer = 0.16;
	const tx = boss.x + t.ox;
	const ty = boss.y + t.oy;
	const ang = Math.atan2(player.y - ty, player.x - tx);
	ev.enemySpreadShot = true;
	for (let i = -1; i <= 1; i += 1) {
		const a = ang + i * 0.14;
		spawnEnemyBullet(
			pools,
			tx,
			ty + 10,
			Math.cos(a) * 320 * diff.bulletSpeedMult,
			Math.sin(a) * 320 * diff.bulletSpeedMult,
			14,
			'#d66970',
			5.5
		);
	}
}

function spawnBeam(
	pools: NebulaPools,
	ox: number,
	oy: number,
	angle: number,
	sweepSpeed: number,
	color: string
): void {
	const bm = pools.acquire(pools.beams);
	if (!bm) return;
	bm.ox = ox;
	bm.oy = oy;
	bm.angle = angle;
	bm.prevAngle = angle;
	bm.sweepSpeed = sweepSpeed;
	bm.telegraph = 0.95;
	bm.activeRemaining = 1.25;
	bm.width = 22;
	bm.color = color;
}

export function cancelEnemyBulletsForBoss(
	pools: NebulaPools,
	rng: () => number,
	color: string
): number {
	let cleared = 0;
	for (let i = 0; i < pools.enemyBullets.length; i += 1) {
		const eb = pools.enemyBullets[i];
		if (!eb.active) continue;
		if (cleared < 10) {
			const pk = pools.acquire(pools.pickups);
			if (pk) {
				pk.x = eb.x;
				pk.y = eb.y;
				pk.prevX = eb.x;
				pk.prevY = eb.y;
				pk.vx = (rng() - 0.5) * 60;
				pk.vy = -40 + rng() * 30;
				pk.value = 2;
				pk.kind = 'scrap';
				pk.powerupId = 'repair';
				pk.life = 14;
			}
		}
		if (cleared % 2 === 0) {
			const pt = pools.acquire(pools.particles);
			if (pt) {
				pt.x = eb.x;
				pt.y = eb.y;
				pt.prevX = eb.x;
				pt.prevY = eb.y;
				pt.vx = (rng() - 0.5) * 90;
				pt.vy = (rng() - 0.5) * 90;
				pt.size = 2.6;
				pt.color = '#e8cb80';
				pt.life = 0.28;
				pt.maxLife = 0.28;
				pt.dragRate = 4;
			}
		}
		eb.active = false;
		cleared += 1;
	}
	pools.clearPool(pools.beams);
	void color;
	return cleared;
}

export function isBossInvulnerable(boss: EnemySlot): boolean {
	return (
		boss.bossState === 'ENTERING' ||
		boss.bossState === 'PHASE_TRANSITION' ||
		boss.bossState === 'DEFEATING' ||
		boss.bossState === 'DEFEATED' ||
		boss.y < boss.targetY
	);
}

export function stepBossAI(
	boss: EnemySlot,
	player: PlayerState,
	diff: DifficultySpec,
	dt: number,
	slowMult: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	activeCount: number,
	onSpawnSwarmer: (x: number, y: number) => void,
	onBossPhaseBanner: (name: string, phase: number) => void
): void {
	if (!boss.bossState) boss.bossState = boss.y < boss.targetY ? 'ENTERING' : 'ACTIVE';

	if (boss.bossState === 'ENTERING') {
		boss.y += 95 * dt;
		if (boss.y >= boss.targetY) {
			boss.y = boss.targetY;
			boss.bossState = 'ACTIVE';
		}
		return;
	}

	if (boss.bossState === 'PHASE_TRANSITION') {
		boss.phaseTransitionTimer = Math.max(0, (boss.phaseTransitionTimer ?? 0) - dt);
		if (boss.phaseTransitionTimer <= 0) {
			boss.bossState = 'ACTIVE';
		}
		return;
	}

	if (boss.bossState === 'DEFEATING' || boss.bossState === 'DEFEATED') {
		return;
	}

	const hpRatio = boss.hp / Math.max(1, boss.maxHp);
	const targetPhase =
		boss.maxPhases === 3 ? (hpRatio <= 0.3 ? 3 : hpRatio <= 0.65 ? 2 : 1) : hpRatio <= 0.5 ? 2 : 1;

	// Step sequentially (never skip Phase 2 -> Phase 3 on massive burst damage)
	if (targetPhase > boss.phaseNum) {
		const nextPhase = boss.phaseNum + 1;
		boss.phaseNum = nextPhase;
		boss.bossState = 'PHASE_TRANSITION';
		boss.phaseTransitionTimer = 1.2;
		boss.flashTimer = 0.4;
		ev.bossPhaseShift = true;
		addShake(ev, 13, 0.38);
		addFlash(ev, 0.28, boss.color);
		cancelEnemyBulletsForBoss(pools, rng, boss.color);
		spawnShockwave(pools, boss.x, boss.y, 240, boss.color, 0.55, 6.5);
		onBossPhaseBanner(boss.name, nextPhase);
		const pSlot = pools.acquire(pools.pickups);
		if (pSlot) {
			const ang = rng() * Math.PI * 2;
			pSlot.x = boss.x;
			pSlot.y = boss.y + 42;
			pSlot.prevX = pSlot.x;
			pSlot.prevY = pSlot.y;
			pSlot.vx = Math.cos(ang) * 45;
			pSlot.vy = Math.sin(ang) * 45;
			pSlot.value = 0;
			pSlot.kind = 'powerup';
			pSlot.powerupId = POWERUP_ORDER[Math.floor(rng() * POWERUP_ORDER.length)];
			pSlot.life = 22;
		}
		return;
	}

	const phaseSpeed = 1 + (boss.phaseNum - 1) * 0.38;
	boss.x = NEBULA_WORLD_W * 0.5 + Math.sin(boss.phase * 0.62 * phaseSpeed) * 215;
	boss.y = boss.targetY + Math.cos(boss.phase * 1.15) * 18;

	if (boss.turretCount > 0) {
		stepBossTurret(boss, boss.turret0, player, diff, dt, slowMult, pools, ev);
		stepBossTurret(boss, boss.turret1, player, diff, dt, slowMult, pools, ev);
	}

	if (
		(boss.bossId === 'omega' || boss.bossId === 'leviathan' || boss.bossId === 'citadel') &&
		boss.phaseNum >= 2
	) {
		boss.beamCooldown -= dt * slowMult;
		if (boss.beamCooldown <= 0) {
			boss.beamCooldown = boss.phaseNum === 3 ? 4.4 : 5.8;
			ev.bossLaserCharge = true;
			const baseAngle = Math.PI * 0.5;
			if (boss.bossId === 'omega' || boss.bossId === 'leviathan') {
				const color = boss.bossId === 'leviathan' ? '#a98cc9' : '#c48cb8';
				spawnBeam(pools, -96, 62, baseAngle - 0.36, 0.42, color);
				spawnBeam(pools, 96, 62, baseAngle + 0.36, -0.42, color);
			} else {
				spawnBeam(pools, 0, 52, baseAngle - 0.45, 0.65, '#d4ab4e');
			}
		}
	}

	boss.fireTimer -= dt * slowMult * phaseSpeed * diff.fireRateMult;
	if (boss.fireTimer <= 0) {
		fireBossPattern(boss, player, diff, pools, rng, ev, activeCount, onSpawnSwarmer);
	}
}

function fireBossPattern(
	boss: EnemySlot,
	player: PlayerState,
	diff: DifficultySpec,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	activeCount: number,
	onSpawnSwarmer: (x: number, y: number) => void
): void {
	// Loop-guarded pattern selection so destroying all turrets can never stall the rotation
	const turretsAlive = boss.turret0.hp > 0 || boss.turret1.hp > 0;
	let pat = boss.patternIndex % 4;
	for (let tries = 0; tries < 4; tries += 1) {
		pat = boss.patternIndex % 4;
		boss.patternIndex += 1;
		// Skip wide flank curtain (pat 2) if boss had turrets and both are destroyed
		if (pat === 2 && boss.turretCount > 0 && !turretsAlive) continue;
		break;
	}
	const bSpd = diff.bulletSpeedMult;
	ev.enemySpreadShot = true;

	if (pat === 0) {
		const count = 12 + boss.phaseNum * 4;
		const offset = boss.phase * 0.55;
		for (let i = 0; i < count; i += 1) {
			const ang = (i / count) * Math.PI * 2 + offset;
			spawnEnemyBullet(
				pools,
				boss.x,
				boss.y + 22,
				Math.cos(ang) * 260 * bSpd,
				Math.sin(ang) * 260 * bSpd,
				14,
				boss.color,
				5.5
			);
		}
		boss.fireTimer = 1.15;
	} else if (pat === 1) {
		const baseAng = Math.atan2(player.y - boss.y, player.x - boss.x);
		const n = 2 + boss.phaseNum;
		for (let i = -n; i <= n; i += 1) {
			const ang = baseAng + i * 0.11;
			spawnEnemyBullet(
				pools,
				boss.x,
				boss.y + 30,
				Math.cos(ang) * 345 * bSpd,
				Math.sin(ang) * 345 * bSpd,
				15,
				'#d49a4c',
				6
			);
		}
		boss.fireTimer = 1.0;
	} else if (pat === 2) {
		for (let i = -4; i <= 4; i += 1) {
			spawnEnemyBullet(pools, boss.x + i * 26, boss.y + 34, i * 24, 300 * bSpd, 14, '#d66970', 5.5);
		}
		boss.fireTimer = 1.2;
	} else {
		const count = 10 + boss.phaseNum * 3;
		for (let i = 0; i < count; i += 1) {
			const ang = (i / count) * Math.PI * 2 - boss.phase * 0.7;
			spawnEnemyBullet(
				pools,
				boss.x,
				boss.y + 18,
				Math.cos(ang) * 225 * bSpd,
				Math.sin(ang) * 225 * bSpd,
				14,
				'#68c3c9',
				5.5
			);
			spawnEnemyBullet(
				pools,
				boss.x,
				boss.y + 18,
				Math.cos(ang + 0.14) * 315 * bSpd,
				Math.sin(ang + 0.14) * 315 * bSpd,
				14,
				boss.color,
				4.8
			);
		}
		if (boss.phaseNum >= 2 && activeCount < 7) {
			onSpawnSwarmer(boss.x + (rng() * 140 - 70), boss.y + 40);
		}
		boss.fireTimer = 1.3;
	}
}
