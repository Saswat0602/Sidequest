import { WEAPON_UNLOCKS } from '#lib/games/shooter/game/armory-catalog.js';
import type { WeaponId } from '#lib/games/shooter/game/types.js';
import {
	MAX_SHOOTER_LOADOUT_SIZE,
	WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';
import { readShooterEconomy } from '#lib/games/shooter/progression/economy.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import { createWeaponIconSvg } from '#lib/games/shooter/renderer/weapon-icons.js';
import { canUnlockItem } from '#lib/platform/progression/economy.js';

export interface ShooterArsenalCallbacks {
	readonly onClose: () => void;
	readonly onBuyWeapon: (id: WeaponId) => void;
	readonly onEquipStartWeapon: (id: WeaponId) => void;
	readonly onToggleLoadout: (id: WeaponId) => void;
}

function statBar(label: string, valueText: string, pct: number, color: string): HTMLDivElement {
	const row = document.createElement('div');
	row.className = 'space-y-1';
	const top = document.createElement('div');
	top.className = 'flex items-center justify-between font-mono text-[11px]';
	const l = document.createElement('span');
	l.style.color = 'var(--sh-ink-2)';
	l.textContent = label;
	const v = document.createElement('span');
	v.className = 'font-bold';
	v.textContent = valueText;
	top.append(l, v);
	const track = document.createElement('div');
	track.className = 'h-1.5 w-full overflow-hidden rounded-sm';
	track.style.background = 'var(--sh-track)';
	const fill = document.createElement('div');
	fill.className = 'h-full';
	fill.style.background = color;
	fill.style.width = `${Math.max(8, Math.min(100, Math.round(pct)))}%`;
	track.appendChild(fill);
	row.append(top, track);
	return row;
}

export class ShooterArsenalModal {
	readonly root: HTMLDivElement;
	private inspected: WeaponId = 'pistol';
	private readonly callbacks: ShooterArsenalCallbacks;

	constructor(callbacks: ShooterArsenalCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sh-modal hidden';
		this.root.dataset.testid = 'shooter-arsenal-modal';
	}

	hide(): void {
		this.root.classList.add('hidden');
		this.root.replaceChildren();
	}

	show(save: ShooterSaveData, purchasePending: boolean, errorText: string | null): void {
		this.root.classList.remove('hidden');
		this.root.replaceChildren();
		const econ = readShooterEconomy(save);
		const spec = WEAPON_SPECS[this.inspected];
		const req = WEAPON_UNLOCKS[this.inspected];
		const unlocked = econ.unlockedWeapons.includes(this.inspected);
		const inLoadout = econ.loadout.includes(this.inspected);
		const isStarter = save.selectedWeaponId === this.inspected;
		const check = canUnlockItem({
			requirement: req,
			wallet: econ.wallet,
			alreadyUnlocked: unlocked
		});

		const top = document.createElement('div');
		top.className = 'sh-top';
		const back = document.createElement('button');
		back.type = 'button';
		back.className = 'sh-btn';
		back.dataset.testid = 'shooter-arsenal-close';
		back.textContent = '← Dashboard';
		back.addEventListener('click', () => {
			back.blur();
			this.callbacks.onClose();
		});
		const titleWrap = document.createElement('div');
		titleWrap.className = 'text-center';
		const kicker = document.createElement('p');
		kicker.className = 'sh-brand-kicker';
		kicker.textContent = 'Weapon Registry & 4-Slot Loadout';
		const title = document.createElement('h2');
		title.className = 'm-0 text-xl font-extrabold tracking-widest uppercase';
		title.textContent = 'Tactical Arsenal';
		titleWrap.append(kicker, title);

		const wallet = document.createElement('div');
		wallet.className = 'sh-pill';
		wallet.style.color = 'var(--sh-accent)';
		wallet.textContent = `◈ ${econ.wallet.coins.toLocaleString('en-US')} CRD · Lv.${econ.wallet.level}`;
		top.append(back, titleWrap, wallet);

		const body = document.createElement('div');
		body.className = 'grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-5';

		// Left: 8-Weapon Grid + Active 4-Slot Loadout Bar
		const left = document.createElement('div');
		left.className = 'flex flex-col gap-3 lg:col-span-3';

		const dock = document.createElement('div');
		dock.className = 'sh-loadout-strip';
		const dockLabel = document.createElement('div');
		dockLabel.className = 'sh-strip-label';
		dockLabel.textContent = `Active Loadout (${econ.loadout.length}/${MAX_SHOOTER_LOADOUT_SIZE}) · Keys 1–4`;
		const dockGrid = document.createElement('div');
		dockGrid.className = 'grid grid-cols-2 gap-1.5 sm:grid-cols-4';
		econ.loadout.forEach((wid, idx) => {
			const wSpec = WEAPON_SPECS[wid];
			const chip = document.createElement('button');
			chip.type = 'button';
			chip.className =
				save.selectedWeaponId === wid ? 'sh-slot-card sh-slot-selected' : 'sh-slot-card';
			chip.append(createWeaponIconSvg(wid, 'h-4 w-7 shrink-0'));
			const tx = document.createElement('span');
			tx.className = 'truncate font-mono text-[11px] font-bold';
			tx.textContent = `${idx + 1}: ${wSpec.shortLabel}`;
			chip.append(tx);
			chip.addEventListener('click', () => {
				this.inspected = wid;
				this.show(save, purchasePending, errorText);
			});
			dockGrid.append(chip);
		});
		dock.append(dockLabel, dockGrid);

		const grid = document.createElement('div');
		grid.className = 'grid grid-cols-2 gap-2 sm:grid-cols-4';
		for (const id of WEAPON_ORDER) {
			const wSpec = WEAPON_SPECS[id];
			const wReq = WEAPON_UNLOCKS[id];
			const wUnlocked = econ.unlockedWeapons.includes(id);
			const wInLoadout = econ.loadout.includes(id);
			const card = document.createElement('button');
			card.type = 'button';
			card.dataset.testid = `shooter-arsenal-card-${id}`;
			card.className =
				this.inspected === id
					? 'flex cursor-pointer flex-col items-start gap-2 rounded-lg border-2 p-2.5 text-left'
					: 'flex cursor-pointer flex-col items-start gap-2 rounded-lg border p-2.5 text-left';
			card.style.borderColor =
				this.inspected === id
					? 'var(--sh-accent)'
					: wUnlocked
						? 'var(--sh-border)'
						: 'var(--sh-border)';
			card.style.background = this.inspected === id ? 'var(--sh-card-hover)' : 'var(--sh-card)';
			card.style.opacity = wUnlocked ? '1' : '0.78';

			const row = document.createElement('div');
			row.className = 'flex w-full items-center justify-between gap-1';
			row.append(createWeaponIconSvg(id, 'h-4 w-9 shrink-0'));
			const badge = document.createElement('span');
			badge.className = 'font-mono text-[9px] font-bold uppercase';
			badge.style.color = wInLoadout
				? 'var(--sh-sage)'
				: wUnlocked
					? 'var(--sh-steel)'
					: 'var(--sh-accent)';
			badge.textContent = wInLoadout ? 'EQUIP' : wUnlocked ? 'OWNED' : `${wReq.coinCost} CRD`;
			row.append(badge);

			const nm = document.createElement('strong');
			nm.className = 'text-xs font-bold leading-tight';
			nm.textContent = wSpec.shortLabel;
			const role = document.createElement('span');
			role.className = 'font-mono text-[10px]';
			role.style.color = 'var(--sh-ink-2)';
			role.textContent = wUnlocked ? wSpec.roleTag : `Lv.${wReq.minLevel} · ${wSpec.roleTag}`;
			card.append(row, nm, role);
			card.addEventListener('click', () => {
				this.inspected = id;
				this.show(save, purchasePending, errorText);
			});
			grid.append(card);
		}
		left.append(dock, grid);

		// Right: Showcase Stage + Stat Bars + Action Buttons
		const right = document.createElement('div');
		right.className = 'flex flex-col gap-3 lg:col-span-2';
		const stage = document.createElement('div');
		stage.className = 'sh-stage gap-3';
		const tag = document.createElement('span');
		tag.className = 'font-mono text-[10px] font-bold tracking-[0.2em] uppercase';
		tag.style.color = '#79b4db';
		tag.textContent = spec.roleTag;
		stage.append(tag, createWeaponIconSvg(spec.id, 'h-16 w-40 text-white'));
		const sTitle = document.createElement('h3');
		sTitle.className = 'm-0 text-lg font-extrabold tracking-wide';
		sTitle.textContent = spec.label;
		stage.append(sTitle);

		const statsPanel = document.createElement('div');
		statsPanel.className = 'flex flex-col gap-2 rounded-lg border p-3.5';
		statsPanel.style.background = 'var(--sh-panel)';
		statsPanel.style.borderColor = 'var(--sh-border)';
		const burstDmg = spec.damage * spec.pellets;
		const dps = Math.round(burstDmg / spec.fireCooldownSec);
		statsPanel.append(
			statBar('DPS Potential', `${dps}`, (dps / 420) * 100, '#e5a94c'),
			statBar(
				'Damage / Shot',
				spec.pellets > 1 ? `${spec.pellets}×${spec.damage}` : `${spec.damage}`,
				(burstDmg / 150) * 100,
				'#6da8cf'
			),
			statBar('Effective Range', `${spec.range}`, (spec.range / 1450) * 100, '#58b888'),
			statBar(
				'Magazine',
				spec.infiniteReserve ? `${spec.magSize} / ∞` : `${spec.magSize} / ${spec.maxReserve}`,
				(spec.magSize / 60) * 100,
				'#a9bfd4'
			)
		);

		if (errorText) {
			const err = document.createElement('div');
			err.className = 'rounded border px-3 py-1.5 font-mono text-xs';
			err.style.borderColor = 'var(--sh-danger)';
			err.style.color = 'var(--sh-danger)';
			err.textContent = errorText;
			right.append(err);
		}

		const actions = document.createElement('div');
		actions.className = 'flex flex-wrap gap-2';
		if (!unlocked) {
			const buy = document.createElement('button');
			buy.type = 'button';
			buy.className = 'sh-btn-primary flex-1';
			buy.dataset.testid = `shooter-buy-weapon-${spec.id}`;
			buy.disabled = purchasePending || !check.ok;
			buy.textContent = purchasePending
				? 'Purchasing…'
				: check.ok
					? `Unlock · ${req.coinCost.toLocaleString('en-US')} CRD`
					: check.reason === 'level_too_low'
						? `Requires Lv.${req.minLevel}`
						: `Need ${req.coinCost.toLocaleString('en-US')} CRD`;
			buy.addEventListener('click', () => {
				buy.blur();
				this.callbacks.onBuyWeapon(spec.id);
			});
			actions.append(buy);
		} else {
			const startBtn = document.createElement('button');
			startBtn.type = 'button';
			startBtn.className = isStarter ? 'sh-btn flex-1 sh-btn-active' : 'sh-btn-primary flex-1';
			startBtn.disabled = isStarter;
			startBtn.textContent = isStarter ? 'Starting Weapon' : 'Set as Starter';
			startBtn.addEventListener('click', () => {
				startBtn.blur();
				this.callbacks.onEquipStartWeapon(spec.id);
			});
			const slotBtn = document.createElement('button');
			slotBtn.type = 'button';
			slotBtn.className = 'sh-btn';
			slotBtn.disabled = inLoadout && econ.loadout.length <= 1;
			slotBtn.textContent = inLoadout ? 'Remove Slot' : '+ Equip Slot';
			slotBtn.addEventListener('click', () => {
				slotBtn.blur();
				this.callbacks.onToggleLoadout(spec.id);
			});
			actions.append(startBtn, slotBtn);
		}

		right.append(stage, statsPanel, actions);
		body.append(left, right);
		this.root.append(top, body);
	}

	destroy(): void {
		this.root.remove();
	}
}
