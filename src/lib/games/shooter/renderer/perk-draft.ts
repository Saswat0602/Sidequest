import { MAX_STACKS, PERK_IDS, type PerkId, type RunPerks } from '../game/perks.js';

const labels: Record<PerkId, readonly [string, string, string]> = {
	reload: ['Quick Mag', '12% shorter reload', 'Reload'],
	capacity: ['Extended Drum', 'Increase magazine capacity by at least 20% of base', 'Drum'],
	critical: ['Hollow Points', 'Add 0.25× to critical damage', 'Crit'],
	dash: ['Rapid Dash', '10% shorter dodge cooldown', 'Dash'],
	heal: ['Field Patch', 'Restore up to 35 HP', 'HP']
};

export function updatePerkBadges(host: HTMLElement, perks: RunPerks): void {
	host.replaceChildren();
	for (const id of PERK_IDS) {
		const count = perks.levels[id];
		if (!count) continue;
		const tag = document.createElement('span');
		tag.className =
			'rounded border border-(--ka-border) bg-(--ka-surface)/92 px-2 py-1 text-[10px] font-semibold text-(--ka-ink)';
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
		'pointer-events-auto grid max-h-full w-full max-w-sm gap-2 overflow-y-auto rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4 text-(--ka-ink) shadow-xl';
	card.dataset.testid = 'shooter-perks';
	const title = document.createElement('h2');
	title.className = 'mb-1 text-lg font-bold';
	title.textContent = 'Wave ' + wave + ' clear · Choose a perk';
	card.appendChild(title);
	perks.choices.forEach((id, index) => {
		const capped = perks.levels[id] === MAX_STACKS;
		const [name, detail] = labels[id];
		const button = document.createElement('button');
		button.type = 'button';
		button.dataset.testid = 'shooter-perk-' + index;
		button.className =
			'cursor-pointer rounded-lg border border-(--ka-border) p-3 text-left text-sm font-semibold hover:bg-(--ka-subtle)';
		button.textContent = index + 1 + ' · ' + name;
		const hint = document.createElement('span');
		hint.className = 'mt-1 block text-xs font-normal text-(--ka-ink-muted)';
		hint.textContent = capped ? 'Max level · Restore up to 35 HP' : detail;
		button.appendChild(hint);
		button.onclick = () => {
			button.blur();
			select(index);
		};
		card.appendChild(button);
	});
	return card;
}
