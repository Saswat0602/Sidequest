export type SectorNumber = 1 | 2 | 3;

export interface TimingStepResult {
	completedLapTime: number | null;
	completedSector: SectorNumber | null;
	completedSectorTime: number | null;
	isNewBestLap: boolean;
}

export interface TimingSnapshot {
	lap: number;
	currentLapTime: number;
	bestLapTime: number | null;
	lastLapTime: number | null;
	liveDelta: number | null;
	currentSector: SectorNumber;
	currentSectorSplits: readonly [number | null, number | null, number | null];
	lastSectorSplits: readonly [number | null, number | null, number | null];
	bestSectorSplits: readonly [number | null, number | null, number | null];
}

export interface ActiveLapState {
	lap: number;
	currentLapTime: number;
	highestSector: 0 | 1 | 2;
	sector1Time: number | null;
	sector2Time: number | null;
}

const CURVE_BINS = 100;

function fillMissingCurveBins(bins: Float64Array, totalLapTime: number): void {
	bins[0] = 0;
	let lastValidIdx = 0;
	for (let i = 1; i < bins.length; i += 1) {
		if (bins[i] >= 0) {
			const gap = i - lastValidIdx;
			if (gap > 1) {
				const startVal = bins[lastValidIdx];
				const endVal = bins[i];
				for (let k = 1; k < gap; k += 1) {
					bins[lastValidIdx + k] = startVal + ((endVal - startVal) * k) / gap;
				}
			}
			lastValidIdx = i;
		}
	}
	const tailGap = bins.length - lastValidIdx;
	if (tailGap > 1) {
		const startVal = bins[lastValidIdx];
		for (let k = 1; k < tailGap; k += 1) {
			bins[lastValidIdx + k] = startVal + ((totalLapTime - startVal) * k) / tailGap;
		}
	}
}

/**
 * Deterministic checkpoint-validated lap and sector timer.
 * Enforces ordered Sector 1 (0.33) -> Sector 2 (0.66) -> Finish (0.0) crossings
 * so reverse driving or skipped gates cannot forge lap completions.
 */
export class LapTimer {
	private lap = 1;
	private currentLapTime = 0;
	private bestLapTime: number | null = null;
	private lastLapTime: number | null = null;
	private highestSector: 0 | 1 | 2 = 0;
	private currentSectors: [number | null, number | null, number | null] = [null, null, null];
	private lastSectors: [number | null, number | null, number | null] = [null, null, null];
	private bestSectors: [number | null, number | null, number | null] = [null, null, null];

	private readonly activeBins = new Float64Array(CURVE_BINS);
	private readonly bestBins = new Float64Array(CURVE_BINS);

	constructor() {
		this.activeBins.fill(-1);
		this.activeBins[0] = 0;
		this.bestBins.fill(-1);
	}

	step(dt: number, prevS: number, nextS: number): TimingStepResult {
		this.currentLapTime += dt;
		const result: TimingStepResult = {
			completedLapTime: null,
			completedSector: null,
			completedSectorTime: null,
			isNewBestLap: false
		};

		this.recordActiveBin(nextS);

		if (this.highestSector === 0 && prevS < 0.33 && nextS >= 0.33 && nextS < 0.55) {
			this.highestSector = 1;
			this.currentSectors[0] = this.currentLapTime;
			result.completedSector = 1;
			result.completedSectorTime = this.currentLapTime;
			return result;
		}

		if (this.highestSector === 1 && prevS < 0.66 && nextS >= 0.66 && nextS < 0.88) {
			this.highestSector = 2;
			const s2Time = this.currentLapTime - (this.currentSectors[0] ?? 0);
			this.currentSectors[1] = s2Time;
			result.completedSector = 2;
			result.completedSectorTime = s2Time;
			return result;
		}

		if (this.highestSector === 2 && prevS > 0.82 && nextS < 0.18) {
			const s1 = this.currentSectors[0] ?? 0;
			const s2 = this.currentSectors[1] ?? 0;
			const s3 = Math.max(0, this.currentLapTime - s1 - s2);
			const lapTime = this.currentLapTime;

			this.lastLapTime = lapTime;
			this.lastSectors = [s1, s2, s3];
			result.completedLapTime = lapTime;
			result.completedSector = 3;
			result.completedSectorTime = s3;

			if (this.bestLapTime === null || lapTime < this.bestLapTime) {
				this.bestLapTime = lapTime;
				this.bestSectors = [s1, s2, s3];
				fillMissingCurveBins(this.activeBins, lapTime);
				this.bestBins.set(this.activeBins);
				result.isNewBestLap = true;
			}

			this.lap += 1;
			this.currentLapTime = 0;
			this.highestSector = 0;
			this.currentSectors = [null, null, null];
			this.activeBins.fill(-1);
			this.activeBins[0] = 0;
		}

		return result;
	}

