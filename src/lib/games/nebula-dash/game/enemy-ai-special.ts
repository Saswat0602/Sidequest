import { spawnEnemyBullet } from '#lib/games/nebula-dash/game/bosses.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import type {
	DifficultySpec,
	EnemyKind,
	EnemySlot,
	PlayerState
} from '#lib/games/nebula-dash/game/types.js';

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

/**
 * Sentinel Shield halves frontal non-piercing damage unless bypassed by piercing rail/laser hits.
 */
export function applySentinelShieldMitigation(
	kind: EnemySlot['kind'],
	incomingDamage: number,
	isPiercing: boolean
): number {
	if (kind !== 'sentinel' || isPiercing) return incomingDamage;
	return incomingDamage * 0.5;
}

export function isSpecialEnemyKind(kind: EnemyKind): boolean {
	return kind === 'dart' || kind === 'sentinel' || kind === 'minelayer';
}

export function stepSpecialEnemyAI(
	e: EnemySlot,
	player: PlayerState,
	diff: DifficultySpec,
	effDt: number,
	slowMult: number,
	pools: NebulaPools,
	ev: NebulaFrameEvents,
	waveBulletMult = 1
): boolean {
	if (e.kind === 'dart') {
		// Tracks player X briefly during telegraph before accelerating straight down into a ram rush.
		if (e.telegraphTimer < 0.7) {
			e.telegraphTimer += effDt * slowMult;
			e.x += clamp(player.x - e.x, -210, 210) * 1.45 * effDt * slowMult;
			e.y += e.speed * 0.42 * effDt * slowMult;
			e.aimAngle = Math.PI * 0.5;
		} else {
			e.y += e.speed * 2.25 * effDt * slowMult;
		}
		return true;
	}

	if (e.kind === 'sentinel') {
		e.y += (e.y < 230 ? e.speed : 14) * effDt * slowMult;
		e.x += Math.sin(e.phase * 0.9) * 58 * effDt * slowMult;
		e.fireTimer -= effDt * slowMult;
		if (e.fireTimer <= 0 && e.y > 40) {
			e.fireTimer = e.fireRate;
			ev.enemySpreadShot = true;
			const spd = 250 * diff.bulletSpeedMult * waveBulletMult;
			spawnEnemyBullet(pools, e.x - 16, e.y + 18, -45 * waveBulletMult, spd, 13, '#68c3c9', 5.2);
			spawnEnemyBullet(pools, e.x + 16, e.y + 18, 45 * waveBulletMult, spd, 13, '#68c3c9', 5.2);
		}
		return true;
	}

	if (e.kind === 'minelayer') {
		e.y += e.speed * 0.72 * effDt * slowMult;
		e.x += Math.cos(e.phase * 0.7) * 118 * effDt * slowMult;
		e.fireTimer -= effDt * slowMult;
		if (e.fireTimer <= 0 && e.y > 55) {
			e.fireTimer = e.fireRate;
			ev.mineDeploy = true;
			spawnEnemyBullet(
				pools,
				e.x,
				e.y + 20,
				0,
				88 * diff.bulletSpeedMult * waveBulletMult,
				18,
				'#d49a4c',
				9,
				true
			);
		}
		return true;
	}

	return false;
}
