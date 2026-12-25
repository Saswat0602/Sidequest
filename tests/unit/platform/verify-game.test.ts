import { describe, expect, it } from 'vitest';
import { resolveGameVerifyTargets } from '../../../scripts/verify-game.mjs';

describe('resolveGameVerifyTargets', () => {
	it('resolves game-scoped lint, unit, and e2e targets cleanly', () => {
		const present = new Set([
			'src/lib/games/nebula-dash',
			'tests/unit/nebula-dash',
			'tests/unit/server/nebula-dash-plugin.test.ts',
			'tests/e2e/nebula-dash',
			'src/lib/server/games/nebula-dash-plugin.ts'
		]);
		const targets = resolveGameVerifyTargets('nebula-dash', (p) => present.has(p));
		expect(targets.unitTargets).toEqual([
			'tests/unit/nebula-dash',
			'tests/unit/server/nebula-dash-plugin.test.ts'
		]);
		expect(targets.e2eTargets).toEqual(['tests/e2e/nebula-dash']);
		expect(targets.lintTargets).toContain('src/lib/server/games/nebula-dash-plugin.ts');
	});

	it('rejects invalid slugs and missing game directories', () => {
		expect(() => resolveGameVerifyTargets('../etc', () => true)).toThrow(/Invalid game slug/);
		expect(() => resolveGameVerifyTargets('nebula_dash', () => true)).toThrow(/Invalid game slug/);
		expect(() => resolveGameVerifyTargets('missing-game', () => false)).toThrow(
			/Game directory not found/
		);
	});
});
