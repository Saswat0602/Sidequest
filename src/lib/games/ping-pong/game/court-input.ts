export class CourtPointers {
	private readonly owners: [number | null, number | null] = [null, null];

	claim(id: number, side: 0 | 1): boolean {
		if (this.owners[side] !== null || this.owners.includes(id)) return false;
		this.owners[side] = id;
		return true;
	}

	sideFor(id: number, soloMouse = false): 0 | 1 | undefined {
		if (this.owners[0] === id || (soloMouse && this.owners[0] === null)) return 0;
		if (this.owners[1] === id) return 1;
	}

	release(id: number): 0 | 1 | undefined {
		const side = this.sideFor(id);
		if (side !== undefined) this.owners[side] = null;
		return side;
	}

	clear(): void {
		this.owners.fill(null);
	}
}

export function createCourtInputTracker() {
	return { pointers: new CourtPointers(), keys: new Set<string>() };
}
