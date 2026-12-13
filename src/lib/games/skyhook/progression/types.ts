import type { SkyhookCourseId, SkyhookMedal } from '#lib/games/skyhook/game/courses.js';

export interface SkyhookCourseRecord {
	bestTimeSeconds: number | null;
	medal: SkyhookMedal;
	clears: number;
}

export interface SkyhookSaveData extends Record<string, unknown> {
	schemaVersion: number;
	selectedCourseId: SkyhookCourseId;
	muted: boolean;
	records: Record<SkyhookCourseId, SkyhookCourseRecord>;
}
