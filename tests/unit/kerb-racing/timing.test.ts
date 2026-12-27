import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '#lib/platform/loop.js';
import { LapTimer } from '#lib/games/kerb-racing/game/timing.js';

function simulateUniformLap(
	timer: LapTimer,
	steps: number
): {
	lapTime: number | null;
	sectorsCompleted: number[];
	isNewBest: boolean;
} {
	const sectorsCompleted: number[] = [];
	let lapTime: number | null = null;
	let isNewBest = false;

	let prevS = 0;
	for (let i = 1; i <= steps; i += 1) {
		const nextS = i === steps ? 0.001 : (i / steps) % 1;
		const res = timer.step(FIXED_DT, prevS, nextS);
		if (res.completedSector !== null) {
			sectorsCompleted.push(res.completedSector);
		}
		if (res.completedLapTime !== null) {
			lapTime = res.completedLapTime;
		}
		if (res.isNewBestLap) {
			isNewBest = true;
		}
		prevS = nextS;
	}
	return { lapTime, sectorsCompleted, isNewBest };
}

describe('LapTimer', () => {
	it('records deterministic lap and sector splits across ordered 3-sector crossings', () => {
		const timer = new LapTimer();
		const steps = 1800; // 30.0s exact at 60 Hz
		const run = simulateUniformLap(timer, steps);

		expect(run.sectorsCompleted).toEqual([1, 2, 3]);
		expect(run.lapTime).toBeCloseTo(steps * FIXED_DT, 6);
		expect(run.isNewBest).toBe(true);

		const snap = timer.getSnapshot(0.01);
		expect(snap.lap).toBe(2);
		expect(snap.bestLapTime).toBeCloseTo(30.0, 4);
		expect(snap.lastSectorSplits[0]).toBeCloseTo(10.0, 0);
		expect(snap.lastSectorSplits[1]).toBeCloseTo(10.0, 0);
		expect(snap.lastSectorSplits[2]).toBeCloseTo(10.0, 0);
	});

	it('rejects reverse start/finish crossings and skipped sector gates', () => {
		const timer = new LapTimer();

		// Reverse across start/finish line (0.02 -> 0.98 -> 0.95)
		timer.step(FIXED_DT, 0.02, 0.98);
		const reverseCross = timer.step(FIXED_DT, 0.98, 0.01);
		expect(reverseCross.completedLapTime).toBeNull();
		expect(timer.getSnapshot(0.01).lap).toBe(1);

		// Skip Sector 2 (jump from 0.40 straight to 0.90, then cross finish)
		timer.step(FIXED_DT, 0.1, 0.4); // passes Sector 1
		timer.step(FIXED_DT, 0.4, 0.9); // attempts to skip Sector 2
		const cheatedFinish = timer.step(FIXED_DT, 0.9, 0.02);
		expect(cheatedFinish.completedLapTime).toBeNull();
		expect(timer.getSnapshot(0.02).lap).toBe(1);
	});

	it('computes accurate negative and positive live deltas against best lap curve', () => {
		const timer = new LapTimer();
		// Baseline lap: 30s (1800 steps)
		simulateUniformLap(timer, 1800);

		// Lap 2 running faster: reach s = 0.5 in 720 steps (12s vs 15s reference -> ~ -3s delta)
		let prevS = 0.001;
		for (let i = 1; i <= 720; i += 1) {
			const nextS = (i / 1440) % 1;
			timer.step(FIXED_DT, prevS, nextS);
			prevS = nextS;
		}
		const fastDelta = timer.computeLiveDelta(prevS);
		expect(fastDelta).not.toBeNull();
		expect(fastDelta ?? 0).toBeLessThan(-2.5);

		// Now sit stationary until currentLapTime exceeds 20s -> positive delta
		for (let i = 0; i < 600; i += 1) {
			timer.step(FIXED_DT, prevS, prevS);
		}
		const slowDelta = timer.computeLiveDelta(prevS);
		expect(slowDelta ?? 0).toBeGreaterThan(5.0);
	});

	it('clears stale activeBins past restored progress on rewind and exposes currentSectorSplits', () => {
		const timer = new LapTimer();
		let prevS = 0;
		const savedState = {
			lap: 1,
			currentLapTime: 0,
			highestSector: 0 as 0 | 1 | 2,
			sector1Time: null as number | null,
			sector2Time: null as number | null
		};
		// Drive slowly to s = 0.72 (saving state at s = 0.40)
		for (let i = 1; i <= 1296; i += 1) {
			const nextS = (i / 1800) % 1;
			timer.step(FIXED_DT, prevS, nextS);
			if (i === 720) timer.copyActiveState(savedState);
			prevS = nextS;
		}
		expect(timer.getSnapshot(prevS).currentSectorSplits[0]).not.toBeNull();
		expect(timer.getSnapshot(prevS).currentSectorSplits[1]).not.toBeNull();

		// Rewind back to s = 0.40 and complete the remainder much faster (6s vs 9.6s)
		timer.restoreActiveState(savedState, 0.4);
		prevS = 0.4;
		for (let i = 1; i <= 360; i += 1) {
			const nextS = i === 360 ? 0.001 : 0.4 + (i / 360) * 0.6;
			timer.step(FIXED_DT, prevS, nextS);
			prevS = nextS;
		}
		const bestAfterRewind = timer.getSnapshot(0.01).bestLapTime;
		expect(bestAfterRewind).toBeCloseTo(18.0, 1);

		// On Lap 2 reaching s = 0.72 in 12s vs reference 15.2s (12s + 0.32/0.6*6s):
		// delta must be ~ -3.2s (if stale 21.6s bin remained, delta would be ~ -9.6s)
		prevS = 0.001;
		for (let i = 1; i <= 720; i += 1) {
			const nextS = (i / 1000) % 1;
			timer.step(FIXED_DT, prevS, nextS);
			prevS = nextS;
		}
		const delta = timer.computeLiveDelta(0.72);
		expect(delta).not.toBeNull();
		expect(delta ?? 0).toBeCloseTo(-3.2, 0);
	});
});
