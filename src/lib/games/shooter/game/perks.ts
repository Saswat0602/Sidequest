import type { PlayerSnapshot } from './types.js';

export const PERK_IDS = [
	'reload',
	'capacity',
	'critical',
	'dash',
	'heal',
	'chainLightning',
	'explosiveRounds',
	'ricochet',
	'vampiric',
	'cryoAmmo',
	'drone'
] as const;
export type PerkId = (typeof PERK_IDS)[number];
export type PerkCategory = 'OFFENSE' | 'TACTICAL' | 'SURVIVAL';
export const MAX_STACKS = 4;

export const PERK_CATEGORY: Readonly<Record<PerkId, PerkCategory>> = {
	critical: 'OFFENSE',
	chainLightning: 'OFFENSE',
	explosiveRounds: 'OFFENSE',
	ricochet: 'OFFENSE',
	reload: 'TACTICAL',
	capacity: 'TACTICAL',
	cryoAmmo: 'TACTICAL',
	drone: 'TACTICAL',
	dash: 'SURVIVAL',
	heal: 'SURVIVAL',
	vampiric: 'SURVIVAL'
};

export class RunPerks {
	readonly levels: Record<PerkId, number> = {
		reload: 0,
		capacity: 0,
		critical: 0,
		dash: 0,
		heal: 0,
		chainLightning: 0,
		explosiveRounds: 0,
		ricochet: 0,
		vampiric: 0,
		cryoAmmo: 0,
		drone: 0
	};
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
		if (id === 'heal' || this.levels[id] === MAX_STACKS) {
			player.hp = Math.min(player.maxHp, player.hp + 35);
		} else {
			this.levels[id] += 1;
		}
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
	get hasRicochet(): boolean {
		return this.levels.ricochet > 0;
	}
	get chainDamageScale(): number {
		return this.levels.chainLightning > 0 ? 0.35 + (this.levels.chainLightning - 1) * 0.15 : 0;
	}
	get explosiveKillDamage(): number {
		return this.levels.explosiveRounds > 0 ? 35 + (this.levels.explosiveRounds - 1) * 18 : 0;
	}
	get cryoDurationSec(): number {
		return this.levels.cryoAmmo > 0 ? 1.8 + (this.levels.cryoAmmo - 1) * 0.6 : 0;
	}
	get vampiricHealAmount(): number {
		return this.levels.vampiric > 0 ? 10 + (this.levels.vampiric - 1) * 4 : 0;
	}
	get droneCooldownSec(): number {
		return this.levels.drone > 0 ? Math.max(0.32, 0.88 - (this.levels.drone - 1) * 0.16) : 0;
	}
}
