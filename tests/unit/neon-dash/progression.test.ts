import { expect, it } from 'vitest';
import { dashSaveDescriptor, dashScore } from '#lib/games/neon-dash/progression/save.js';
import { neonDashPlugin } from '#lib/server/games/neon-dash-plugin.js';

it('merges best completion independently and uses the latest preferences', () => {
	const fromCloud = dashSaveDescriptor.parse({
		records: { 'neon-pulse': 99, 'gravity-shift': 20 }
	});
	const fromDevice = dashSaveDescriptor.parse({
		color: 'mint',
		muted: true,
		records: { 'neon-pulse': 30, 'gravity-shift': 86 }
	});
	expect(dashSaveDescriptor.merge(fromDevice, fromCloud)).toEqual({
		color: 'mint',
		muted: true,
		records: { 'neon-pulse': 99, 'gravity-shift': 86 }
	});
});

it('validates stage scores and derives ranking fields on the server', () => {
	expect(
		neonDashPlugin.validateScore({
			...dashScore('gravity-shift', 100),
			direction: 'asc',
			formattedValue: 'fake'
		})
	).toEqual({
		boardKey: 'gravity-shift',
		direction: 'desc',
		value: 100,
		formattedValue: '100%',
		pointsEarned: 0,
		meta: { stageId: 'gravity-shift' }
	});
	for (const value of [-2, 0, 41.8, 105, Infinity, NaN]) {
		expect(neonDashPlugin.validateScore(dashScore('neon-pulse', value))).toBeNull();
	}
	expect(
		neonDashPlugin.validateScore({ ...dashScore('neon-pulse', 95), boardKey: 'gravity-shift' })
	).toBeNull();
});
