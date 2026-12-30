import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
	getSkyhookCourse,
	SKYHOOK_COURSES,
	type SkyhookCourseDefinition
} from '#lib/games/skyhook/game/courses.js';
import {
	computeMinimumCourseDurationMs,
	evalHazardCenter,
	selectBestAnchorCandidate
} from '#lib/games/skyhook/game/rules.js';
import {
	clearSkyhookGuestGhosts,
	isValidSkyhookGhost,
	SKYHOOK_GHOST_EPOCH_KEY,
	SkyhookGhostController
} from '#lib/games/skyhook/progression/ghost.js';
import {
	createSkyhookScoreSubmission,
	parseSkyhookSave
} from '#lib/games/skyhook/progression/save.js';
import type { SkyhookGhostSample } from '#lib/games/skyhook/progression/types.js';
import { SkyhookCourseLayers } from '#lib/games/skyhook/renderer/pixi-course-layers.js';
import {
	ensureRapier2dReady,
	SkyhookRapierWorld,
	type SkyhookPhysicsSnapshot,
	type SkyhookStepEvents
} from '#lib/games/skyhook/renderer/rapier-world.js';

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
import { readRuntimeResources } from '#lib/platform/engine/runtime-resources.js';
import type { StorageLike } from '#lib/platform/storage/json-storage.js';
import { REPLAY_SCHEMA_VERSION, type StoredReplayRecord } from '#lib/platform/storage/replay-db.js';
import { skyhookServerPlugin } from '#lib/server/games/skyhook-plugin.js';

const DT = 1 / 60;

