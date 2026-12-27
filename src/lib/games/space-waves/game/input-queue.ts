export const INPUT_MOUSE = 1 << 0;
export const INPUT_KEY_W = 1 << 1;
export const INPUT_KEY_SPACE = 1 << 2;
export const INPUT_KEY_UP = 1 << 3;
export const INPUT_TOUCH = 1 << 4;

const RING_CAPACITY = 64;

/**
 * Fixed 64-slot ring buffer of timestamped input transitions.
 * Allows 60 Hz browsers to achieve 4.17 ms sub-tick precision at 240 Hz with zero allocations.
 */
export class InputQueue {
	private readonly times = new Float64Array(RING_CAPACITY);
	private readonly masks = new Uint8Array(RING_CAPACITY);
	private head = 0;
	private tail = 0;
	private liveMask = 0;
	private simMask = 0;

	/** Record press/release transition using high-resolution seconds (`e.timeStamp / 1000`). */
	setBit(bit: number, pressed: boolean, timeSec: number): void {
		const nextMask = pressed ? this.liveMask | bit : this.liveMask & ~bit;
		if (nextMask === this.liveMask) return;
		this.liveMask = nextMask;

		const nextTail = (this.tail + 1) & (RING_CAPACITY - 1);
		if (nextTail === this.head) {
			this.head = (this.head + 1) & (RING_CAPACITY - 1);
		}
		this.times[this.tail] = timeSec;
		this.masks[this.tail] = nextMask;
		this.tail = nextTail;
	}

	/** Immediately clear all held inputs on `window.blur`, `visibilitychange`, or reset. */
	clearAll(timeSec: number): void {
		this.liveMask = 0;
		this.simMask = 0;
		this.head = 0;
		this.tail = 0;
		this.times[0] = timeSec;
		this.masks[0] = 0;
	}

	/** Consume every queued input event whose timestamp <= simTimeSec and return climb state. */
	consumeUpTo(simTimeSec: number): boolean {
		while (this.head !== this.tail && this.times[this.head] <= simTimeSec) {
			this.simMask = this.masks[this.head];
			this.head = (this.head + 1) & (RING_CAPACITY - 1);
		}
		return this.simMask !== 0;
	}

	isHoldingLive(): boolean {
		return this.liveMask !== 0;
	}

	getSimMask(): number {
		return this.simMask;
	}
}
