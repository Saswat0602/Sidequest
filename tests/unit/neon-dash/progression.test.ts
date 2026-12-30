import { expect, it } from 'vitest';
import { dashSaveDescriptor, dashScore } from '#lib/games/neon-dash/progression/save.js';
import { clearInputs } from '../../fixtures/neon-dash-replays.js';
import { neonDashPlugin } from '#lib/server/games/neon-dash-plugin.js';

it('merges best completion independently and uses the latest preferences', () => {
	const fromCloud = dashSaveDescriptor.parse({
		records: { 'neon-pulse': 99, 'gravity-shift': 20 },
		coins: { 'neon-pulse': 0b001 }
	});
	const fromDevice = dashSaveDescriptor.parse({
		color: 'mint',
		muted: true,
		records: { 'neon-pulse': 30, 'gravity-shift': 86 },
		coins: { 'neon-pulse': 0b100, 'gravity-shift': 0b010 }
	});
	expect(dashSaveDescriptor.merge(fromDevice, fromCloud)).toEqual({
		schemaVersion: 2,
		color: 'mint',
		muted: true,
		records: {
			...dashSaveDescriptor.createDefault().records,
			'neon-pulse': 99,
			'gravity-shift': 86
		},
		coins: {
			...dashSaveDescriptor.createDefault().coins,
			'neon-pulse': 0b101,
			'gravity-shift': 0b010
		}
	});
	expect(fromCloud.schemaVersion).toBe(2);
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

it('verifies deterministic clear replays and enforces realistic physical stage durations', () => {
	const pulseEvents = clearInputs[0].flatMap((tick) => [tick * 2 + 1, tick * 2]);
	const shiftEvents = clearInputs[1].flatMap((tick) => [tick * 2 + 1, tick * 2]);

	const pulseClear = dashScore('neon-pulse', 100, undefined, pulseEvents);
	const shiftClear = dashScore('gravity-shift', 100, undefined, shiftEvents);

	const pulseValidated = neonDashPlugin.validateScore(pulseClear);
	const shiftValidated = neonDashPlugin.validateScore(shiftClear);
	expect(pulseValidated).not.toBeNull();
	expect(shiftValidated).not.toBeNull();
	if (!pulseValidated || !shiftValidated) return;

	expect(neonDashPlugin.verifyReplay?.(pulseClear, pulseValidated)).toBe(true);
	expect(neonDashPlugin.verifyReplay?.(shiftClear, shiftValidated)).toBe(true);

	expect(neonDashPlugin.getMinRunDurationMs?.(pulseValidated)).toBeGreaterThan(18_500);
	expect(neonDashPlugin.getMinRunDurationMs?.(shiftValidated)).toBeGreaterThan(20_500);

	expect(neonDashPlugin.validateScore(dashScore('neon-pulse', 100, undefined, [1, 0]))).toBeNull();
	expect(neonDashPlugin.verifyReplay?.(dashScore('neon-pulse', 100), pulseValidated)).toBe(false);
});

it('migrates legacy unversioned Neon Dash saves onto schemaVersion 2 cleanly', () => {
	const legacy = dashSaveDescriptor.parse({
		color: 'rose',
		muted: false,
		records: { 'neon-pulse': 85, 'gravity-shift': 40 }
	});
	expect(legacy).toEqual({
		schemaVersion: 2,
		color: 'rose',
		muted: false,
		records: {
			'pulse-step': 0,
			'phase-shift': 0,
			'iron-tempo': 0,
			'hyper-grid': 0,
			'neon-pulse': 85,
			'gravity-shift': 40
		},
		coins: dashSaveDescriptor.createDefault().coins
	});
});

it('applies speed gates to ranked timing without scaling the earlier section', () => {
	const raw = dashScore('pulse-step', 100);
	const full = neonDashPlugin.validateScore(raw);
	const partial = neonDashPlugin.validateScore({ ...raw, value: 10 });
	expect(full && neonDashPlugin.getMinRunDurationMs?.(full)).toBe(18250);
	expect(partial && neonDashPlugin.getMinRunDurationMs?.(partial)).toBe(1716);
});
