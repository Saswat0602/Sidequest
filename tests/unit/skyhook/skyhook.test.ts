import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/platform/auth/client-auth.svelte.js', () => ({
	authState: {
		user: null,
		guestActive: true,
		online: false
	}
}));
import {
	getSkyhookCourse,
	isSkyhookCourseId,
	SKYHOOK_COURSES,
	type SkyhookCourseDefinition,
	type SkyhookCourseId
} from '#lib/games/skyhook/game/courses.js';
import {
	computeMinimumCourseDurationMs,
	computeSkyhookArcPoints,
	evalAnchorPosition,
	evalHazardCenter,
	evaluateSkyhookMedal,
	formatSkyhookSplitDelta,
	formatSkyhookTime,
	getCourseSplitX,
	getHazardPulseState,
	isPlausibleCourseClearTime,
	selectBestAnchorCandidate
} from '#lib/games/skyhook/game/rules.js';
import {
	clearSkyhookGuestGhosts,
	computePbSplitTimes,
	isValidSkyhookGhost,
	MAX_SKYHOOK_GHOST_SAMPLES,
	SKYHOOK_GHOST_EPOCH_KEY,
	SkyhookGhostController,
	type SkyhookGhostPose
} from '#lib/games/skyhook/progression/ghost.js';
import {
	createDefaultSkyhookSave,
	createSkyhookScoreSubmission,
	extractSkyhookMetrics,
	mergeSkyhookSaves,
	parseSkyhookSave,
	recordSkyhookCourseClear,
	skyhookSaveDescriptor
} from '#lib/games/skyhook/progression/save.js';
import type { SkyhookGhostSample } from '#lib/games/skyhook/progression/types.js';
import {
	ensureRapier2dReady,
	SkyhookRapierWorld,
	type SkyhookPhysicsSnapshot,
	type SkyhookStepEvents
} from '#lib/games/skyhook/renderer/rapier-world.js';
import { FIXED_DT } from '#lib/platform/loop.js';
import type { StorageLike } from '#lib/platform/storage/json-storage.js';
import { REPLAY_SCHEMA_VERSION, type StoredReplayRecord } from '#lib/platform/storage/replay-db.js';
import { skyhookServerPlugin } from '#lib/server/games/skyhook-plugin.js';

const ALL_COURSE_IDS: readonly SkyhookCourseId[] = [
	'windmill-span',
	'clockwork-viaduct',
	'summit-relay',
	'breeze-canyon',
	'pendulum-foundry',
	'spire-gauntlet',
	'monsoon-relay',
	'crane-yard',
	'frostline-chute',
	'pulse-conduit',
	'zero-g-causeway',
	'apex-citadel'
];

function createEmptySnapshot(): SkyhookPhysicsSnapshot {
	return {
		prevX: 0,
		prevY: 0,
		currX: 0,
		currY: 0,
		vx: 0,
		vy: 0,
		speedMps: 0,
		elapsedSeconds: 0,
		hookChains: 0,
		activeAnchor: null,
		activeAnchorIndex: -1,
		candidateAnchor: null,
		ropeLength: 0,
		bodyCount: 0,
		inUpdraft: false,
		gravityScale: 1,
		relicMask: 0,
		anchorTimers: new Float64Array(0),
		anchorBroken: new Uint8Array(0)
	};
}

function createEmptyStepEvents(): SkyhookStepEvents {
	return {
		latchedAnchorId: null,
		releasedHook: false,
		boosted: false,
		bounced: false,
		inUpdraft: false,
		anchorBroke: false,
		relicCollected: false,
		crashed: false,
		finished: false
	};
}

function createMemoryStorage(): { storage: StorageLike; data: Map<string, string> } {
	const data = new Map<string, string>();
	const storage: StorageLike = {
		getItem: (key) => data.get(key) ?? null,
		setItem: (key, value) => {
			data.set(key, value);
		},
		removeItem: (key) => {
			data.delete(key);
		}
	};
	return { storage, data };
}

function makeCourseFixture(
	overrides: Partial<SkyhookCourseDefinition> = {}
): SkyhookCourseDefinition {
	return {
		id: 'windmill-span',
		levelNumber: 1,
		chapter: 'valley-line',
		biome: 'meadow',
		mechanics: [],
		name: 'Fixture Course',
		tagline: 'Deterministic test track',
		start: { x: 0, y: 10 },
		initialVelocity: { x: 10, y: 0 },
		finishX: 90,
		finishY: 10,
		finishRadius: 3,
		floorY: 30,
		ceilingY: -20,
		hookRange: 18,
		parTimes: { gold: 7, silver: 10, bronze: 14 },
		anchors: [{ id: 'a1', x: 8, y: 2 }],
		boostRings: [],
		bouncePads: [],
		hazards: [],
		updrafts: [],
		gravityZones: [],
		relics: [],
		...overrides
	};
}

