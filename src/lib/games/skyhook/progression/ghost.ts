import type { SkyhookCourseDefinition, SkyhookCourseId } from '#lib/games/skyhook/game/courses.js';
import {
	computePbSplitTimes,
	getCourseSplitX,
	isValidSkyhookGhost,
	MAX_SKYHOOK_GHOST_SAMPLES,
	SKYHOOK_GHOST_SAMPLE_INTERVAL_SEC
} from '#lib/games/skyhook/game/rules.js';
import type { SkyhookGhostSample } from '#lib/games/skyhook/progression/types.js';
import { AsyncRequestGuard } from '#lib/platform/engine/request-guard.js';
import {
	GAME_SESSION_KEY_PREFIX,
	getResilientSessionStorage,
	removeStorageKey,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';
import {
	loadReplayRecord,
	REPLAY_SCHEMA_VERSION,
	saveReplayRecord,
	type StoredReplayRecord
} from '#lib/platform/storage/replay-db.js';

export {
	computePbSplitTimes,
	isValidSkyhookGhost,
	MAX_SKYHOOK_GHOST_SAMPLES,
	SKYHOOK_GHOST_SAMPLE_INTERVAL_SEC
};
export const SKYHOOK_GHOST_EPOCH_KEY = `${GAME_SESSION_KEY_PREFIX}skyhook_ghost_epoch`;

const SAMPLE_STRIDE = 3;

export interface SkyhookGhostPose {
	visible: boolean;
	x: number;
	y: number;
}

export interface SkyhookSplitCrossed {
	readonly splitIndex: 0 | 1;
	readonly splitTimeSeconds: number;
	readonly deltaSeconds: number | null;
}

export interface SkyhookGhostDeps {
	readonly getCurrentUserId: () => string | null;
	readonly isGuestActive: () => boolean;
	readonly getStorage: () => StorageLike | null;
	readonly loadReplay: typeof loadReplayRecord<SkyhookGhostSample>;
	readonly saveReplay: typeof saveReplayRecord<SkyhookGhostSample>;
}

export type SkyhookGhostControllerOptions = Partial<SkyhookGhostDeps>;

const DEFAULT_DEPS: SkyhookGhostDeps = {
	getCurrentUserId: () => null,
	isGuestActive: () => false,
	getStorage: () => getResilientSessionStorage(),
	loadReplay: loadReplayRecord,
	saveReplay: saveReplayRecord
};

const guestGhostMap = new Map<string, StoredReplayRecord<SkyhookGhostSample>>();
let activeGuestEpoch: string | null = null;
let epochPersistedToStorage = false;

export function clearSkyhookGuestGhosts(): void {
	guestGhostMap.clear();
	activeGuestEpoch = null;
	epochPersistedToStorage = false;
}

function buildGuestGhostKey(courseId: SkyhookCourseId): string {
	return `guest::skyhook::${courseId}`;
}

export class SkyhookGhostController {
	private readonly ownerId: string | null;
	private readonly deps: SkyhookGhostDeps;
	private readonly loadGuard = new AsyncRequestGuard<SkyhookCourseId>();
	private readonly saveGuard = new AsyncRequestGuard<SkyhookCourseId>();
	private readonly pendingBestTimes = new Map<string, number>();
	private readonly sampleBuffer = new Float64Array(MAX_SKYHOOK_GHOST_SAMPLES * SAMPLE_STRIDE);
	private readonly runSplitTimes: [number | null, number | null] = [null, null];
	private pbSplitTimes: [number | null, number | null] = [null, null];
	private pbGhost: StoredReplayRecord<SkyhookGhostSample> | null = null;
	private activeCourse: SkyhookCourseDefinition | null = null;
	private splitX1 = 0;
	private splitX2 = 0;
	private sampleCount = 0;
	private nextSampleAt = 0;
	private ghostCursor = 0;
	private destroyed = false;

	constructor(ownerId: string | null, deps: Partial<SkyhookGhostDeps> = {}) {
		this.ownerId = ownerId;
		this.deps = { ...DEFAULT_DEPS, ...deps };
		this.ensureGuestEpoch();
	}

	private ensureGuestEpoch(): void {
		const storage = this.deps.getStorage();
		if (this.ownerId !== null || !this.deps.isGuestActive()) {
			guestGhostMap.clear();
			activeGuestEpoch = null;
			epochPersistedToStorage = false;
			removeStorageKey(SKYHOOK_GHOST_EPOCH_KEY, storage);
			return;
		}
		let storedEpoch: string | null = null;
		let readSucceeded = false;
		if (storage) {
			try {
				storedEpoch = storage.getItem(SKYHOOK_GHOST_EPOCH_KEY);
				readSucceeded = true;
			} catch {
				readSucceeded = false;
			}
		}
		const wiped = epochPersistedToStorage && readSucceeded && storedEpoch === null;
		const mismatched = storedEpoch !== null && storedEpoch !== activeGuestEpoch;
		if (activeGuestEpoch === null || wiped || mismatched) {
			guestGhostMap.clear();
			const nextEpoch = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
			activeGuestEpoch = nextEpoch;
			epochPersistedToStorage = false;
			if (storage) {
				try {
					storage.setItem(SKYHOOK_GHOST_EPOCH_KEY, nextEpoch);
					epochPersistedToStorage = true;
				} catch {
					epochPersistedToStorage = false;
				}
			}
		}
	}

	private ownsMount(): boolean {
		return !this.destroyed && this.deps.getCurrentUserId() === this.ownerId;
	}

	private applyPbGhost(
		course: SkyhookCourseDefinition,
		record: StoredReplayRecord<SkyhookGhostSample> | null
	): void {
		this.pbGhost = record;
		this.ghostCursor = 0;
		if (record && isValidSkyhookGhost(record.samples, record.lapTimeSeconds)) {
			this.pbSplitTimes = computePbSplitTimes(course, record.samples);
		} else {
			this.pbGhost = null;
			this.pbSplitTimes = [null, null];
		}
	}

	async loadCourseGhost(course: SkyhookCourseDefinition): Promise<boolean> {
		this.activeCourse = course;
		this.applyPbGhost(course, null);
		const ticket = this.loadGuard.begin(course.id);
		this.ensureGuestEpoch();
		if (!this.ownsMount()) return false;

		if (this.ownerId === null) {
			const record = guestGhostMap.get(buildGuestGhostKey(course.id)) ?? null;
			if (!this.ownsMount() || !this.loadGuard.isCurrent(ticket, course.id)) return false;
			this.applyPbGhost(course, record);
			return this.pbGhost !== null;
		}

		const record = await this.deps
			.loadReplay(this.ownerId, 'skyhook', course.id, isValidSkyhookGhost)
			.catch(() => null);
		if (!this.ownsMount() || !this.loadGuard.isCurrent(ticket, course.id)) return false;
		if (record && record.ownerId !== this.ownerId) return false;
		if (
			this.pbGhost &&
			this.pbGhost.boardKey === course.id &&
			(!record || this.pbGhost.lapTimeSeconds <= record.lapTimeSeconds)
		) {
			return true;
		}
		this.applyPbGhost(course, record);
		return this.pbGhost !== null;
	}

	startRun(course: SkyhookCourseDefinition): void {
		this.activeCourse = course;
		this.splitX1 = getCourseSplitX(course, 0);
		this.splitX2 = getCourseSplitX(course, 1);
		this.runSplitTimes[0] = null;
		this.runSplitTimes[1] = null;
		this.sampleBuffer[0] = 0;
		this.sampleBuffer[1] = course.start.x;
		this.sampleBuffer[2] = course.start.y;
		this.sampleCount = 1;
		this.nextSampleAt = SKYHOOK_GHOST_SAMPLE_INTERVAL_SEC;
		this.ghostCursor = 0;
		if (this.pbGhost && this.pbGhost.boardKey === course.id) {
			this.pbSplitTimes = computePbSplitTimes(course, this.pbGhost.samples);
		}
	}

	private hasFasterActivePb(courseId: SkyhookCourseId, timeSeconds: number): boolean {
		const ownerKey = this.ownerId ?? 'guest';
		return Boolean(
			this.pbGhost &&
			this.pbGhost.boardKey === courseId &&
			this.pbGhost.ownerId === ownerKey &&
			this.pbGhost.lapTimeSeconds <= timeSeconds
		);
	}

	private buildRecord(
		owner: string,
		courseId: SkyhookCourseId,
		timeSeconds: number,
		samples: readonly SkyhookGhostSample[]
	): StoredReplayRecord<SkyhookGhostSample> {
		const key = owner === 'guest' ? buildGuestGhostKey(courseId) : `${owner}::skyhook::${courseId}`;
		return {
			schemaVersion: REPLAY_SCHEMA_VERSION,
			key,
			ownerId: owner,
			gameSlug: 'skyhook',
			boardKey: courseId,
			lapTimeSeconds: timeSeconds,
			updatedAt: Date.now(),
			samples
		};
	}

	recordStep(
		prevT: number,
		t: number,
		prevX: number,
		currX: number,
		currY: number
	): SkyhookSplitCrossed | null {
		let crossed: SkyhookSplitCrossed | null = null;
		const splitIdx =
			this.runSplitTimes[0] === null && currX >= this.splitX1
				? 0
				: this.runSplitTimes[1] === null && currX >= this.splitX2
					? 1
					: -1;
		if (splitIdx !== -1) {
			const targetX = splitIdx === 0 ? this.splitX1 : this.splitX2;
			const dx = currX - prevX;
			const frac = dx > 1e-6 ? Math.max(0, Math.min(1, (targetX - prevX) / dx)) : 1;
			const splitT = prevT + (t - prevT) * frac;
			this.runSplitTimes[splitIdx] = splitT;
			const pbSplit = this.pbSplitTimes[splitIdx];
			crossed = {
				splitIndex: splitIdx,
				splitTimeSeconds: splitT,
				deltaSeconds: pbSplit !== null ? splitT - pbSplit : null
			};
		}

		if (
			this.sampleCount < MAX_SKYHOOK_GHOST_SAMPLES - 1 &&
			(this.sampleCount === 0 || t >= this.nextSampleAt)
		) {
			const idx = this.sampleCount * SAMPLE_STRIDE;
			this.sampleBuffer[idx] = t;
			this.sampleBuffer[idx + 1] = currX;
			this.sampleBuffer[idx + 2] = currY;
			this.sampleCount += 1;
			this.nextSampleAt = t + SKYHOOK_GHOST_SAMPLE_INTERVAL_SEC;
		}
		return crossed;
	}

	private exportRecordedSamples(finalTime: number, x: number, y: number): SkyhookGhostSample[] {
		const samples: SkyhookGhostSample[] = [];
		for (let i = 0; i < this.sampleCount; i += 1) {
			const idx = i * SAMPLE_STRIDE;
			const sampleT = this.sampleBuffer[idx];
			if (sampleT > finalTime) break;
			samples.push({ t: sampleT, x: this.sampleBuffer[idx + 1], y: this.sampleBuffer[idx + 2] });
		}
		const last = samples[samples.length - 1];
		if (samples.length < MAX_SKYHOOK_GHOST_SAMPLES && (!last || finalTime > last.t)) {
			samples.push({ t: finalTime, x, y });
		}
		return samples;
	}

	async finishRunAndMaybeSave(
		course: SkyhookCourseDefinition,
		timeSeconds: number,
		endX: number,
		endY: number
	): Promise<boolean> {
		if (!Number.isFinite(timeSeconds) || timeSeconds <= 0 || timeSeconds > 600) return false;
		const samples = this.exportRecordedSamples(timeSeconds, endX, endY);
		if (!isValidSkyhookGhost(samples, timeSeconds)) return false;

		this.ensureGuestEpoch();
		if (!this.ownsMount() || this.hasFasterActivePb(course.id, timeSeconds)) return false;

		const pendingKey = `${this.ownerId ?? 'guest'}::${course.id}`;
		const inFlightBest = this.pendingBestTimes.get(pendingKey);
		if (inFlightBest !== undefined && timeSeconds >= inFlightBest) return false;

		if (this.ownerId === null) {
			const key = buildGuestGhostKey(course.id);
			const existing = guestGhostMap.get(key) ?? null;
			if (existing && existing.lapTimeSeconds <= timeSeconds) return false;
			const ticket = this.saveGuard.begin(course.id);
			const record = this.buildRecord('guest', course.id, timeSeconds, samples);
			guestGhostMap.set(key, record);
			if (this.ownsMount() && this.saveGuard.isCurrent(ticket, course.id)) {
				this.applyPbGhost(course, record);
			}
			return true;
		}

		this.pendingBestTimes.set(pendingKey, timeSeconds);
		const ticket = this.saveGuard.begin(course.id);
		try {
			const existing = await this.deps
				.loadReplay(this.ownerId, 'skyhook', course.id, isValidSkyhookGhost)
				.catch(() => null);
			const currentPending = this.pendingBestTimes.get(pendingKey);
			if (
				!this.ownsMount() ||
				!this.saveGuard.isCurrent(ticket, course.id) ||
				(existing && existing.lapTimeSeconds <= timeSeconds) ||
				this.hasFasterActivePb(course.id, timeSeconds) ||
				(currentPending !== undefined && currentPending < timeSeconds)
			) {
				return false;
			}

			const saved = await this.deps
				.saveReplay({
					ownerId: this.ownerId,
					gameSlug: 'skyhook',
					boardKey: course.id,
					lapTimeSeconds: timeSeconds,
					samples
				})
				.catch(() => false);
			const afterSavePending = this.pendingBestTimes.get(pendingKey);
			if (
				!saved ||
				!this.ownsMount() ||
				!this.saveGuard.isCurrent(ticket, course.id) ||
				this.hasFasterActivePb(course.id, timeSeconds) ||
				(afterSavePending !== undefined && afterSavePending < timeSeconds)
			) {
				return false;
			}
			if (this.activeCourse?.id === course.id) {
				this.applyPbGhost(course, this.buildRecord(this.ownerId, course.id, timeSeconds, samples));
			}
			return true;
		} finally {
			if (this.pendingBestTimes.get(pendingKey) === timeSeconds) {
				this.pendingBestTimes.delete(pendingKey);
			}
		}
	}

	samplePose(elapsedSeconds: number, out: SkyhookGhostPose): void {
		const samples = this.pbGhost?.samples;
		if (!samples || samples.length < 2 || elapsedSeconds < 0) {
			out.visible = false;
			return;
		}
		const lastIdx = samples.length - 1;
		if (elapsedSeconds >= samples[lastIdx].t) {
			out.visible = false;
			return;
		}
		if (this.ghostCursor > lastIdx - 1) this.ghostCursor = 0;
		while (this.ghostCursor > 0 && samples[this.ghostCursor].t > elapsedSeconds) {
			this.ghostCursor -= 1;
		}
		while (this.ghostCursor + 1 < lastIdx && samples[this.ghostCursor + 1].t <= elapsedSeconds) {
			this.ghostCursor += 1;
		}
		const a = samples[this.ghostCursor];
		const b = samples[this.ghostCursor + 1];
		const span = b.t - a.t;
		const alpha = span > 1e-6 ? Math.max(0, Math.min(1, (elapsedSeconds - a.t) / span)) : 0;
		out.x = a.x + (b.x - a.x) * alpha;
		out.y = a.y + (b.y - a.y) * alpha;
		out.visible = true;
	}

	getPbBestTime(): number | null {
		return this.pbGhost?.lapTimeSeconds ?? null;
	}

	dispose(): void {
		this.destroyed = true;
		this.loadGuard.invalidate();
		this.saveGuard.invalidate();
		this.pendingBestTimes.clear();
		this.pbGhost = null;
	}
}
