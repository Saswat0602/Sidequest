import type { PlayerSnapshot } from './types.js';

export const PERK_IDS = ['reload', 'capacity', 'critical', 'dash', 'heal'] as const;
export type PerkId = (typeof PERK_IDS)[number];
export const MAX_STACKS = 4;

export class RunPerks {
	readonly levels = { reload: 0, capacity: 0, critical: 0, dash: 0, heal: 0 };
	readonly choices: PerkId[] = ['reload', 'capacity', 'critical'];
	pending = false;

	reset(): void {
		for (const id of PERK_IDS) this.levels[id] = 0;
		this.pending = false;
	}

	offer(random: () => number): void {
		const start = Math.floor(random() * PERK_IDS.length);
		const step = 1 + Math.floor(random() * (PERK_IDS.length - 1));
		for (let i = 0; i < 3; i++) this.choices[i] = PERK_IDS[(start + i * step) % PERK_IDS.length];
		this.pending = true;
	}

	choose(slot: number, player: PlayerSnapshot): boolean {
		const id = this.choices[slot];
		if (!this.pending || !id) return false;
		this.pending = false;
		if (id === 'heal' || this.levels[id] === MAX_STACKS)
			player.hp = Math.min(player.maxHp, player.hp + 35);
		else this.levels[id]++;
		return true;
	}

	capacity(base: number): number {
		return base + Math.ceil(base * 0.2) * this.levels.capacity;
	}
	get reloadScale(): number {
		return 1 - this.levels.reload * 0.12;
	}
	get dashScale(): number {
		return 1 - this.levels.dash * 0.1;
	}
	get critBonus(): number {
		return this.levels.critical * 0.25;
	}
}