describe('Skyhook Pure Simulation, Progression & Server Plugin', () => {
	afterEach(() => {
		clearSkyhookGuestGhosts();
	});

	it('validates all 12 courses, par medals, anchor selection, and plausible clear bounds', () => {
		expect(SKYHOOK_COURSES).toHaveLength(12);
		expect(SKYHOOK_COURSES.map((c) => c.id)).toEqual(ALL_COURSE_IDS);

		for (const courseId of ALL_COURSE_IDS) {
			expect(isSkyhookCourseId(courseId)).toBe(true);
			const course = getSkyhookCourse(courseId);
			expect(course.id).toBe(courseId);
			expect(course.parTimes.gold).toBeLessThan(course.parTimes.silver);
			expect(course.parTimes.silver).toBeLessThan(course.parTimes.bronze);
			expect(course.anchors.length).toBeGreaterThanOrEqual(6);
			expect(computeMinimumCourseDurationMs(courseId)).toBeGreaterThanOrEqual(2200);
			expect(isPlausibleCourseClearTime(courseId, 0.5)).toBe(false);
			expect(isPlausibleCourseClearTime(courseId, course.parTimes.gold + 0.5)).toBe(true);
		}

		expect(isSkyhookCourseId('unknown')).toBe(false);
		expect(getSkyhookCourse('breeze-canyon').updrafts.length).toBeGreaterThan(0);
		expect(
			getSkyhookCourse('pendulum-foundry').anchors.some((a) => (a.breakawaySec ?? 0) > 0)
		).toBe(true);
		expect(getSkyhookCourse('spire-gauntlet').anchors.some((a) => (a.breakawaySec ?? 0) > 0)).toBe(
			true
		);

		const course = getSkyhookCourse('windmill-span');
		expect(evaluateSkyhookMedal(6.8, course.parTimes)).toBe('gold');
		expect(evaluateSkyhookMedal(8.9, course.parTimes)).toBe('silver');
		expect(evaluateSkyhookMedal(12.2, course.parTimes)).toBe('bronze');
		expect(evaluateSkyhookMedal(25, course.parTimes)).toBe('none');
		expect(formatSkyhookTime(8.5)).toBe('8.50s');
		expect(formatSkyhookSplitDelta(-0.24)).toBe('-0.24s');
		expect(formatSkyhookSplitDelta(0.31)).toBe('+0.31s');
		expect(computeSkyhookArcPoints('gold', 5)).toBe(325);

		const pick = selectBestAnchorCandidate(course, 11, 8, 12);
		expect(pick?.anchor.id).toBe('w1');

		const brokenMask = new Uint8Array(course.anchors.length);
		brokenMask[0] = 1;
		const nextPick = selectBestAnchorCandidate(course, 14, 8, 12, brokenMask);
		expect(nextPick?.anchor.id).toBe('w2');
	});

	it('evaluates deterministic hazard oscillation resetting at t = 0', () => {
		const staticBeam = { id: 'static', x: 30, y: 12, halfW: 1, halfH: 2 };
		const movingBeam = {
			id: 'moving',
			x: 50,
			y: 13,
			halfW: 1.1,
			halfH: 2.2,
			ampX: 2.5,
			ampY: -3.0,
			freqHz: 0.5,
			phaseOffset: 0
		};
		const out = { x: 0, y: 0 };

		evalHazardCenter(staticBeam, 4.25, out);
		expect(out).toEqual({ x: 30, y: 12 });

		evalHazardCenter(movingBeam, 0, out);
		expect(out.x).toBeCloseTo(50, 6);
		expect(out.y).toBeCloseTo(13, 6);

		// At t = 0.5s with freqHz = 0.5 -> sin(pi/2) = 1
		evalHazardCenter(movingBeam, 0.5, out);
		expect(out.x).toBeCloseTo(52.5, 6);
		expect(out.y).toBeCloseTo(10.0, 6);

		// At t = 1.5s with freqHz = 0.5 -> sin(3*pi/2) = -1
		evalHazardCenter(movingBeam, 1.5, out);
		expect(out.x).toBeCloseTo(47.5, 6);
		expect(out.y).toBeCloseTo(16.0, 6);

		// Restarting to t = 0 restores exact origin
		evalHazardCenter(movingBeam, 0, out);
		expect(out.x).toBeCloseTo(50, 6);
		expect(out.y).toBeCloseTo(13, 6);
	});

	it('merges saves, parses legacy 3-course payloads safely, and stays well under 64 KB', () => {
		const base = createDefaultSkyhookSave();
		expect(Object.keys(base.records).sort()).toEqual([...ALL_COURSE_IDS].sort());

		const clearedLocal = recordSkyhookCourseClear(base, 'windmill-span', 8.4).save;
		const clearedCloud = recordSkyhookCourseClear(base, 'clockwork-viaduct', 8.2).save;

		// Legacy 3-course payload (missing breeze-canyon, pendulum-foundry, spire-gauntlet & schemaVersion)
		const parsedLegacy = parseSkyhookSave({
			selectedCourseId: 'summit-relay',
			muted: true,
			records: {
				'windmill-span': clearedLocal.records['windmill-span'],
				'clockwork-viaduct': { bestTimeSeconds: 9.1, medal: 'silver', clears: 2 },
				'summit-relay': { bestTimeSeconds: null, medal: 'none', clears: 0 }
			}
		});
		expect(parsedLegacy.selectedCourseId).toBe('summit-relay');
		expect(parsedLegacy.muted).toBe(true);
		expect(parsedLegacy.records['windmill-span'].bestTimeSeconds).toBe(8.4);
		expect(parsedLegacy.records['breeze-canyon']).toEqual({
			bestTimeSeconds: null,
			medal: 'none',
			clears: 0,
			relicMask: 0
		});
		expect(parsedLegacy.records['pendulum-foundry']).toEqual({
			bestTimeSeconds: null,
			medal: 'none',
			clears: 0,
			relicMask: 0
		});
		expect(parsedLegacy.records['spire-gauntlet']).toEqual({
			bestTimeSeconds: null,
			medal: 'none',
			clears: 0,
			relicMask: 0
		});

		const merged = mergeSkyhookSaves(clearedLocal, clearedCloud);
		expect(merged.records['windmill-span'].bestTimeSeconds).toBe(8.4);
		expect(merged.records['windmill-span'].medal).toBe('silver');
		expect(merged.records['clockwork-viaduct'].medal).toBe('gold');
		expect(skyhookSaveDescriptor.summarize(merged)).toContain('2 course clears');

		const metrics = extractSkyhookMetrics(merged);
		expect(metrics.bestScore).toBe('8.20s');
		expect(metrics.stars).toBe(5);
		expect(metrics.unlockedLevel).toBe(3);
		expect(metrics.plays).toBe(2);

		let fullSave = merged;
		for (const courseId of ALL_COURSE_IDS) {
			fullSave = recordSkyhookCourseClear(fullSave, courseId, 9.5).save;
		}
		expect(Buffer.byteLength(JSON.stringify(fullSave), 'utf8')).toBeLessThan(64 * 1024);
	});

	it('validates all 6 courses and rejects unknown courses or forged fast times on the server', () => {
		for (const courseId of ALL_COURSE_IDS) {
			const course = getSkyhookCourse(courseId);
			const submission = createSkyhookScoreSubmission({
				courseId,
				timeSeconds: course.parTimes.gold,
				hookChains: 5,
				runToken: 'tok_abc'
			});
			const accepted = skyhookServerPlugin.validateScore(submission);
			expect(accepted).not.toBeNull();
			expect(accepted?.boardKey).toBe(courseId);
			expect(accepted?.pointsEarned).toBe(120);
			if (accepted) {
				expect(skyhookServerPlugin.getMinRunDurationMs?.(accepted)).toBe(
					computeMinimumCourseDurationMs(courseId)
				);
			}

			const forgedFastMs = computeMinimumCourseDurationMs(courseId) - 1;
			expect(
				skyhookServerPlugin.validateScore({
					boardKey: courseId,
					value: forgedFastMs,
					meta: { courseId, hookChains: 3 }
				})
			).toBeNull();
		}

		expect(
			skyhookServerPlugin.validateScore({
				boardKey: 'unknown-course',
				value: 10_000,
				meta: { courseId: 'unknown-course', hookChains: 3 }
			})
		).toBeNull();

		expect(
			skyhookServerPlugin.validateScore({
				boardKey: 'breeze-canyon',
				value: 10_000,
				meta: { courseId: 'windmill-span', hookChains: 3 }
			})
		).toBeNull();

		const reconciled = skyhookServerPlugin.reconcileState?.(createDefaultSkyhookSave(), null, [
			{
				gameSlug: 'skyhook',
				boardKey: 'spire-gauntlet',
				userId: 'u1',
				handle: 'pilot',
				direction: 'asc',
				value: 12_500,
				sortKey: 12_500,
				formattedValue: '12.50s',
				pointsEarned: 120,
				meta: { courseId: 'spire-gauntlet', medal: 'gold', hookChains: 7 },
				updatedAt: new Date()
			},
			{
				gameSlug: 'skyhook',
				boardKey: 'breeze-canyon',
				userId: 'u1',
				handle: 'pilot',
				direction: 'asc',
				value: 400,
				sortKey: 400,
				formattedValue: '0.40s',
				pointsEarned: 120,
				meta: { courseId: 'breeze-canyon', medal: 'gold', hookChains: 1 },
				updatedAt: new Date()
			}
		]);
		const reconciledSave = parseSkyhookSave(reconciled?.state);
		expect(reconciledSave.records['spire-gauntlet'].bestTimeSeconds).toBe(12.5);
		expect(reconciledSave.records['spire-gauntlet'].medal).toBe('gold');
		expect(reconciledSave.records['breeze-canyon'].bestTimeSeconds).toBeNull();

		const ranking = skyhookServerPlugin.computeRankingContribution([
			{
				gameSlug: 'skyhook',
				boardKey: 'windmill-span',
				userId: 'u1',
				handle: 'pilot',
				direction: 'asc',
				value: 7000,
				sortKey: 7000,
				formattedValue: '7.00s',
				pointsEarned: 120,
				meta: { courseId: 'windmill-span', medal: 'gold', hookChains: 5 },
				updatedAt: new Date()
			},
			{
				gameSlug: 'skyhook',
				boardKey: 'breeze-canyon',
				userId: 'u1',
				handle: 'pilot',
				direction: 'asc',
				value: 13_000,
				sortKey: 13_000,
				formattedValue: '13.00s',
				pointsEarned: 75,
				meta: { courseId: 'breeze-canyon', medal: 'silver', hookChains: 6 },
				updatedAt: new Date()
			}
		]);
		expect(ranking).toEqual({
			arcadePoints: 225,
			goldMedals: 1,
			silverMedals: 1,
			bronzeMedals: 0
		});
	});
});