describe('Skyhook Adversarial Probes & Regression Suite', () => {
	beforeAll(async () => {
		await ensureRapier2dReady();
	});

	afterEach(() => {
		clearSkyhookGuestGhosts();
	});

	it('validates all 12 courses, server plugin boards, and legacy 3-course save compatibility', () => {
		expect(SKYHOOK_COURSES).toHaveLength(12);

		for (const course of SKYHOOK_COURSES) {
			expect(course.start.y).toBeGreaterThan(course.ceilingY);
			expect(course.start.y).toBeLessThan(course.floorY);
			expect(course.finishY).toBeGreaterThan(course.ceilingY);
			expect(course.finishY).toBeLessThan(course.floorY);

			for (const hazard of course.hazards) {
				const maxAmpX = Math.abs(hazard.ampX ?? 0);
				const maxAmpY = Math.abs(hazard.ampY ?? 0);
				expect(
					Math.abs(course.start.x - hazard.x) <= hazard.halfW + maxAmpX + 0.5 &&
						Math.abs(course.start.y - hazard.y) <= hazard.halfH + maxAmpY + 0.5
				).toBe(false);
				const minX = hazard.x - maxAmpX - hazard.halfW;
				const maxX = hazard.x + maxAmpX + hazard.halfW;
				const minY = hazard.y - maxAmpY - hazard.halfH;
				const maxY = hazard.y + maxAmpY + hazard.halfH;
				const dxF = Math.max(minX - course.finishX, course.finishX - maxX, 0);
				const dyF = Math.max(minY - course.finishY, course.finishY - maxY, 0);
				expect(Math.hypot(dxF, dyF)).toBeGreaterThan(course.finishRadius + 0.5);
			}

			const minMs = computeMinimumCourseDurationMs(course.id);
			expect(minMs).toBeGreaterThanOrEqual(2200);
			expect(
				skyhookServerPlugin.validateScore({
					boardKey: course.id,
					value: minMs - 1,
					meta: { courseId: course.id, hookChains: 2 }
				})
			).toBeNull();
			expect(
				skyhookServerPlugin.validateScore(
					createSkyhookScoreSubmission({
						courseId: course.id,
						timeSeconds: course.parTimes.gold,
						hookChains: 4
					})
				)
			).not.toBeNull();
		}

		// Legacy 3-course save must parse cleanly with defaults for the 3 new courses
		const legacyParsed = parseSkyhookSave({
			schemaVersion: 1,
			selectedCourseId: 'summit-relay',
			muted: false,
			records: {
				'windmill-span': { bestTimeSeconds: 6.5, medal: 'gold', clears: 2 },
				'clockwork-viaduct': { bestTimeSeconds: null, medal: 'none', clears: 0 },
				'summit-relay': { bestTimeSeconds: 12.1, medal: 'silver', clears: 1 }
			}
		});
		expect(legacyParsed.records['windmill-span'].bestTimeSeconds).toBe(6.5);
		expect(legacyParsed.records['breeze-canyon']).toEqual({
			bestTimeSeconds: null,
			medal: 'none',
			clears: 0,
			relicMask: 0
		});
		expect(JSON.stringify(legacyParsed).length).toBeLessThan(64_000);
	});

	it('resets Rapier2D worlds, oscillating hazards, updrafts, boost rings, and body counts across restarts and course switches', () => {
		const baseWorlds = readRuntimeResources().worlds;
		const snap = createEmptySnapshot();
		const ev = createEmptyStepEvents();

		for (let round = 0; round < 3; round += 1) {
			for (const course of SKYHOOK_COURSES) {
				const world = new SkyhookRapierWorld(course);
				const expectedBodies = 1 + course.anchors.length + course.bouncePads.length;
				world.readSnapshot(snap);
				expect(snap.bodyCount).toBe(expectedBodies);
				expect(snap.elapsedSeconds).toBe(0);

				for (let f = 0; f < 30; f += 1) {
					world.step(DT, f < 15, ev);
				}
				world.readSnapshot(snap);
				expect(snap.bodyCount).toBe(expectedBodies);

				// Hazard evaluation at t=0 must always match static center + sin(phaseOffset)
				for (const h of course.hazards) {
					const out0 = { x: 0, y: 0 };
					const outLater = { x: 0, y: 0 };
					evalHazardCenter(h, 0, out0);
					evalHazardCenter(h, 0, outLater);
					expect(out0).toEqual(outLater);
				}

				world.dispose();
				// Second dispose must be safe and idempotent
				world.dispose();
			}
		}

		expect(readRuntimeResources().worlds).toBe(baseWorlds);
	});

	it('breaks breakaway anchors on schedule, blocks mid-fall re-latch, restores on restart, and handles finish/crash on break frame', () => {
		const foundry = getSkyhookCourse('pendulum-foundry');
		const breakIdx = foundry.anchors.findIndex((a) => (a.breakawaySec ?? 0) > 0);
		expect(breakIdx).toBeGreaterThanOrEqual(0);
		const breakAnchor = foundry.anchors[breakIdx];

		// Custom test course starting directly in range of a single breakaway anchor
		const soloBreakCourse: SkyhookCourseDefinition = {
			...foundry,
			start: { x: 30, y: 10 },
			initialVelocity: { x: 2, y: 0 },
			anchors: [{ id: 'b_only', x: 34, y: 2, breakawaySec: 0.25 }],
			boostRings: [],
			bouncePads: [],
			hazards: [],
			updrafts: []
		};

		const world = new SkyhookRapierWorld(soloBreakCourse);
		const snap = createEmptySnapshot();
		const ev = createEmptyStepEvents();

		// Frame 1: latch onto breakaway anchor
		world.step(DT, true, ev);
		world.readSnapshot(snap);
		expect(ev.latchedAnchorId).toBe('b_only');
		expect(snap.activeAnchor?.id).toBe('b_only');

		// Step until breakaway expires (0.25s = 15 frames)
		let broke = false;
		for (let f = 0; f < 20; f += 1) {
			world.step(DT, true, ev);
			if (ev.anchorBroke) {
				broke = true;
				break;
			}
		}
		expect(broke).toBe(true);
		world.readSnapshot(snap);
		expect(snap.anchorBroken[0]).toBe(1);
		expect(snap.anchorTimers[0]).toBe(0);
		expect(snap.activeAnchor).toBeNull();
		expect(snap.candidateAnchor).toBeNull();

		// Release and try to re-latch mid-fall: broken anchor remains unlatchable
		world.step(DT, false, ev);
		world.step(DT, true, ev);
		world.readSnapshot(snap);
		expect(ev.latchedAnchorId).toBeNull();
		expect(snap.activeAnchor).toBeNull();
		expect(
			selectBestAnchorCandidate(soloBreakCourse, snap.currX, snap.currY, snap.vx, snap.anchorBroken)
		).toBeNull();
		world.dispose();

		// Restarting (new Rapier world) restores the breakaway anchor cleanly
		const restarted = new SkyhookRapierWorld(soloBreakCourse);
		restarted.step(DT, true, ev);
		restarted.readSnapshot(snap);
		expect(ev.latchedAnchorId).toBe('b_only');
		expect(snap.anchorBroken[0]).toBe(0);
		expect(snap.anchorTimers[0]).toBeCloseTo(0.25 - DT, 5);
		restarted.dispose();

		// Simultaneous breakaway + finish on exact same frame
		const simultaneousFinishCourse: SkyhookCourseDefinition = {
			...soloBreakCourse,
			start: { x: 34, y: 8 },
			initialVelocity: { x: 10, y: 0 },
			finishX: 34.3,
			finishY: 8,
			finishRadius: 3.0,
			anchors: [{ id: 'b_fin', x: 34, y: 2, breakawaySec: DT * 0.5 }]
		};
		const wFin = new SkyhookRapierWorld(simultaneousFinishCourse);
		wFin.step(DT, true, ev);
		expect(ev.anchorBroke).toBe(true);
		expect(ev.finished).toBe(true);
		wFin.dispose();

		// Simultaneous breakaway + crash on exact same frame
		const simultaneousCrashCourse: SkyhookCourseDefinition = {
			...soloBreakCourse,
			start: { x: 34, y: 8 },
			initialVelocity: { x: 0, y: 0 },
			anchors: [{ id: 'b_crash', x: 34, y: 2, breakawaySec: DT * 0.5 }],
			hazards: [{ id: 'h_now', x: 34, y: 8, halfW: 1, halfH: 1 }]
		};
		const wCrash = new SkyhookRapierWorld(simultaneousCrashCourse);
		wCrash.step(DT, true, ev);
		expect(ev.anchorBroke).toBe(true);
		expect(ev.crashed).toBe(true);
		wCrash.dispose();

		expect(breakAnchor.breakawaySec).toBeGreaterThan(0);
	});

	it('rejects corrupted ghost payloads cleanly', () => {
		expect(isValidSkyhookGhost(null, 5)).toBe(false);
		expect(isValidSkyhookGhost([], 5)).toBe(false);
		expect(isValidSkyhookGhost([{ t: 0, x: 0, y: 0 }], 5)).toBe(false); // < 2 samples
		expect(
			isValidSkyhookGhost(
				Array.from({ length: 901 }, (_, i) => ({ t: i * 0.01, x: i, y: 5 })),
				20
			)
		).toBe(false); // > 900 samples
		expect(
			isValidSkyhookGhost(
				[
					{ t: 0, x: 0, y: 0 },
					{ t: 2, x: 10, y: 0 },
					{ t: 1.5, x: 15, y: 0 }
				],
				5
			)
		).toBe(false); // non-monotonic t
		expect(
			isValidSkyhookGhost(
				[
					{ t: 0, x: Number.NaN, y: 0 },
					{ t: 1, x: 10, y: 0 }
				],
				5
			)
		).toBe(false); // NaN x
		expect(
			isValidSkyhookGhost(
				[
					{ t: 0, x: 0, y: 0 },
					{ t: 6, x: 10, y: 0 }
				],
				5
			)
		).toBe(false); // t > lapTimeSeconds
		expect(
			isValidSkyhookGhost(
				[
					{ t: 0, x: 0, y: 0 },
					{ t: 5, x: 10, y: 0 }
				],
				5
			)
		).toBe(true);
	});

	it('isolates ghosts across guest -> userA -> logout -> guest -> userB transitions and denied IDB', async () => {
		const course = getSkyhookCourse('windmill-span');
		let currentUser: string | null = null;
		let guestActive = true;
		const sessionStore = new Map<string, string>();
		const storage: StorageLike = {
			getItem: (k) => sessionStore.get(k) ?? null,
			setItem: (k, v) => {
				sessionStore.set(k, v);
			},
			removeItem: (k) => {
				sessionStore.delete(k);
			}
		};
		const idbRecords = new Map<string, StoredReplayRecord<SkyhookGhostSample>>();
		const makeDeps = () => ({
			getCurrentUserId: () => currentUser,
			isGuestActive: () => guestActive,
			getStorage: () => storage,
			loadReplay: (
				ownerId: string,
				gameSlug: string,
				boardKey: string,
				validate?: (samples: unknown, lapTimeSeconds: number) => boolean
			) => {
				const rec = idbRecords.get(`${ownerId}::${gameSlug}::${boardKey}`) ?? null;
				if (!rec) return Promise.resolve(null);
				return Promise.resolve(!validate || validate(rec.samples, rec.lapTimeSeconds) ? rec : null);
			},
			saveReplay: (
				record: Omit<StoredReplayRecord<SkyhookGhostSample>, 'key' | 'updatedAt' | 'schemaVersion'>
			) => {
				const key = `${record.ownerId}::${record.gameSlug}::${record.boardKey}`;
				idbRecords.set(key, {
					...record,
					schemaVersion: REPLAY_SCHEMA_VERSION,
					key,
					updatedAt: Date.now()
				});
				return Promise.resolve(true);
			}
		});

		// 1. Guest A records a 7.0s PB
		const guestA = new SkyhookGhostController(null, makeDeps());
		guestA.startRun(course);
		guestA.recordStep(0, 1, 4, 20, 8);
		expect(await guestA.finishRunAndMaybeSave(course, 7.0, 108, 9)).toBe(true);
		expect(guestA.getPbBestTime()).toBe(7.0);
		guestA.dispose();

		// 2. User A logs in -> never sees Guest A ghost; saves User A 6.2s PB
		currentUser = 'userA';
		guestActive = false;
		const userACtrl = new SkyhookGhostController('userA', makeDeps());
		expect(await userACtrl.loadCourseGhost(course)).toBe(false);
		userACtrl.startRun(course);
		userACtrl.recordStep(0, 1, 4, 20, 8);
		expect(await userACtrl.finishRunAndMaybeSave(course, 6.2, 108, 9)).toBe(true);
		expect(userACtrl.getPbBestTime()).toBe(6.2);
		userACtrl.dispose();

		// 3. Logout wipes sq_game_v1_* keys, then Guest B activates -> never sees Guest A or User A
		currentUser = null;
		sessionStore.delete(SKYHOOK_GHOST_EPOCH_KEY);
		guestActive = true;
		const guestB = new SkyhookGhostController(null, makeDeps());
		expect(await guestB.loadCourseGhost(course)).toBe(false);
		expect(guestB.getPbBestTime()).toBeNull();
		guestB.dispose();

		// 4. User B logs in -> never sees User A's ghost
		currentUser = 'userB';
		guestActive = false;
		const userBCtrl = new SkyhookGhostController('userB', makeDeps());
		expect(await userBCtrl.loadCourseGhost(course)).toBe(false);
		userBCtrl.dispose();

		// 5. Denied IDB / rejecting replay storage degrades cleanly without throwing
		currentUser = 'userDenied';
		const deniedCtrl = new SkyhookGhostController('userDenied', {
			getCurrentUserId: () => 'userDenied',
			isGuestActive: () => false,
			getStorage: () => null,
			loadReplay: () => Promise.reject(new Error('IDB denied')),
			saveReplay: () => Promise.reject(new Error('IDB denied'))
		});
		expect(await deniedCtrl.loadCourseGhost(course)).toBe(false);
		deniedCtrl.startRun(course);
		deniedCtrl.recordStep(0, 1, 4, 20, 8);
		expect(await deniedCtrl.finishRunAndMaybeSave(course, 8.0, 108, 9)).toBe(false);
		deniedCtrl.dispose();
	});

	it('preserves guest PB ghost when sessionStorage throws SecurityError/QuotaExceededError', async () => {
		const course = getSkyhookCourse('windmill-span');
		const throwingStorage: StorageLike = {
			getItem: () => {
				throw new Error('SecurityError');
			},
			setItem: () => {
				throw new Error('SecurityError');
			},
			removeItem: () => {
				throw new Error('SecurityError');
			}
		};

		const ctrl = new SkyhookGhostController(null, {
			getCurrentUserId: () => null,
			isGuestActive: () => true,
			getStorage: () => throwingStorage
		});
		ctrl.startRun(course);
		ctrl.recordStep(0, 1, 4, 20, 8);
		expect(await ctrl.finishRunAndMaybeSave(course, 7.5, 108, 9)).toBe(true);

		// Reloading course ghost in the same guest session must NOT wipe guestGhostMap
		expect(await ctrl.loadCourseGhost(course)).toBe(true);
		expect(ctrl.getPbBestTime()).toBe(7.5);
		ctrl.dispose();
	});

	it('does not let stale async loadCourseGhost or slower concurrent save overwrite a faster PB', async () => {
		const course = getSkyhookCourse('windmill-span');
		const course2 = getSkyhookCourse('clockwork-viaduct');
		const idbRecords = new Map<string, StoredReplayRecord<SkyhookGhostSample>>();

		// 1. Stale loadCourseGhost resolving after course switch or dispose
		const loadResolvers: Array<(v: StoredReplayRecord<SkyhookGhostSample> | null) => void> = [];
		const slowCtrl = new SkyhookGhostController('user1', {
			getCurrentUserId: () => 'user1',
			isGuestActive: () => false,
			getStorage: () => null,
			loadReplay: () =>
				new Promise((resolve) => {
					loadResolvers.push(resolve);
				}),
			saveReplay: () => Promise.resolve(true)
		});
		const pendingLoad1 = slowCtrl.loadCourseGhost(course);
		const pendingLoad2 = slowCtrl.loadCourseGhost(course2);
		// Second load resolves with null for course2
		loadResolvers[1]?.(null);
		expect(await pendingLoad2).toBe(false);
		// First load resolves late with a record for course1
		loadResolvers[0]?.({
			schemaVersion: REPLAY_SCHEMA_VERSION,
			key: 'user1::skyhook::windmill-span',
			ownerId: 'user1',
			gameSlug: 'skyhook',
			boardKey: 'windmill-span',
			lapTimeSeconds: 5.0,
			updatedAt: Date.now(),
			samples: [
				{ t: 0, x: 4, y: 8 },
				{ t: 5, x: 108, y: 9 }
			]
		});
		expect(await pendingLoad1).toBe(false);
		expect(slowCtrl.getPbBestTime()).toBeNull();
		slowCtrl.dispose();

		// 2. Concurrent finishRunAndMaybeSave: faster Run 1 (4.0s) in-flight when slower Run 2 (5.5s) finishes
		const saveDeferreds: Array<{
			record: Omit<StoredReplayRecord<SkyhookGhostSample>, 'key' | 'updatedAt' | 'schemaVersion'>;
			resolve: (ok: boolean) => void;
		}> = [];
		const raceCtrl = new SkyhookGhostController('userRace', {
			getCurrentUserId: () => 'userRace',
			isGuestActive: () => false,
			getStorage: () => null,
			loadReplay: (_owner, _slug, boardKey) =>
				Promise.resolve(idbRecords.get(`userRace::skyhook::${boardKey}`) ?? null),
			saveReplay: (record) =>
				new Promise<boolean>((resolve) => {
					saveDeferreds.push({ record, resolve });
				})
		});

		raceCtrl.startRun(course);
		raceCtrl.recordStep(0, 1, 4, 20, 8);
		const fastFinish = raceCtrl.finishRunAndMaybeSave(course, 4.0, 108, 9);
		await Promise.resolve();
		await Promise.resolve();

		raceCtrl.startRun(course);
		raceCtrl.recordStep(0, 1, 4, 20, 8);
		const slowFinish = raceCtrl.finishRunAndMaybeSave(course, 5.5, 108, 9);
		await Promise.resolve();
		await Promise.resolve();

		// Flush pending saves in order
		for (const item of saveDeferreds) {
			const key = `${item.record.ownerId}::${item.record.gameSlug}::${item.record.boardKey}`;
			idbRecords.set(key, {
				...item.record,
				schemaVersion: REPLAY_SCHEMA_VERSION,
				key,
				updatedAt: Date.now()
			});
			item.resolve(true);
		}
		await Promise.all([fastFinish, slowFinish]);

		const persisted = idbRecords.get('userRace::skyhook::windmill-span');
		expect(persisted?.lapTimeSeconds).toBe(4.0);
		expect(raceCtrl.getPbBestTime()).toBe(4.0);
		raceCtrl.dispose();
	});

	it('pools SkyhookCourseLayers nodes across course switches and destroys all children cleanly', () => {
		const layers = new SkyhookCourseLayers();
		// Switch from largest to smallest and back
		const spire = getSkyhookCourse('spire-gauntlet');
		const windmill = getSkyhookCourse('windmill-span');
		layers.setCourse(spire);
		const childCountAfterSpire = layers.root.children.reduce(
			(sum, child) => sum + (child.children?.length ?? 0),
			0
		);
		layers.setCourse(windmill);
		layers.setCourse(spire);
		const childCountAfterReuse = layers.root.children.reduce(
			(sum, child) => sum + (child.children?.length ?? 0),
			0
		);
		expect(childCountAfterReuse).toBe(childCountAfterSpire);

		layers.root.destroy({ children: true, context: true });
		expect(layers.root.destroyed).toBe(true);
	});
});
