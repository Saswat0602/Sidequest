import {
	MAX_STACKS,
	PERK_CATEGORY,
	PERK_IDS,
	type PerkCategory,
	type PerkId,
	type RunPerks
} from '../game/perks.js';

const labels: Record<PerkId, readonly [string, string, string]> = {
	reload: ['Quick Mag', '12% shorter reload', 'Reload'],
	capacity: ['Extended Drum', 'Increase magazine capacity by 20% of base', 'Drum'],
	critical: ['Hollow Points', 'Add 0.25× to critical damage', 'Crit'],
	dash: ['Rapid Dash', '10% shorter dodge cooldown', 'Dash'],
	heal: ['Field Patch', 'Restore up to 35 HP', 'HP'],
	chainLightning: ['Chain Lightning', 'Crits arc electric bolts to 2 nearby enemies', 'Chain'],
	explosiveRounds: ['Explosive Rounds', 'Kills trigger a compact AoE blast', 'Blast'],
	ricochet: ['Ricochet Slugs', 'Player rounds bounce once off cover and walls', 'Bounce'],
	vampiric: ['Vampiric Edge', 'Every 6th kill restores HP in combat', 'Vamp'],
	cryoAmmo: ['Cryo Ammo', 'Hits chill targets 35% slower', 'Cryo'],
	drone: ['Tactical Drone', 'Orbiting mini-turret auto-fires at LOS foes', 'Drone']
};

const categoryTone: Record<PerkCategory, string> = {
	OFFENSE: 'text-[#c9534c]',
	TACTICAL: 'text-[#6ba2d1]',
	SURVIVAL: 'text-[#4ea87b]'
};

export function updatePerkBadges(host: HTMLElement, perks: RunPerks): void {
	host.replaceChildren();
	for (const id of PERK_IDS) {
		const count = perks.levels[id];
		if (!count) continue;
		const tag = document.createElement('span');
		tag.className =
			'rounded border border-(--ka-border) bg-(--ka-surface) px-2 py-0.5 text-[10px] font-semibold text-(--ka-ink)';
		tag.textContent = labels[id][2] + ' ×' + count;
		host.appendChild(tag);
	}
}

export function perkDraft(
	perks: RunPerks,
	wave: number,
	select: (slot: number) => void
): HTMLElement {
	const card = document.createElement('section');
	card.className =
		'pointer-events-auto grid max-h-full w-full max-w-md gap-2 overflow-y-auto rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4 text-(--ka-ink) shadow-xl';
	card.dataset.testid = 'shooter-perks';
	const title = document.createElement('h2');
	title.className = 'mb-1 text-lg font-bold';
	title.textContent = 'Wave ' + wave + ' clear · Choose a perk';
	card.appendChild(title);
	perks.choices.forEach((id, index) => {
		const capped = perks.levels[id] === MAX_STACKS;
		const [name, detail] = labels[id];
		const category = PERK_CATEGORY[id];
		const button = document.createElement('button');
		button.type = 'button';
		button.dataset.testid = 'shooter-perk-' + index;
		button.className =
			'cursor-pointer rounded-lg border border-(--ka-border) p-3 text-left text-sm font-semibold hover:bg-(--ka-subtle)';

		const row = document.createElement('span');
		row.className = 'flex items-center justify-between gap-2';
		const nameSpan = document.createElement('span');
		nameSpan.textContent = index + 1 + ' · ' + name;
		const badge = document.createElement('span');
		badge.className = `font-mono text-[10px] font-bold tracking-wider uppercase ${categoryTone[category]}`;
		badge.textContent = category;
		row.append(nameSpan, badge);

		const hint = document.createElement('span');
		hint.className = 'mt-1 block text-xs font-normal text-(--ka-ink-muted)';
		hint.textContent = capped ? 'Max level · Restore up to 35 HP' : detail;
		button.append(row, hint);
		button.onclick = () => {
			button.blur();
			select(index);
		};
		card.appendChild(button);
	});
	return card;
}
