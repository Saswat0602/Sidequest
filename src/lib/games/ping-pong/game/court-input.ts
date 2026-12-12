export interface CourtInputTracker {
	readonly pointers: Map<number, number>;
	readonly keys: Set<string>;
}

/**
 * Plain non-reactive input maps for 60 Hz canvas pointer and keyboard tracking.
 */
export function createCourtInputTracker(): CourtInputTracker {
	return {
		pointers: new Map<number, number>(),
		keys: new Set<string>()
	};
}
