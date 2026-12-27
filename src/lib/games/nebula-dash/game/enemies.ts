import { spawnBurst } from '#lib/games/nebula-dash/game/abilities.js';
import { spawnEnemyBullet, stepBossAI } from '#lib/games/nebula-dash/game/bosses.js';
import { ENEMY_ARCHETYPES } from '#lib/games/nebula-dash/game/catalog.js';
import { stepSpecialEnemyAI } from '#lib/games/nebula-dash/game/enemy-ai-special.js';
import { sampleWavePathVx, sampleWavePathVyBoost } from '#lib/games/nebula-dash/game/wave-paths.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_H,
	NEBULA_WORLD_W,
	type BossSpec,
	type DifficultySpec,
	type EnemyKind,
	type EnemySlot,
	type PlayerState,
	type TurretState
} from '#lib/games/nebula-dash/game/types.js';

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

function expLerp(current: number, target: number, rate: number, dt: number): number {
	return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export { spawnEnemyBullet };

export interface WaveScaling {
	readonly hpMult: number;
	readonly speedMult: number;
	readonly fireRateMult: number;
	readonly bulletSpeedMult: number;
	readonly eliteBonus: number;
}

/**
 * Strictly monotonic per-wave difficulty scaling within and across sectors.
 * Because waveIndex is 0..2 inside campaign sectors, max wave bump is always smaller
 * than the next sector step so difficulty never dips on sector transitions.
 */
export function computeWaveScaling(sectorIndex: number, waveIndex: number): WaveScaling {
	const s = Math.max(0, sectorIndex);
	const w = Math.max(0, waveIndex);
	return {
		hpMult: 1 + s * 0.45 + w * 0.18,
		speedMult: 1 + Math.min(0.32, s * 0.05 + w * 0.02),
		fireRateMult: 1 + Math.min(0.75, s * 0.09 + w * 0.04),
		bulletSpeedMult: 1 + Math.min(0.35, s * 0.05 + w * 0.02),
		eliteBonus: Math.min(0.28, s * 0.045 + w * 0.02)
	};
}

export function spawnEnemy(
	pools: NebulaPools,
	uid: number,
	kind: EnemyKind,
	spawnX: number,
	spawnY: number,
	sectorIndex: number,
	diff: DifficultySpec,
	rng: () => number,
	waveIndex = 0
): EnemySlot | null {
	const slot = pools.acquire(pools.enemies);
	if (!slot) return null;
	const spec = ENEMY_ARCHETYPES[kind];
	const wave = computeWaveScaling(sectorIndex, waveIndex);
	const eliteChance = Math.min(0.65, diff.eliteChance + wave.eliteBonus);
	const isElite = kind !== 'swarmer' && rng() < eliteChance;
	const hpMult = wave.hpMult * diff.hpMult * (isElite ? 2.15 : 1);
	const hp = spec.hp * hpMult;
	const size = spec.size * (isElite ? 1.15 : 1);
	const x = clamp(spawnX, spec.radius + 20, NEBULA_WORLD_W - spec.radius - 20);

	slot.uid = uid;
	slot.kind = kind;
	slot.bossId = null;
	slot.sprite = spec.sprite;
	slot.name = kind;
	slot.x = x;
	slot.y = spawnY;
	slot.prevX = x;
	slot.prevY = spawnY;
	slot.vx = 0;
	slot.vy = spec.speed * wave.speedMult;
	slot.targetY = 180;
	slot.size = size;
	slot.drawW = size;
	slot.drawH = size;
	slot.radius = spec.radius * (isElite ? 1.14 : 1);
	slot.hp = hp;
	slot.maxHp = hp;
	slot.speed = spec.speed * wave.speedMult * (isElite ? 1.1 : 1);
	slot.score = Math.round(spec.score * (isElite ? 2.2 : 1) * diff.rewardMult);
	slot.scrap = Math.round(spec.scrap * (isElite ? 2.0 : 1));
	slot.color = isElite ? '#d49a4c' : spec.color;
	slot.fireRate = spec.fireRate / (diff.fireRateMult * wave.fireRateMult);
	slot.fireTimer = 0.28 + rng() * (slot.fireRate * 0.65);
	slot.beamCooldown = 5;
	slot.patternIndex = 0;
	slot.phaseNum = 1;
	slot.maxPhases = 1;
	slot.phase = rng() * Math.PI * 2;
	slot.prevAngle = 0;
	slot.angle = 0;
	slot.flashTimer = 0;
	slot.chillTimer = 0;
	slot.chillFactor = 0;
	slot.stunTimer = 0;
	slot.telegraphTimer = 0;
	slot.aimAngle = Math.PI * 0.5;
	slot.isElite = isElite;
	slot.isBoss = false;
	slot.pendingKill = false;
	slot.popupCooldown = 0;
	slot.pathKind = 'default';
	slot.pathOriginX = x;
	slot.pathAge = 0;
	slot.turretCount = 0;
	slot.turret0.hp = 0;
	slot.turret1.hp = 0;
	return slot;
}

function initTurret(t: TurretState, ox: number, maxHp: number, fireTimer: number): void {
	t.ox = ox;
	t.oy = -4;
	t.hp = maxHp;
	t.maxHp = maxHp;
	t.radius = 22;
	t.fireTimer = fireTimer;
	t.flashTimer = 0;
	t.recoilTimer = 0;
}

export function spawnBoss(
	pools: NebulaPools,
	uid: number,
	spec: BossSpec,
	sectorIndex: number,
	diff: DifficultySpec,
	ev: NebulaFrameEvents
): EnemySlot | null {
	const slot = pools.acquire(pools.enemies);
	if (!slot) return null;
	const scaledHp = Math.round(spec.hp * diff.hpMult * (1 + Math.max(0, sectorIndex - 1) * 0.08));

	slot.uid = uid;
	slot.kind = 'boss';
	slot.bossId = spec.id;
	slot.sprite = spec.sprite;
	slot.name = spec.name;
	slot.x = NEBULA_WORLD_W * 0.5;
	slot.y = -110;
	slot.prevX = slot.x;
	slot.prevY = slot.y;
	slot.vx = 0;
	slot.vy = 92;
	slot.targetY = 175;
	slot.size = spec.width;
	slot.drawW = spec.width;
	slot.drawH = spec.height;
	slot.radius = spec.width * 0.34;
	slot.hp = scaledHp;
	slot.maxHp = scaledHp;
	slot.speed = 92;
	slot.score = Math.round((3200 + sectorIndex * 1000) * diff.rewardMult);
	slot.scrap = spec.scrapReward;
	slot.color = spec.color;
	slot.fireRate = 1.2;
	slot.fireTimer = 1.2;
	slot.beamCooldown = 4.4;
	slot.patternIndex = 0;
	slot.phaseNum = 1;
	slot.maxPhases = spec.phases;
	slot.phase = 0;
	slot.prevAngle = 0;
	slot.angle = 0;
	slot.flashTimer = 0;
	slot.chillTimer = 0;
	slot.chillFactor = 0;
	slot.stunTimer = 0;
	slot.telegraphTimer = 0;
	slot.aimAngle = Math.PI * 0.5;
	slot.isElite = false;
	slot.isBoss = true;
	slot.pendingKill = false;
	slot.popupCooldown = 0;
	slot.bossState = 'ENTERING';
	slot.phaseTransitionTimer = 0;
	slot.defeatTimer = 0;
	if (spec.hasTurrets) {
		slot.turretCount = 2;
		const tHp = Math.round(scaledHp * 0.16);
		initTurret(slot.turret0, -78, tHp, 1.4);
		initTurret(slot.turret1, 78, tHp, 1.8);
	} else {
		slot.turretCount = 0;
		slot.turret0.hp = 0;
		slot.turret1.hp = 0;
	}
	ev.bossWarning = true;
	ev.bossSpawn = true;
	return slot;
}

export function stepEnemyAI(
	e: EnemySlot,
	player: PlayerState,
	diff: DifficultySpec,
	dt: number,
	effDt: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	nextUid: () => number,
	sectorIndex: number,
	activeCount: number,
	onBossPhaseBanner: (name: string, phase: number) => void,
	waveIndex = 0
): void {
	e.prevX = e.x;
	e.prevY = e.y;
	e.prevAngle = e.angle;

	if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
	if (e.chillTimer > 0) {
		e.chillTimer = Math.max(0, e.chillTimer - dt);
		if (e.chillTimer <= 0) e.chillFactor = 0;
	}
	if (e.stunTimer > 0) {
		e.stunTimer = Math.max(0, e.stunTimer - dt);
		return;
	}

	const slowMult = 1 - e.chillFactor;
	e.phase += effDt * 2.4 * slowMult;

	if (e.isBoss) {
		stepBossAI(
			e,
			player,
			diff,
			effDt,
			slowMult,
			pools,
			rng,
			ev,
			activeCount,
			(sx, sy) => spawnEnemy(pools, nextUid(), 'swarmer', sx, sy, sectorIndex, diff, rng),
			onBossPhaseBanner
		);
		return;
	}

	const wave = computeWaveScaling(sectorIndex, waveIndex);
	if (stepSpecialEnemyAI(e, player, diff, effDt, slowMult, pools, ev, wave.bulletSpeedMult)) {
		e.x = clamp(e.x, e.radius + 14, NEBULA_WORLD_W - e.radius - 14);
		return;
	}
	moveStandardEnemy(e, player, effDt, slowMult);
	e.x = clamp(e.x, e.radius + 14, NEBULA_WORLD_W - e.radius - 14);
	fireStandardEnemy(
		e,
		player,
		diff,
		effDt,
		slowMult,
		pools,
		rng,
		ev,
		nextUid,
		sectorIndex,
		activeCount,
		wave.bulletSpeedMult,
		waveIndex
	);
}

function moveStandardEnemy(
	e: EnemySlot,
	player: PlayerState,
	effDt: number,
	slowMult: number
): void {
	e.pathAge = (e.pathAge ?? 0) + effDt * slowMult;
	const pKind = e.pathKind ?? 'default';
	const pAge = e.pathAge;
	const vyBoost = sampleWavePathVyBoost(pKind, pAge);
	if (e.kind === 'scout') {
		e.y += e.speed * vyBoost * effDt * slowMult;
		const pathVx =
			pKind !== 'default'
				? sampleWavePathVx(pKind, e.pathOriginX ?? e.x, pAge, NEBULA_WORLD_W * 0.5, e.speed)
				: Math.sin(e.phase * 1.2) * 112;
		e.x += pathVx * effDt * slowMult;
	} else if (e.kind === 'interceptor') {
		e.y += e.speed * vyBoost * effDt * slowMult;
		const drift =
			pKind === 'v_wedge' || pKind === 'pincer_flank'
				? sampleWavePathVx(pKind, e.pathOriginX ?? e.x, pAge, NEBULA_WORLD_W * 0.5, e.speed)
				: clamp(player.x - e.x, -180, 180) * 1.25;
		e.x += drift * effDt * slowMult;
	} else if (e.kind === 'swarmer') {
		const ang = Math.atan2(player.y - e.y, player.x - e.x);
		e.vx = expLerp(e.vx, Math.cos(ang) * e.speed, 3.8, effDt);
		e.vy = expLerp(e.vy, Math.sin(ang) * e.speed * vyBoost, 3.8, effDt);
		e.x += e.vx * effDt * slowMult;
		e.y += e.vy * effDt * slowMult;
		e.angle = Math.atan2(e.vy, e.vx) - Math.PI * 0.5;
	} else if (e.kind === 'gunship') {
		e.y += (e.y < 245 ? e.speed : 20) * effDt * slowMult;
		e.x += Math.cos(e.phase * 0.85) * 82 * effDt * slowMult;
	} else if (e.kind === 'sniper') {
		e.y += (e.y < 205 ? e.speed : 12) * effDt * slowMult;
		e.aimAngle = Math.atan2(player.y - e.y, player.x - e.x);
	} else if (e.kind === 'carrier') {
		e.y += (e.y < 185 ? e.speed : 14) * effDt * slowMult;
		e.x += Math.sin(e.phase * 0.65) * 64 * effDt * slowMult;
	}
}

function fireStandardEnemy(
	e: EnemySlot,
	player: PlayerState,
	diff: DifficultySpec,
	effDt: number,
	slowMult: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents,
	nextUid: () => number,
	sectorIndex: number,
	activeCount: number,
	waveBulletMult = 1,
	waveIndex = 0
): void {
	const bSpd = diff.bulletSpeedMult * waveBulletMult;
	if (e.kind === 'sniper') {
		if (e.telegraphTimer > 0) {
			e.telegraphTimer -= effDt * slowMult;
			if (e.telegraphTimer <= 0) {
				const spd = 600 * bSpd;
				spawnEnemyBullet(
					pools,
					e.x,
					e.y + 14,
					Math.cos(e.aimAngle) * spd,
					Math.sin(e.aimAngle) * spd,
					20,
					'#d4ab4e',
					6
				);
				if (e.isElite || diff.id === 'nightmare') {
					spawnEnemyBullet(
						pools,
						e.x,
						e.y + 14,
						Math.cos(e.aimAngle - 0.08) * spd * 0.9,
						Math.sin(e.aimAngle - 0.08) * spd * 0.9,
						15,
						'#e8cb80',
						4.5
					);
					spawnEnemyBullet(
						pools,
						e.x,
						e.y + 14,
						Math.cos(e.aimAngle + 0.08) * spd * 0.9,
						Math.sin(e.aimAngle + 0.08) * spd * 0.9,
						15,
						'#e8cb80',
						4.5
					);
				}
				ev.sniperFire = true;
				e.fireTimer = e.fireRate;
			}
			return;
		}
		e.fireTimer -= effDt * slowMult;
		if (e.fireTimer <= 0 && e.y > 40) {
			e.telegraphTimer = diff.id === 'nightmare' ? 0.7 : 0.75;
			ev.sniperLock = true;
		}
		return;
	}

	e.fireTimer -= effDt * slowMult;
	if (e.fireTimer > 0 || e.y < 48 || e.y > NEBULA_WORLD_H * 0.74) return;
	e.fireTimer = e.fireRate * (0.85 + rng() * 0.3);

	if (e.kind === 'scout') {
		ev.enemyShot = true;
		spawnEnemyBullet(pools, e.x, e.y + 18, 0, 290 * bSpd, 11, '#7caae0', 4.5);
		if (e.isElite) {
			spawnEnemyBullet(pools, e.x - 10, e.y + 14, -55, 275 * bSpd, 11, '#d49a4c', 4.5);
			spawnEnemyBullet(pools, e.x + 10, e.y + 14, 55, 275 * bSpd, 11, '#d49a4c', 4.5);
		}
	} else if (e.kind === 'interceptor') {
		const ang = Math.atan2(player.y - e.y, player.x - e.x);
		const triple = e.isElite || diff.id === 'nightmare';
		ev.enemySpreadShot = triple;
		ev.enemyShot = !triple;
		spawnEnemyBullet(
			pools,
			e.x,
			e.y + 14,
			Math.cos(ang) * 340 * bSpd,
			Math.sin(ang) * 340 * bSpd,
			12,
			'#a98cc9',
			4.8
		);
		if (triple) {
			spawnEnemyBullet(
				pools,
				e.x,
				e.y + 14,
				Math.cos(ang - 0.14) * 340 * bSpd,
				Math.sin(ang - 0.14) * 340 * bSpd,
				12,
				'#a98cc9',
				4.8
			);
			spawnEnemyBullet(
				pools,
				e.x,
				e.y + 14,
				Math.cos(ang + 0.14) * 340 * bSpd,
				Math.sin(ang + 0.14) * 340 * bSpd,
				12,
				'#a98cc9',
				4.8
			);
		}
	} else if (e.kind === 'gunship') {
		ev.enemySpreadShot = true;
		const wide = e.isElite || diff.id !== 'veteran';
		const start = wide ? -2 : -1;
		const end = wide ? 2 : 1;
		const step = wide ? 0.18 : 0.26;
		for (let i = start; i <= end; i += 1) {
			const ang = Math.PI * 0.5 + i * step;
			spawnEnemyBullet(
				pools,
				e.x,
				e.y + 22,
				Math.cos(ang) * 275 * bSpd,
				Math.sin(ang) * 275 * bSpd,
				14,
				'#d66970',
				5.5
			);
		}
	} else if (e.kind === 'carrier') {
		ev.mineDeploy = true;
		spawnEnemyBullet(pools, e.x - 24, e.y + 24, -22, 118 * bSpd, 16, '#5fb4ad', 8, true);
		spawnEnemyBullet(pools, e.x + 24, e.y + 24, 22, 118 * bSpd, 16, '#5fb4ad', 8, true);
		if (activeCount < 20) {
			const sw = spawnEnemy(
				pools,
				nextUid(),
				'swarmer',
				e.x,
				e.y + 20,
				sectorIndex,
				diff,
				rng,
				waveIndex
			);
			if (sw) spawnBurst(pools, rng, e.x, e.y + 20, '#5fb4ad', 8, 95);
		}
	}
}
