export interface RaceEntrantState {
	readonly id: string;
	readonly name: string;
	readonly isPlayer: boolean;
	liveryHex: string;
	lap: number;
	trackS: number;
	unwrappedProgress: number;
	finished: boolean;
	finishTime: number | null;
	bestLapTime: number | null;
	position: number;
	gapToLeaderSeconds: number;
}

export interface StandingSummaryRow {
	readonly id: string;
	readonly name: string;
	readonly isPlayer: boolean;
	readonly liveryHex: string;
	readonly position: number;
	readonly finishTime: number | null;
	readonly bestLapTime: number | null;
	readonly gapToLeaderSeconds: number;
	readonly finished: boolean;
}

/**
 * Updates continuous unwrapped race progress from prevS -> nextS without wrap jumps
 * so grid starts behind s = 0 and lap crossings sort monotonically.
 */
export function advanceUnwrappedProgress(
	entry: RaceEntrantState,
	prevS: number,
	nextS: number
): void {
	let ds = nextS - prevS;
	if (ds < -0.5) ds += 1;
	if (ds > 0.5) ds -= 1;
	entry.unwrappedProgress += ds;
	entry.trackS = nextS;
}

function compareEntrants(a: RaceEntrantState, b: RaceEntrantState): number {
	if (a.finished !== b.finished) {
		return a.finished ? -1 : 1;
	}
	if (a.finished && b.finished) {
		const ta = a.finishTime ?? Infinity;
		const tb = b.finishTime ?? Infinity;
		if (ta !== tb) return ta - tb;
	}
	if (b.unwrappedProgress !== a.unwrappedProgress) {
		return b.unwrappedProgress - a.unwrappedProgress;
	}
	return a.isPlayer ? -1 : 1;
}

/**
 * Derives a circuit-specific average racing speed (m/s) from track length and silver par time.
 */
export function estimateCircuitReferenceSpeed(
	trackLength: number,
	silverParSeconds: number,
	carTopSpeedScale = 1
): number {
	const safePar = Math.max(10, silverParSeconds);
	const base = trackLength / safePar;
	const scaled = base * Math.max(0.85, Math.min(1.25, carTopSpeedScale));
	return Math.max(20, Math.min(68, scaled));
}

/**
 * Sorts standings in place (finished by finishTime ascending, then active racers
 * by unwrapped race progress descending) and updates positions + gaps.
 */
export function updateRaceStandings(
	entries: RaceEntrantState[],
	trackLength: number,
	referenceSpeedMps = 42
): void {
	entries.sort(compareEntrants);
	const leader = entries[0];
	if (!leader) return;

	const safeSpeed = Math.max(18, referenceSpeedMps);
	for (let i = 0; i < entries.length; i += 1) {
		const entry = entries[i];
		entry.position = i + 1;
		if (i === 0) {
			entry.gapToLeaderSeconds = 0;
		} else if (entry.finished && leader.finishTime !== null && entry.finishTime !== null) {
			entry.gapToLeaderSeconds = Math.max(0, entry.finishTime - leader.finishTime);
		} else {
			const progressGap = Math.max(0, leader.unwrappedProgress - entry.unwrappedProgress);
			entry.gapToLeaderSeconds = (progressGap * trackLength) / safeSpeed;
		}
	}
}
