import { expect, it } from 'vitest';
import { RunPerks, MAX_STACKS } from '#lib/games/shooter/game/perks.js';
import { createMulberry32 } from '#lib/games/shooter/game/rules.js';
import { createInitialPlayerSnapshot } from '#lib/games/shooter/game/pools.js';
import { getShooterArena } from '#lib/games/shooter/game/arenas.js';

it('repeats seeded drafts, bounds all four upgrades and clamps healing', () => {
	const a = new RunPerks(),
		b = new RunPerks();
	const player = createInitialPlayerSnapshot(getShooterArena('reactor'));
	player.hp = 1;
	const left = createMulberry32(39),
		right = createMulberry32(39);
	for (let i = 0; i < 100; i++) {
		a.offer(left);
		b.offer(right);
		expect(a.choices).toEqual(b.choices);
		expect(new Set(a.choices).size).toBe(3);
		a.choose(0, player);
		b.choose(0, player);
	}
	expect(a.levels).toEqual({
		capacity: MAX_STACKS,
		reload: MAX_STACKS,
		critical: MAX_STACKS,
		dash: MAX_STACKS,
		heal: 0
	});
	expect(player.hp).toBe(player.maxHp);
	expect(a.capacity(10)).toBe(18);
	expect(a.critBonus).toBe(1);
	expect(a.reloadScale).toBeCloseTo(0.52);
	expect(a.dashScale).toBeCloseTo(0.6);
});
