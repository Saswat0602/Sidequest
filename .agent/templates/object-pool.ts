/**
 * Zero-GC fixed-capacity object pool for bullets, particles, sparks, and enemies.
 * Never allocates arrays or objects during update/render hot loops.
 */
export class FixedObjectPool<T extends { active: boolean }> {
	readonly items: readonly T[];
	readonly capacity: number;

	constructor(capacity: number, factory: () => T) {
		this.capacity = Math.max(1, capacity);
		const arr: T[] = [];
		for (let i = 0; i < this.capacity; i += 1) {
			arr.push(factory());
		}
		this.items = arr;
	}

	spawn(init: (item: T) => void): T | null {
		for (let i = 0; i < this.capacity; i += 1) {
			const slot = this.items[i];
			if (!slot.active) {
				slot.active = true;
				init(slot);
				return slot;
			}
		}
		return null;
	}

	forEachActive(visitor: (item: T, index: number) => void): void {
		for (let i = 0; i < this.capacity; i += 1) {
			const slot = this.items[i];
			if (slot.active) {
				visitor(slot, i);
			}
		}
	}

	clear(): void {
		for (let i = 0; i < this.capacity; i += 1) {
			this.items[i].active = false;
		}
	}
}
