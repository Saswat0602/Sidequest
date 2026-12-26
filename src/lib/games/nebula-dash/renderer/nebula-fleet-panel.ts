import {
	FLEET_SHIP_ORDER,
	FLEET_SHIPS,
	MAX_HANGAR_LOADOUT_SIZE,
	type FleetShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import {
	SHIP_SKIN_ORDER,
	SHIP_SKINS,
	type ShipSkinId
} from '#lib/games/nebula-dash/renderer/assets/skins.js';
import type { EconomyUiState } from '#lib/games/nebula-dash/renderer/nebula-economy-bridge.js';
import { createSpriteDataUri } from '#lib/games/nebula-dash/renderer/svg-defs.js';
import { canUnlockItem } from '#lib/platform/progression/economy.js';

export interface NebulaFleetCallbacks {
	readonly onSelectShip: (id: FleetShipId) => void;
	readonly onToggleBay: (id: FleetShipId) => void;
	readonly onSelectSkin: (skinId: ShipSkinId) => void;
	readonly onPurchase: (kind: 'ship' | 'skin', itemId: string) => void;
}

interface ShipCardRefs {
	readonly id: FleetShipId;
	readonly card: HTMLDivElement;
	readonly img: HTMLImageElement;
	readonly lockBadge: HTMLSpanElement;
	readonly selectBtn: HTMLButtonElement;
	readonly bayBtn: HTMLButtonElement;
	readonly unlockBtn: HTMLButtonElement;
}

interface SkinBtnRefs {
	readonly id: ShipSkinId;
	readonly btn: HTMLButtonElement;
	readonly metaEl: HTMLSpanElement;
}

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

export class NebulaFleetPanel {
	readonly root: HTMLDivElement;
	private readonly errorEl: HTMLDivElement;
	private readonly loadoutNoteEl: HTMLSpanElement;
	private readonly shipCards: ShipCardRefs[] = [];
	private readonly skinBtns: SkinBtnRefs[] = [];
	private lastKey = '';
	private lastSkinRendered: ShipSkinId | null = null;

	constructor(callbacks: NebulaFleetCallbacks) {
		this.root = el('div', 'flex flex-col gap-3');

		this.errorEl = el(
			'div',
			'hidden border border-(--ka-warn-border) bg-(--ka-warn-bg) px-3 py-2 text-xs font-medium text-(--ka-warn-ink)'
		);
		this.errorEl.dataset.testid = 'nebula-economy-error';
		this.errorEl.setAttribute('role', 'status');

		// 8-Ship Fleet Grid
		const fleetHeader = el('div', 'flex flex-wrap items-center justify-between gap-2');
		fleetHeader.append(
			el(
				'h2',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Fleet Hangar · 8 Starfighters'
			)
		);
		this.loadoutNoteEl = el('span', 'font-mono text-[11px] text-(--ka-ink-secondary)', 'Bays 1/3');
		fleetHeader.append(this.loadoutNoteEl);

		const grid = el('div', 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4');
		for (const id of FLEET_SHIP_ORDER) {
			grid.append(this.createShipCard(id, callbacks));
		}

		// 5-Skin Switcher
		const skinSection = el('div', 'space-y-1.5 border-t border-(--ka-border) pt-3');
		skinSection.append(
			el(
				'h3',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Hull Livery'
			)
		);
		const skinRow = el('div', 'flex flex-wrap gap-1.5');
		for (const skinId of SHIP_SKIN_ORDER) {
			skinRow.append(this.createSkinBtn(skinId, callbacks));
		}
		skinSection.append(skinRow);

		this.root.append(this.errorEl, fleetHeader, grid, skinSection);
	}

	private createShipCard(id: FleetShipId, callbacks: NebulaFleetCallbacks): HTMLDivElement {
		const spec = FLEET_SHIPS[id];
		const card = el(
			'div',
			'flex flex-col justify-between gap-2 border border-(--ka-border) bg-(--ka-subtle) p-2.5 text-left transition'
		);

		const top = el('div', 'flex items-start gap-2');
		const img = document.createElement('img');
		img.src = createSpriteDataUri(spec.sprite, 'factory');
		img.alt = spec.name;
		img.className = 'h-9 w-9 shrink-0 object-contain';

		const meta = el('div', 'min-w-0 flex-1 space-y-0.5');
		const lockBadge = el(
			'span',
			'mt-0.5 inline-flex w-fit border border-(--ka-border) bg-(--ka-canvas) px-1.5 py-0.5 font-mono text-[9.5px] leading-none text-(--ka-ink-secondary)',
			''
		);
		meta.append(
			el('div', 'truncate text-xs font-semibold text-(--ka-ink)', spec.shortName),
			el('div', 'truncate text-[10px] text-(--ka-ink-muted)', spec.role),
			lockBadge
		);
		top.append(img, meta);

		const details = el('div', 'space-y-0.5 text-[10px] leading-snug text-(--ka-ink-secondary)');
		details.append(
			el('p', 'line-clamp-1 font-medium text-(--ka-ink)', spec.passiveLabel),
			el('p', 'line-clamp-1 text-(--ka-ink-muted)', `Ult: ${spec.ultimateName}`)
		);

		const actions = el('div', 'flex flex-wrap items-center gap-1 pt-1');
		const selectBtn = el(
			'button',
			'flex-1 border border-(--ka-border) bg-(--ka-canvas) px-2 py-1 text-[11px] font-semibold text-(--ka-ink) transition hover:border-(--ka-border-strong) disabled:cursor-not-allowed disabled:opacity-45',
			'Deploy'
		);
		selectBtn.type = 'button';
		selectBtn.dataset.testid = `nebula-ship-${id}`;
		selectBtn.addEventListener('click', () => {
			callbacks.onSelectShip(id);
			selectBtn.blur();
		});

		const bayBtn = el(
			'button',
			'border border-(--ka-border) bg-(--ka-canvas) px-2 py-1 text-[11px] font-medium text-(--ka-ink-secondary) transition hover:border-(--ka-border-strong) disabled:cursor-not-allowed disabled:opacity-45',
			'+ Bay'
		);
		bayBtn.type = 'button';
		bayBtn.dataset.testid = `nebula-bay-toggle-${id}`;
		bayBtn.addEventListener('click', () => {
			callbacks.onToggleBay(id);
			bayBtn.blur();
		});

		const unlockBtn = el(
			'button',
			'hidden border border-(--ka-border-strong) bg-(--ka-cta-bg) px-2 py-1 text-[11px] font-semibold text-(--ka-cta-ink) transition hover:bg-(--ka-cta-hover) disabled:cursor-not-allowed disabled:opacity-45',
			'Unlock'
		);
		unlockBtn.type = 'button';
		unlockBtn.dataset.testid = `nebula-unlock-${id}`;
		unlockBtn.addEventListener('click', () => {
			callbacks.onPurchase('ship', id);
			unlockBtn.blur();
		});

		actions.append(selectBtn, bayBtn, unlockBtn);
		card.append(top, details, actions);
		this.shipCards.push({ id, card, img, lockBadge, selectBtn, bayBtn, unlockBtn });
		return card;
	}

	private createSkinBtn(skinId: ShipSkinId, callbacks: NebulaFleetCallbacks): HTMLButtonElement {
		const spec = SHIP_SKINS[skinId];
		const btn = el(
			'button',
			'flex items-center gap-1.5 border border-(--ka-border) bg-(--ka-canvas) px-2.5 py-1.5 text-[11px] font-medium text-(--ka-ink) transition hover:border-(--ka-border-strong) disabled:cursor-not-allowed disabled:opacity-50'
		);
		btn.type = 'button';
		btn.dataset.testid = `nebula-skin-${skinId}`;

		const swatch = el('span', 'h-2.5 w-2.5 shrink-0 border border-(--ka-border)');
		swatch.style.backgroundColor = spec.accent;
		const nameEl = el('span', 'font-semibold', spec.name);
		const metaEl = el('span', 'font-mono text-[10px] text-(--ka-ink-muted)', '');
		btn.append(swatch, nameEl, metaEl);
		btn.addEventListener('click', () => {
			if (btn.dataset.locked === 'true') callbacks.onPurchase('skin', skinId);
			else callbacks.onSelectSkin(skinId);
			btn.blur();
		});
		this.skinBtns.push({ id: skinId, btn, metaEl });
		return btn;
	}

	sync(save: NebulaSaveData, selectedFleet: FleetShipId, ui: EconomyUiState): void {
		const econ = readNebulaEconomy(save);
		const key = `${econ.wallet.level}|${econ.wallet.coins}|${selectedFleet}|${econ.selectedSkinId}|${econ.unlockedShips.join(',')}|${econ.unlockedSkins.join(',')}|${econ.loadout.join(',')}|${ui.purchasePending}|${ui.error ?? ''}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		this.errorEl.textContent = ui.error ?? '';
		this.errorEl.classList.toggle('hidden', !ui.error);
		this.loadoutNoteEl.textContent = `Equipped Bays ${econ.loadout.length}/${MAX_HANGAR_LOADOUT_SIZE}`;

		const skinChanged = this.lastSkinRendered !== econ.selectedSkinId;
		this.lastSkinRendered = econ.selectedSkinId;

		for (const ref of this.shipCards) {
			const spec = FLEET_SHIPS[ref.id];
			if (skinChanged) ref.img.src = createSpriteDataUri(spec.sprite, econ.selectedSkinId);

			const unlocked = econ.unlockedShips.includes(ref.id);
			const selected = unlocked && ref.id === selectedFleet;
			const bayIdx = econ.loadout.indexOf(ref.id);
			const inBay = unlocked && bayIdx >= 0;

			ref.card.style.borderColor = selected ? spec.accent : '';
			ref.selectBtn.dataset.locked = unlocked ? 'false' : 'true';
			ref.selectBtn.dataset.selected = selected ? 'true' : 'false';
			ref.selectBtn.disabled = !unlocked;
			ref.selectBtn.textContent = unlocked ? (selected ? 'Selected' : 'Select') : 'Locked';
			ref.selectBtn.style.borderColor = selected ? spec.accent : '';

			ref.bayBtn.dataset.locked = unlocked ? 'false' : 'true';
			ref.bayBtn.dataset.selected = inBay ? 'true' : 'false';
			ref.bayBtn.disabled = !unlocked || (inBay && econ.loadout.length <= 1);
			ref.bayBtn.textContent = inBay ? `Bay ${bayIdx + 1}` : '+ Bay';
			ref.bayBtn.style.borderColor = inBay ? spec.accent : '';

			if (unlocked) {
				ref.lockBadge.textContent = inBay ? `B${bayIdx + 1}` : 'Ready';
				ref.unlockBtn.classList.add('hidden');
			} else {
				ref.lockBadge.textContent = `Lv.${spec.minLevel} · ${spec.coinCost} SHD`;
				ref.unlockBtn.classList.remove('hidden');
				const check = canUnlockItem({
					requirement: { minLevel: spec.minLevel, coinCost: spec.coinCost },
					wallet: econ.wallet,
					alreadyUnlocked: false
				});
				ref.unlockBtn.disabled = ui.purchasePending || !check.ok;
				ref.unlockBtn.textContent = ui.purchasePending
					? 'Wait...'
					: check.ok
						? `Unlock ${spec.coinCost} SHD`
						: check.reason === 'level_too_low'
							? `Need Lv.${spec.minLevel}`
							: `Need ${spec.coinCost} SHD`;
			}
		}

		for (const ref of this.skinBtns) {
			const spec = SHIP_SKINS[ref.id];
			const unlocked = econ.unlockedSkins.includes(ref.id);
			const selected = unlocked && ref.id === econ.selectedSkinId;
			const check = canUnlockItem({
				requirement: { minLevel: spec.minLevel, coinCost: spec.coinCost },
				wallet: econ.wallet,
				alreadyUnlocked: unlocked
			});
			ref.btn.dataset.locked = unlocked ? 'false' : 'true';
			ref.btn.dataset.selected = selected ? 'true' : 'false';
			ref.btn.style.borderColor = selected ? spec.accent : '';
			ref.btn.disabled = !unlocked && (ui.purchasePending || !check.ok);
			if (unlocked) {
				ref.metaEl.textContent = selected ? 'Active' : '';
			} else if (check.ok) {
				ref.metaEl.textContent = `${spec.coinCost} SHD`;
			} else {
				ref.metaEl.textContent = `Lv.${spec.minLevel} · ${spec.coinCost} SHD`;
			}
		}
	}
}