describe('Skyhook Rapier2D Physics Mechanics', () => {
	it('steps moving hazards deterministically and resets hazard timing identically on restart', async () => {
		await ensureRapier2dReady();
		const course = makeCourseFixture({
			start: { x: 0, y: 10 },
			initialVelocity: { x: 10, y: 0 },
			anchors: [],
			hazards: [
				{
					id: 'osc',
					x: 5,
					y: 14,
					halfW: 1.5,
					halfH: 1.5,
					ampX: 0,
					ampY: -4,
					freqHz: 0.5,
					phaseOffset: 0
				}
			]
		});

		const runSequence = () => {
			const world = new SkyhookRapierWorld(course);
			const events = createEmptyStepEvents();
			const snap = createEmptySnapshot();
			let crashedAt = -1;
			try {
				for (let stepIdx = 0; stepIdx < 60; stepIdx += 1) {
					world.step(FIXED_DT, false, events);
					if (events.crashed) {
						crashedAt = stepIdx;
						world.readSnapshot(snap);
						break;
					}
				}
				return {
					crashedAt,
					elapsed: snap.elapsedSeconds,
					x: snap.currX,
					y: snap.currY
				};
			} finally {
				world.dispose();
			}
		};

		const firstRun = runSequence();
		const restartedRun = runSequence();
		expect(firstRun.crashedAt).toBeGreaterThan(0);
		expect(restartedRun).toEqual(firstRun);
	});

	it('lifts the player inside updraft zones and sets inUpdraft telemetry', async () => {
		await ensureRapier2dReady();
		const baseCourse = makeCourseFixture({
			start: { x: 10, y: 12 },
			initialVelocity: { x: 8, y: 0 },
			anchors: [],
			updrafts: []
		});
		const updraftCourse = makeCourseFixture({
			start: { x: 10, y: 12 },
			initialVelocity: { x: 8, y: 0 },
			anchors: [],
			updrafts: [{ id: 'u1', x: 14, y: 12, halfW: 10, halfH: 10, liftAccel: 35 }]
		});

		const baseWorld = new SkyhookRapierWorld(baseCourse);
		const updraftWorld = new SkyhookRapierWorld(updraftCourse);
		const baseEvents = createEmptyStepEvents();
		const updraftEvents = createEmptyStepEvents();
		const baseSnap = createEmptySnapshot();
		const updraftSnap = createEmptySnapshot();

		try {
			let sawUpdraftEvent = false;
			for (let i = 0; i < 20; i += 1) {
				baseWorld.step(FIXED_DT, false, baseEvents);
				updraftWorld.step(FIXED_DT, false, updraftEvents);
				if (updraftEvents.inUpdraft) sawUpdraftEvent = true;
			}
			baseWorld.readSnapshot(baseSnap);
			updraftWorld.readSnapshot(updraftSnap);

			expect(sawUpdraftEvent).toBe(true);
			expect(updraftSnap.inUpdraft).toBe(true);
			expect(updraftSnap.vy).toBeLessThan(baseSnap.vy);
			expect(updraftSnap.currY).toBeLessThan(baseSnap.currY);
		} finally {
			baseWorld.dispose();
			updraftWorld.dispose();
		}
	});

	it('detaches breakaway anchors after breakawaySec and restores them on restart', async () => {
		await ensureRapier2dReady();
		const course = makeCourseFixture({
			start: { x: 4, y: 10 },
			initialVelocity: { x: 6, y: 0 },
			anchors: [{ id: 'fragile', x: 9, y: 2, breakawaySec: 0.25 }]
		});

		const runBreakaway = () => {
			const world = new SkyhookRapierWorld(course);
			const events = createEmptyStepEvents();
			const snap = createEmptySnapshot();
			let latched = false;
			let brokeStep = -1;
			let reLatchedAfterBreak = false;
			try {
				for (let i = 0; i < 30; i += 1) {
					world.step(FIXED_DT, true, events);
					world.readSnapshot(snap);
					if (events.latchedAnchorId === 'fragile') {
						if (brokeStep === -1) latched = true;
						else reLatchedAfterBreak = true;
					}
					if (events.anchorBroke) brokeStep = i;
				}
				return {
					latched,
					brokeStep,
					reLatchedAfterBreak,
					brokenFlag: snap.anchorBroken[0],
					timerRemaining: snap.anchorTimers[0],
					activeAnchor: snap.activeAnchor
				};
			} finally {
				world.dispose();
			}
		};

		const firstAttempt = runBreakaway();
		expect(firstAttempt.latched).toBe(true);
		expect(firstAttempt.brokeStep).toBeGreaterThan(10);
		expect(firstAttempt.brokeStep).toBeLessThan(20);
		expect(firstAttempt.reLatchedAfterBreak).toBe(false);
		expect(firstAttempt.brokenFlag).toBe(1);
		expect(firstAttempt.timerRemaining).toBe(0);
		expect(firstAttempt.activeAnchor).toBeNull();

		// Rebuilding world (restart) restores breakaway anchor timer and state cleanly
		const restartedAttempt = runBreakaway();
		expect(restartedAttempt).toEqual(firstAttempt);
	});

	it('supports moving anchors, directional wind tunnels, turbo release boost, and gravity zones', async () => {
		await ensureRapier2dReady();
		const movingAnchor = { id: 'm1', x: 10, y: 2, ampX: 3, ampY: 1, freqHz: 0.5, phaseOffset: 0 };
		const posOut = { x: 0, y: 0 };
		evalAnchorPosition(movingAnchor, 0.5, posOut);
		expect(posOut.x).toBeCloseTo(13, 5);
		expect(posOut.y).toBeCloseTo(3, 5);

		// Directional wind accelerates horizontally
		const windCourse = makeCourseFixture({
			start: { x: 10, y: 12 },
			initialVelocity: { x: 6, y: 0 },
			anchors: [],
			updrafts: [
				{ id: 'w1', x: 14, y: 12, halfW: 12, halfH: 10, liftAccel: 0, forceX: 22, forceY: -18 }
			]
		});
		const windWorld = new SkyhookRapierWorld(windCourse);
		const events = createEmptyStepEvents();
		const snap = createEmptySnapshot();
		try {
			for (let i = 0; i < 15; i += 1) windWorld.step(FIXED_DT, false, events);
			windWorld.readSnapshot(snap);
			expect(snap.vx).toBeGreaterThan(8.5);
			expect(snap.inUpdraft).toBe(true);
		} finally {
			windWorld.dispose();
		}

		// Low-gravity zone slows downward fall vs default gravity
		const normalWorld = new SkyhookRapierWorld(
			makeCourseFixture({ start: { x: 10, y: 10 }, initialVelocity: { x: 6, y: 0 }, anchors: [] })
		);
		const lowGWorld = new SkyhookRapierWorld(
			makeCourseFixture({
				start: { x: 10, y: 10 },
				initialVelocity: { x: 6, y: 0 },
				anchors: [],
				gravityZones: [{ id: 'g1', x: 14, y: 10, halfW: 12, halfH: 12, gravityScale: 0.4 }]
			})
		);
		const nSnap = createEmptySnapshot();
		const lSnap = createEmptySnapshot();
		try {
			for (let i = 0; i < 20; i += 1) {
				normalWorld.step(FIXED_DT, false, events);
				lowGWorld.step(FIXED_DT, false, events);
			}
			normalWorld.readSnapshot(nSnap);
			lowGWorld.readSnapshot(lSnap);
			expect(lSnap.gravityScale).toBeCloseTo(0.4, 5);
			expect(lSnap.vy).toBeLessThan(nSnap.vy);
			expect(lSnap.currY).toBeLessThan(nSnap.currY);
		} finally {
			normalWorld.dispose();
			lowGWorld.dispose();
		}

		// Turbo anchor applies slingshot boost on release
		const baseAnchorWorld = new SkyhookRapierWorld(
			makeCourseFixture({
				start: { x: 4, y: 10 },
				initialVelocity: { x: 10, y: 0 },
				anchors: [{ id: 'a1', x: 10, y: 2 }]
			})
		);
		const turboAnchorWorld = new SkyhookRapierWorld(
			makeCourseFixture({
				start: { x: 4, y: 10 },
				initialVelocity: { x: 10, y: 0 },
				anchors: [{ id: 'a1', x: 10, y: 2, boostMultiplier: 1.4 }]
			})
		);
		try {
			for (let i = 0; i < 10; i += 1) {
				baseAnchorWorld.step(FIXED_DT, true, events);
				turboAnchorWorld.step(FIXED_DT, true, events);
			}
			baseAnchorWorld.step(FIXED_DT, false, events);
			turboAnchorWorld.step(FIXED_DT, false, events);
			baseAnchorWorld.readSnapshot(nSnap);
			turboAnchorWorld.readSnapshot(lSnap);
			expect(lSnap.speedMps).toBeGreaterThan(nSnap.speedMps + 2);
		} finally {
			baseAnchorWorld.dispose();
			turboAnchorWorld.dispose();
		}
	});

	it('cycles pulse gates between active/warning/off and collects relic cores into save bitmask', async () => {
		await ensureRapier2dReady();
		const gate = {
			id: 'p1',
			x: 10,
			y: 10,
			halfW: 2,
			halfH: 5,
			cycleSec: 2,
			activeRatio: 0.4,
			cyclePhase: 0
		};
		expect(getHazardPulseState(gate, 0.2)).toBe('active');
		expect(getHazardPulseState(gate, 1.0)).toBe('off');
		expect(getHazardPulseState(gate, 1.9)).toBe('warning');

		// Passing through a pulse gate while it is off does NOT crash and collects relic once
		const course = makeCourseFixture({
			start: { x: 2, y: 10 },
			initialVelocity: { x: 16, y: 0 },
			anchors: [],
			hazards: [{ ...gate, x: 5, cyclePhase: 1.0 }],
			relics: [
				{ id: 'r0', x: 4, y: 10, bitIndex: 0 },
				{ id: 'r1', x: 6, y: 10.2, bitIndex: 2 }
			]
		});
		const world = new SkyhookRapierWorld(course);
		const events = createEmptyStepEvents();
		const snap = createEmptySnapshot();
		try {
			let relicHits = 0;
			let crashed = false;
			for (let i = 0; i < 20; i += 1) {
				world.step(FIXED_DT, false, events);
				if (events.relicCollected) relicHits += 1;
				if (events.crashed) crashed = true;
			}
			world.readSnapshot(snap);
			expect(crashed).toBe(false);
			expect(relicHits).toBe(2);
			expect(snap.relicMask).toBe(0b101);
		} finally {
			world.dispose();
		}

		// Merging saves ORs relic bitmasks cleanly
		const base = createDefaultSkyhookSave();
		const runA = recordSkyhookCourseClear(base, 'windmill-span', 9.0, 0b001).save;
		const runB = recordSkyhookCourseClear(base, 'windmill-span', 10.0, 0b100).save;
		const merged = mergeSkyhookSaves(runA, runB);
		expect(merged.records['windmill-span'].relicMask).toBe(0b101);
	});

	it('constructs, steps, and disposes Rapier2D worlds cleanly across all 12 courses', async () => {
		await ensureRapier2dReady();
		const events = createEmptyStepEvents();
		const snap = createEmptySnapshot();

		for (const course of SKYHOOK_COURSES) {
			const world = new SkyhookRapierWorld(course);
			try {
				for (let i = 0; i < 10; i += 1) {
					world.step(FIXED_DT, i < 5, events);
				}
				world.readSnapshot(snap);
				expect(snap.elapsedSeconds).toBeCloseTo(10 * FIXED_DT, 5);
				expect(snap.bodyCount).toBeGreaterThanOrEqual(1 + course.anchors.length);
				expect(snap.currX).toBeGreaterThan(course.start.x);
			} finally {
				world.dispose();
			}
		}
	});
});