	computeLiveDelta(s: number): number | null {
		if (this.bestLapTime === null) return null;
		if (this.highestSector === 0 && s > 0.8) return null;

		const scaled = Math.max(0, Math.min(0.9999, s)) * CURVE_BINS;
		const idx = Math.floor(scaled);
		const frac = scaled - idx;
		const startRef = this.bestBins[idx];
		const endRef = idx + 1 < CURVE_BINS ? this.bestBins[idx + 1] : this.bestLapTime;
		if (startRef < 0 || endRef < 0) return null;

		const referenceTime = startRef + (endRef - startRef) * frac;
		return this.currentLapTime - referenceTime;
	}

	getSnapshot(currentS: number): TimingSnapshot {
		return {
			lap: this.lap,
			currentLapTime: this.currentLapTime,
			bestLapTime: this.bestLapTime,
			lastLapTime: this.lastLapTime,
			liveDelta: this.computeLiveDelta(currentS),
			currentSector: (this.highestSector + 1) as SectorNumber,
			currentSectorSplits: [...this.currentSectors],
			lastSectorSplits: [...this.lastSectors],
			bestSectorSplits: [...this.bestSectors]
		};
	}

	reset(preserveBest = false): void {
		this.lap = 1;
		this.currentLapTime = 0;
		this.highestSector = 0;
		this.currentSectors = [null, null, null];
		this.activeBins.fill(-1);
		this.activeBins[0] = 0;
		if (!preserveBest) {
			this.bestLapTime = null;
			this.lastLapTime = null;
			this.lastSectors = [null, null, null];
			this.bestSectors = [null, null, null];
			this.bestBins.fill(-1);
		}
	}

	copyActiveState(out: ActiveLapState): ActiveLapState {
		out.lap = this.lap;
		out.currentLapTime = this.currentLapTime;
		out.highestSector = this.highestSector;
		out.sector1Time = this.currentSectors[0];
		out.sector2Time = this.currentSectors[1];
		return out;
	}

	restoreActiveState(state: ActiveLapState, restoredS?: number): void {
		this.lap = state.lap;
		this.currentLapTime = Math.max(0, state.currentLapTime);
		this.highestSector = state.highestSector;
		this.currentSectors[0] = state.sector1Time;
		this.currentSectors[1] = state.sector2Time;
		this.currentSectors[2] = null;

		const defaultCutoff = state.highestSector === 0 ? 0 : state.highestSector === 1 ? 33 : 66;
		const cutoffBin =
			restoredS !== undefined
				? Math.max(
						0,
						Math.min(
							CURVE_BINS - 1,
							Math.floor(Math.max(0, Math.min(0.9999, restoredS)) * CURVE_BINS)
						)
					)
				: defaultCutoff;
		for (let i = Math.max(1, cutoffBin); i < CURVE_BINS; i += 1) {
			this.activeBins[i] = -1;
		}
		this.activeBins[0] = 0;
		if (restoredS !== undefined && cutoffBin > 0) {
			this.recordActiveBin(restoredS);
		}
	}

	private recordActiveBin(nextS: number): void {
		const bin = Math.max(0, Math.min(CURVE_BINS - 1, Math.floor(nextS * CURVE_BINS)));
		const validForSector =
			(this.highestSector === 0 && bin < 35) ||
			(this.highestSector === 1 && bin >= 32 && bin < 68) ||
			(this.highestSector === 2 && bin >= 65);

		if (validForSector && this.activeBins[bin] < 0) {
			this.activeBins[bin] = this.currentLapTime;
		}
	}
}

export function formatLapTime(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
		return '--:--.---';
	}
	const totalMs = Math.round(seconds * 1000);
	const mins = Math.floor(totalMs / 60_000);
	const secs = Math.floor((totalMs % 60_000) / 1000);
	const ms = totalMs % 1000;
	const mm = String(mins).padStart(2, '0');
	const ss = String(secs).padStart(2, '0');
	const mmm = String(ms).padStart(3, '0');
	return `${mm}:${ss}.${mmm}`;
}

export function formatDelta(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds)) {
		return '';
	}
	const sign = seconds >= 0 ? '+' : '-';
	return `${sign}${Math.abs(seconds).toFixed(2)}s`;
}
