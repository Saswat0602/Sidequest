import {
	computeShooterEconomyModifiers,
	getShooterUpgradeCost,
	SHOOTER_MAX_LEVEL,
	SHOOTER_UPGRADE_ORDER,
	SHOOTER_UPGRADES
} from '#lib/games/shooter/game/armory-catalog.js';
import type { ShooterUpgradeId } from '#lib/games/shooter/game/types.js';
import {
	canPurchaseShooterUpgrade,
	readShooterEconomy
} from '#lib/games/shooter/progression/economy.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import { getLevelProgress } from '#lib/platform/progression/economy.js';

export interface ShooterArmoryCallbacks {
	readonly onClose: () => void;
	readonly onBuyUpgrade: (id: ShooterUpgradeId) => void;
}

export class ShooterArmoryModal {
	readonly root: HTMLDivElement;
	private readonly callbacks: ShooterArmoryCallbacks;

	constructor(callbacks: ShooterArmoryCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sh-modal hidden';
		this.root.dataset.testid = 'shooter-armory-modal';
	}

	hide(): void {
		this.root.classList.add('hidden');
		this.root.replaceChildren();
	}

	show(save: ShooterSaveData, purchasePending: boolean, errorText: string | null): void {
		this.root.classList.remove('hidden');
		this.root.replaceChildren();
		const econ = readShooterEconomy(save);
		const prog = getLevelProgress(econ.wallet.xp, SHOOTER_MAX_LEVEL);
		const mods = computeShooterEconomyModifiers(econ.upgrades);

		const top = document.createElement('div');
		top.className = 'sh-top';
		const back = document.createElement('button');
		back.type = 'button';
		back.className = 'sh-btn';
		back.dataset.testid = 'shooter-armory-close';
		back.textContent = '← Dashboard';
		back.addEventListener('click', () => {
			back.blur();
			this.callbacks.onClose();
		});
		const titleWrap = document.createElement('div');
		titleWrap.className = 'text-center';
		const kicker = document.createElement('p');
		kicker.className = 'sh-brand-kicker';
		kicker.textContent = 'Permanent Operator Engineering';
		const title = document.createElement('h2');
		title.className = 'm-0 text-xl font-extrabold tracking-widest uppercase';
		title.textContent = 'Field Armory';
		titleWrap.append(kicker, title);

		const wallet = document.createElement('div');
		wallet.className = 'sh-pill';
		wallet.style.color = 'var(--sh-accent)';
		wallet.textContent = `◈ ${econ.wallet.coins.toLocaleString('en-US')} CRD`;
		top.append(back, titleWrap, wallet);

		// Operator Level Status Banner
		const banner = document.createElement('div');
		banner.className = 'grid grid-cols-1 gap-3 rounded-lg border p-3.5 sm:grid-cols-3';
		banner.style.background = 'var(--sh-panel)';
		banner.style.borderColor = 'var(--sh-border)';
		const lvBox = document.createElement('div');
		lvBox.className = 'space-y-1.5 sm:col-span-2';
		const lvTop = document.createElement('div');
		lvTop.className = 'flex items-center justify-between font-mono text-xs';
		const lvLbl = document.createElement('strong');
		lvLbl.textContent = `Operator Lv.${prog.level}`;
		const xpLbl = document.createElement('span');
		xpLbl.style.color = 'var(--sh-ink-2)';
		xpLbl.textContent = prog.isMaxLevel
			? 'MAX RANK'
			: `${prog.currentXp.toLocaleString('en-US')} / ${prog.nextLevelXp.toLocaleString('en-US')} XP`;
		lvTop.append(lvLbl, xpLbl);
		const track = document.createElement('div');
		track.className = 'h-2 w-full overflow-hidden rounded-sm';
		track.style.background = 'var(--sh-track)';
		const fill = document.createElement('div');
		fill.className = 'h-full';
		fill.style.background = 'var(--sh-steel)';
		fill.style.width = `${Math.round(prog.progress * 100)}%`;
		track.appendChild(fill);
		lvBox.append(lvTop, track);

		const bonusBox = document.createElement('div');
		bonusBox.className = 'flex flex-col justify-center gap-0.5 font-mono text-[11px] sm:items-end';
		const totalRanks = SHOOTER_UPGRADE_ORDER.reduce((acc, id) => acc + econ.upgrades[id], 0);
		const b1 = document.createElement('span');
		b1.style.color = 'var(--sh-accent)';
		b1.textContent = `Ranks ${totalRanks}/${SHOOTER_UPGRADE_ORDER.length * 5}`;
		const b2 = document.createElement('span');
		b2.style.color = 'var(--sh-ink-2)';
		b2.textContent = `HP +${mods.maxHpBonus} · DMG +${Math.round((mods.damageMult - 1) * 100)}%`;
		const b3 = document.createElement('span');
		b3.style.color = 'var(--sh-ink-2)';
		b3.textContent = `SPD +${Math.round((mods.speedMult - 1) * 100)}% · CRD +${Math.round((mods.creditYieldMult - 1) * 100)}%`;
		bonusBox.append(b1, b2, b3);
		banner.append(lvBox, bonusBox);

		if (errorText) {
			const err = document.createElement('div');
			err.className = 'rounded border px-3 py-1.5 font-mono text-xs';
			err.style.borderColor = 'var(--sh-danger)';
			err.style.color = 'var(--sh-danger)';
			err.textContent = errorText;
			this.root.append(top, banner, err);
		} else {
			this.root.append(top, banner);
		}

		// 3x2 balanced grid of the 6 upgrade tracks
		const grid = document.createElement('div');
		grid.className = 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3';
		for (const id of SHOOTER_UPGRADE_ORDER) {
			const spec = SHOOTER_UPGRADES[id];
			const rank = econ.upgrades[id];
			const maxed = rank >= spec.maxRank;
			const check = canPurchaseShooterUpgrade(econ, id);
			const cost = getShooterUpgradeCost(id, rank);

			const card = document.createElement('div');
			card.className = 'flex flex-col justify-between gap-3 rounded-lg border p-3.5';
			card.style.background = 'var(--sh-card)';
			card.style.borderColor = 'var(--sh-border)';

			const head = document.createElement('div');
			head.className = 'space-y-1';
			const titleRow = document.createElement('div');
			titleRow.className = 'flex items-center justify-between gap-2';
			const nm = document.createElement('strong');
			nm.className = 'text-sm font-bold';
			nm.textContent = spec.name;
			const rk = document.createElement('span');
			rk.className = 'font-mono text-xs font-bold';
			rk.style.color = 'var(--sh-steel)';
			rk.textContent = `${rank}/${spec.maxRank}`;
			titleRow.append(nm, rk);
			const desc = document.createElement('p');
			desc.className = 'm-0 text-xs leading-snug';
			desc.style.color = 'var(--sh-ink-2)';
			desc.textContent = spec.desc;
			head.append(titleRow, desc);

			const pips = document.createElement('div');
			pips.className = 'flex gap-1';
			for (let p = 0; p < spec.maxRank; p++) {
				const pip = document.createElement('span');
				pip.className = p < rank ? 'sh-pip sh-pip-filled' : 'sh-pip';
				pips.append(pip);
			}

			const buy = document.createElement('button');
			buy.type = 'button';
			buy.dataset.testid = `shooter-buy-upgrade-${id}`;
			buy.className = maxed ? 'sh-btn w-full' : 'sh-btn-primary w-full';
			buy.disabled = purchasePending || !check.ok;
			buy.textContent = maxed
				? 'MAXED'
				: purchasePending
					? 'Upgrading…'
					: `${cost.toLocaleString('en-US')} CRD`;
			buy.addEventListener('click', () => {
				buy.blur();
				this.callbacks.onBuyUpgrade(id);
			});

			card.append(head, pips, buy);
			grid.append(card);
		}
		this.root.append(grid);
	}

	destroy(): void {
		this.root.remove();
	}
}