describe('Skyhook Owner-Scoped PB Ghost & Checkpoint Splits', () => {
	afterEach(() => {
		clearSkyhookGuestGhosts();
	});

	it('rejects corrupted ghost payloads and interpolates split times accurately', () => {
		const course = getSkyhookCourse('windmill-span');
		const samples: SkyhookGhostSample[] = [
			{ t: 0, x: course.start.x, y: 8 },
			{ t: 3, x: getCourseSplitX(course, 0), y: 7 },
			{ t: 6, x: getCourseSplitX(course, 1), y: 9 },
			{ t: 9, x: course.finishX, y: course.finishY }
		];
		expect(isValidSkyhookGhost(samples, 9)).toBe(true);
		const [s1, s2] = computePbSplitTimes(course, samples);
		expect(s1).toBeCloseTo(3, 4);
		expect(s2).toBeCloseTo(6, 4);

		expect(isValidSkyhookGhost(null, 9)).toBe(false);
		expect(isValidSkyhookGhost([{ t: 0, x: 0, y: 0 }], 9)).toBe(false);
		expect(
			isValidSkyhookGhost(
				[
					{ t: 2, x: 0, y: 0 },
					{ t: 1, x: 10, y: 0 }
				],
				9
			)
		).toBe(false);
		expect(
			isValidSkyhookGhost(
				[
					{ t: 0, x: Number.NaN, y: 0 },
					{ t: 1, x: 10, y: 0 }
				],
				9
			)
		).toBe(false);
		expect(
			isValidSkyhookGhost(
				Array.from({ length: MAX_SKYHOOK_GHOST_SAMPLES + 1 }, (_, i) => ({
					t: i * 0.05,
					x: i,
					y: 0
				})),
				100
			)
		).toBe(false);
	});

	it('degrades gracefully on denied IndexedDB/storage and corrupted stored ghosts', async () => {
		const course = getSkyhookCourse('windmill-span');
		const throwingStorage: StorageLike = {
			getItem: () => {
				throw new Error('SecurityError: storage denied');
			},
			setItem: () => {
				throw new Error('QuotaExceededError');
			},
			removeItem: () => {
				throw new Error('SecurityError');
			}
		};

		const deniedGhost = new SkyhookGhostController('user-1', {
			getCurrentUserId: () => 'user-1',
			isGuestActive: () => false,
			getStorage: () => throwingStorage,
			loadReplay: () => Promise.reject(new Error('IDB blocked')),
			saveReplay: () => Promise.reject(new Error('IDB blocked'))
		});

		expect(await deniedGhost.loadCourseGhost(course)).toBe(false);
		deniedGhost.startRun(course);
		deniedGhost.recordStep(0, 4, course.start.x, getCourseSplitX(course, 0) + 1, 8);
		expect(await deniedGhost.finishRunAndMaybeSave(course, 8.5, course.finishX, 9)).toBe(false);
		expect(deniedGhost.getPbBestTime()).toBeNull();
		deniedGhost.dispose();

		const corruptedGhost = new SkyhookGhostController('user-1', {
			getCurrentUserId: () => 'user-1',
			isGuestActive: () => false,
			getStorage: () => throwingStorage,
			loadReplay: () =>
				Promise.resolve({
					schemaVersion: REPLAY_SCHEMA_VERSION,
					key: 'user-1::skyhook::windmill-span',
					ownerId: 'user-1',
					gameSlug: 'skyhook',
					boardKey: 'windmill-span',
					lapTimeSeconds: 9,
					updatedAt: Date.now(),
					samples: [{ t: 0, x: Number.NaN, y: 0 }]
				}),
			saveReplay: () => Promise.resolve(true)
		});
		expect(await corruptedGhost.loadCourseGhost(course)).toBe(false);
		const pose: SkyhookGhostPose = { visible: true, x: 99, y: 99 };
		corruptedGhost.samplePose(1, pose);
		expect(pose.visible).toBe(false);
		corruptedGhost.dispose();
	});

	it('isolates guest->auth->guest epochs and rejects foreign owner ghosts', async () => {
		const course = getSkyhookCourse('breeze-canyon');
		const { storage, data } = createMemoryStorage();
		let currentUserId: string | null = null;
		let guestActive = true;

		// 1. Guest A completes a run and records a guest PB ghost
		const guestA = new SkyhookGhostController(null, {
			getCurrentUserId: () => currentUserId,
			isGuestActive: () => guestActive,
			getStorage: () => storage
		});
		guestA.startRun(course);
		guestA.recordStep(0, 5, course.start.x, getCourseSplitX(course, 0), 9);
		guestA.recordStep(5, 10, getCourseSplitX(course, 0), getCourseSplitX(course, 1), 8);
		expect(await guestA.finishRunAndMaybeSave(course, 13.5, course.finishX, course.finishY)).toBe(
			true
		);
		expect(guestA.getPbBestTime()).toBe(13.5);
		expect(data.has(SKYHOOK_GHOST_EPOCH_KEY)).toBe(true);
		guestA.dispose();

		// 2. User signs in -> guest epoch is wiped and foreign owner records are rejected
		currentUserId = 'user-alpha';
		guestActive = false;
		const foreignLoadGhost = new SkyhookGhostController('user-alpha', {
			getCurrentUserId: () => currentUserId,
			isGuestActive: () => guestActive,
			getStorage: () => storage,
			loadReplay: () =>
				Promise.resolve({
					schemaVersion: REPLAY_SCHEMA_VERSION,
					key: 'user-beta::skyhook::breeze-canyon',
					ownerId: 'user-beta',
					gameSlug: 'skyhook',
					boardKey: 'breeze-canyon',
					lapTimeSeconds: 11.2,
					updatedAt: Date.now(),
					samples: [
						{ t: 0, x: course.start.x, y: 10 },
						{ t: 11.2, x: course.finishX, y: 7.5 }
					]
				})
		});
		expect(await foreignLoadGhost.loadCourseGhost(course)).toBe(false);
		expect(foreignLoadGhost.getPbBestTime()).toBeNull();
		expect(data.has(SKYHOOK_GHOST_EPOCH_KEY)).toBe(false);
		foreignLoadGhost.dispose();

		// 3. Logout -> Guest B enters fresh epoch and never sees Guest A's or user-alpha's ghost
		currentUserId = null;
		guestActive = true;
		const guestB = new SkyhookGhostController(null, {
			getCurrentUserId: () => currentUserId,
			isGuestActive: () => guestActive,
			getStorage: () => storage
		});
		expect(await guestB.loadCourseGhost(course)).toBe(false);
		expect(guestB.getPbBestTime()).toBeNull();
		guestB.dispose();
	});

	it('guards against stale async load/save writes and tracks checkpoint split deltas', async () => {
		const courseA = getSkyhookCourse('windmill-span');
		const courseB = getSkyhookCourse('clockwork-viaduct');
		const { storage } = createMemoryStorage();
		const remoteStore = new Map<string, StoredReplayRecord<SkyhookGhostSample>>();

		const staleLoad = Promise.withResolvers<StoredReplayRecord<SkyhookGhostSample> | null>();
		let staleLoadIssued = false;
		const slowSave = Promise.withResolvers<boolean>();
		let slowSaveMode = false;

		const controller = new SkyhookGhostController('pilot-1', {
			getCurrentUserId: () => 'pilot-1',
			isGuestActive: () => false,
			getStorage: () => storage,
			loadReplay: (ownerId, gameSlug, boardKey) => {
				if (boardKey === 'windmill-span' && !staleLoadIssued && !slowSaveMode) {
					staleLoadIssued = true;
					return staleLoad.promise;
				}
				return Promise.resolve(remoteStore.get(`${ownerId}::${gameSlug}::${boardKey}`) ?? null);
			},
			saveReplay: (rec) => {
				if (slowSaveMode) {
					return slowSave.promise;
				}
				const key = `${rec.ownerId}::${rec.gameSlug}::${rec.boardKey}`;
				remoteStore.set(key, {
					...rec,
					schemaVersion: REPLAY_SCHEMA_VERSION,
					key,
					updatedAt: Date.now()
				});
				return Promise.resolve(true);
			}
		});

		// Start loading courseA, then immediately switch to courseB before courseA resolves
		const loadAPromise = controller.loadCourseGhost(courseA);
		const loadBPromise = controller.loadCourseGhost(courseB);
		expect(await loadBPromise).toBe(false);
		staleLoad.resolve({
			schemaVersion: REPLAY_SCHEMA_VERSION,
			key: 'pilot-1::skyhook::windmill-span',
			ownerId: 'pilot-1',
			gameSlug: 'skyhook',
			boardKey: 'windmill-span',
			lapTimeSeconds: 7.5,
			updatedAt: Date.now(),
			samples: [
				{ t: 0, x: courseA.start.x, y: 8 },
				{ t: 7.5, x: courseA.finishX, y: 9 }
			]
		});
		expect(await loadAPromise).toBe(false);
		expect(controller.getPbBestTime()).toBeNull();

		// Save an initial 10.0s PB on courseA, then check split deltas on a faster 8.0s run
		controller.startRun(courseA);
		controller.recordStep(0, 3.0, courseA.start.x, getCourseSplitX(courseA, 0), 8);
		controller.recordStep(3.0, 6.0, getCourseSplitX(courseA, 0), getCourseSplitX(courseA, 1), 8);
		expect(
			await controller.finishRunAndMaybeSave(courseA, 10.0, courseA.finishX, courseA.finishY)
		).toBe(true);
		expect(controller.getPbBestTime()).toBe(10.0);

		expect(await controller.loadCourseGhost(courseA)).toBe(true);
		controller.startRun(courseA);
		const pose: SkyhookGhostPose = { visible: false, x: 0, y: 0 };
		controller.samplePose(1.5, pose);
		expect(pose.visible).toBe(true);
		expect(pose.x).toBeCloseTo((courseA.start.x + getCourseSplitX(courseA, 0)) / 2, 3);

		const split1 = controller.recordStep(0, 2.2, courseA.start.x, getCourseSplitX(courseA, 0), 8);
		expect(split1?.splitIndex).toBe(0);
		expect(split1?.deltaSeconds).toBeCloseTo(-0.8, 3);

		const split2 = controller.recordStep(
			2.2,
			6.5,
			getCourseSplitX(courseA, 0),
			getCourseSplitX(courseA, 1),
			8
		);
		expect(split2?.splitIndex).toBe(1);
		expect(split2?.deltaSeconds).toBeCloseTo(0.5, 3);

		// Reset ghost cursor back to t = 0 on restart (startRun)
		controller.startRun(courseA);
		controller.samplePose(0, pose);
		expect(pose.visible).toBe(true);
		expect(pose.x).toBeCloseTo(courseA.start.x, 4);

		// Stale slower async save must not overwrite a newer faster PB save
		slowSaveMode = true;
		const slowerSavePromise = controller.finishRunAndMaybeSave(
			courseA,
			9.2,
			courseA.finishX,
			courseA.finishY
		);
		// Wait a microtask so slowerSavePromise hits saveReplay
		await Promise.resolve();
		await Promise.resolve();
		slowSaveMode = false;
		controller.startRun(courseA);
		controller.recordStep(0, 2.5, courseA.start.x, getCourseSplitX(courseA, 0), 8);
		expect(
			await controller.finishRunAndMaybeSave(courseA, 7.8, courseA.finishX, courseA.finishY)
		).toBe(true);
		expect(controller.getPbBestTime()).toBe(7.8);

		slowSave.resolve(true);
		expect(await slowerSavePromise).toBe(false);
		expect(controller.getPbBestTime()).toBe(7.8);
		controller.dispose();

		// Pending async save must also abort cleanly if owner changes or controller is disposed mid-flight
		let ownerId: string | null = 'pilot-1';
		const abandonedSave = Promise.withResolvers<boolean>();
		const disposedController = new SkyhookGhostController('pilot-1', {
			getCurrentUserId: () => ownerId,
			isGuestActive: () => false,
			getStorage: () => storage,
			loadReplay: () => Promise.resolve(null),
			saveReplay: () => abandonedSave.promise
		});
		disposedController.startRun(courseA);
		disposedController.recordStep(0, 3.0, courseA.start.x, getCourseSplitX(courseA, 0), 8);
		const abandonedPromise = disposedController.finishRunAndMaybeSave(
			courseA,
			9.5,
			courseA.finishX,
			courseA.finishY
		);
		await Promise.resolve();
		await Promise.resolve();
		ownerId = 'pilot-2';
		disposedController.dispose();
		abandonedSave.resolve(true);
		expect(await abandonedPromise).toBe(false);
		expect(disposedController.getPbBestTime()).toBeNull();
	});
});
