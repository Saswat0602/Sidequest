import {
	FLEET_SHIP_ORDER,
	FLEET_SHIPS,
	MAX_HANGAR_LOADOUT_SIZE,
	type FleetShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import type { EconomyUiState } from '#lib/games/nebula-dash/renderer/nebula-economy-bridge.js';
import { NebulaShowcaseStage } from '#lib/games/nebula-dash/renderer/nebula-showcase.js';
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

interface DockSlotRefs {
	readonly img: HTMLImageElement;
	readonly labelEl: HTMLSpanElement;
	readonly slot: HTMLDivElement;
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
	private readonly dockSlots: DockSlotRefs[] = [];
	private readonly shipCards: ShipCardRefs[] = [];
	private readonly showcase: NebulaShowcaseStage;
	private inspectedShip: FleetShipId = 'mk1_viper';
	private lastKey = '';
	private lastSkinRendered: ShipSkinId | null = null;
	private latestSave: NebulaSaveData | null = null;
	private latestSelectedFleet: FleetShipId = 'mk1_viper';
	private latestUi: EconomyUiState = { purchasePending: false, error: null };

	constructor(callbacks: NebulaFleetCallbacks) {
		this.root = el('div', 'flex flex-col gap-3');

		this.errorEl = el(
			'div',
			'hidden border border-(--ka-warn-border) bg-(--ka-warn-bg) px-3 py-2 text-xs font-medium text-(--ka-warn-ink)'
		);
		this.errorEl.dataset.testid = 'nebula-economy-error';
		this.errorEl.setAttribute('role', 'status');

		const split = el('div', 'grid grid-cols-1 gap-5 lg:grid-cols-3');

		// Left Column: 3-Bay Squadron Dock + 8-Ship Fleet Roster
		const leftCol = el(
			'div',
			'flex flex-col gap-3 lg:col-span-1 lg:border-r lg:border-(--ka-border) lg:pr-5'
		);
		const dockHead = el('div', 'flex items-center justify-between gap-2');
		dockHead.append(
			el(
				'h2',
				'text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase',
				'3-Bay Squadron Dock (Keys 1/2/3)'
			)
		);
		this.loadoutNoteEl = el('span', 'font-mono text-[10px] text-(--ka-ink-secondary)', '1/3');
		dockHead.append(this.loadoutNoteEl);

		const dockRow = el('div', 'grid grid-cols-3 gap-1.5');
		for (let i = 0; i < MAX_HANGAR_LOADOUT_SIZE; i += 1) {
			const slot = el(
				'div',
				'flex items-center gap-1.5 border border-(--ka-border) bg-(--ka-subtle) px-2 py-1.5 text-[10px]'
			);
			const img = document.createElement('img');
			img.alt = '';
			img.className = 'hidden h-4 w-4 shrink-0 object-contain';
			const labelEl = el('span', 'truncate font-mono text-(--ka-ink-muted)', `${i + 1}: EMPTY`);
			slot.append(img, labelEl);
			this.dockSlots.push({ img, labelEl, slot });
			dockRow.append(slot);
		}

		const rosterHead = el(
			'h2',
			'border-t border-(--ka-border) pt-2.5 text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase',
			'Fleet Roster · Click Card to Inspect'
		);
		const grid = el(
			'div',
			'flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-0'
		);
		for (const id of FLEET_SHIP_ORDER) {
			grid.append(this.createShipCard(id, callbacks));
		}
		leftCol.append(dockHead, dockRow, rosterHead, grid);

		// Right Column: Interactive Showcase Stage + Live Liveries + Stat Bars
		this.showcase = new NebulaShowcaseStage({
			onSelectSkin: callbacks.onSelectSkin,
			onPurchaseSkin: (skinId) => callbacks.onPurchase('skin', skinId)
		});
		this.showcase.root.classList.add('lg:col-span-2');

		split.append(leftCol, this.showcase.root);
		this.root.append(this.errorEl, split);
	}

	private createShipCard(id: FleetShipId, callbacks: NebulaFleetCallbacks): HTMLDivElement {
		const spec = FLEET_SHIPS[id];
		const card = el(
			'div',
			'relative flex w-44 shrink-0 cursor-pointer flex-col justify-between gap-2 border border-(--ka-border) bg-(--ka-subtle) p-2.5 text-left transition hover:border-(--ka-border-strong) lg:w-auto lg:shrink'
		);
		const accentBar = el('div', 'absolute inset-x-0 top-0 h-0.5');
		accentBar.style.backgroundColor = spec.accent;
		card.addEventListener('click', (e) => {
			if ((e.target as HTMLElement).closest('button')) return;
			this.inspectedShip = id;
			this.lastKey = '';
			if (this.latestSave) {
				this.sync(this.latestSave, this.latestSelectedFleet, this.latestUi);
			}
		});

		const top = el('div', 'flex items-start gap-2 pt-0.5');
		const img = document.createElement('img');
		img.src = createSpriteDataUri(spec.sprite, 'factory');
		img.alt = spec.name;
		img.className = 'h-9 w-9 shrink-0 object-contain';

		const meta = el('div', 'min-w-0 flex-1 space-y-0.5');
		const lockBadge = el(
			'span',
			'inline-flex w-fit border border-(--ka-border) bg-(--ka-canvas) px-1 py-0.5 font-mono text-[10px] leading-none text-(--ka-ink-secondary)',
			''
		);
		meta.append(
			el('div', 'truncate text-xs font-semibold text-(--ka-ink)', spec.shortName),
			el('div', 'truncate text-[10px] text-(--ka-ink-muted)', spec.role),
			lockBadge
		);
		top.append(img, meta);

		const actions = el('div', 'flex flex-wrap items-center gap-1 pt-0.5');
		const selectBtn = el(
			'button',
			'flex-1 border border-(--ka-border) bg-(--ka-canvas) px-1.5 py-1 text-[10px] font-semibold text-(--ka-ink) transition hover:border-(--ka-border-strong) disabled:cursor-not-allowed disabled:opacity-45',
			'Select'
		);
		selectBtn.type = 'button';
		selectBtn.dataset.testid = `nebula-ship-${id}`;
		selectBtn.addEventListener('click', () => {
			this.inspectedShip = id;
			callbacks.onSelectShip(id);
			selectBtn.blur();
		});

		const bayBtn = el(
			'button',
			'border border-(--ka-border) bg-(--ka-canvas) px-1.5 py-1 text-[10px] font-medium text-(--ka-ink-secondary) transition hover:border-(--ka-border-strong) disabled:cursor-not-allowed disabled:opacity-45',
			'+ Bay'
		);
		bayBtn.type = 'button';
		bayBtn.dataset.testid = `nebula-bay-toggle-${id}`;
		bayBtn.addEventListener('click', () => {
			this.inspectedShip = id;
			callbacks.onToggleBay(id);
			bayBtn.blur();
		});

		const unlockBtn = el(
			'button',
			'hidden w-full border border-(--ka-border-strong) bg-(--ka-cta-bg) px-2 py-1 text-[10px] font-semibold text-(--ka-cta-ink) transition hover:bg-(--ka-cta-hover) disabled:cursor-not-allowed disabled:opacity-45',
			'Unlock'
		);
		unlockBtn.type = 'button';
		unlockBtn.dataset.testid = `nebula-unlock-${id}`;
		unlockBtn.addEventListener('click', () => {
			this.inspectedShip = id;
			callbacks.onPurchase('ship', id);
			unlockBtn.blur();
		});

		actions.append(selectBtn, bayBtn, unlockBtn);
		card.append(accentBar, top, actions);
		this.shipCards.push({ id, card, img, lockBadge, selectBtn, bayBtn, unlockBtn });
		return card;
	}

	sync(save: NebulaSaveData, selectedFleet: FleetShipId, ui: EconomyUiState): void {
		this.latestSave = save;
		this.latestSelectedFleet = selectedFleet;
		this.latestUi = ui;
		const econ = readNebulaEconomy(save);
		const key = `${this.inspectedShip}|${econ.wallet.level}|${econ.wallet.coins}|${selectedFleet}|${econ.selectedSkinId}|${econ.unlockedShips.join(',')}|${econ.unlockedSkins.join(',')}|${econ.loadout.join(',')}|${ui.purchasePending}|${ui.error ?? ''}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		this.errorEl.textContent = ui.error ?? '';
		this.errorEl.classList.toggle('hidden', !ui.error);
		this.loadoutNoteEl.textContent = `${econ.loadout.length}/${MAX_HANGAR_LOADOUT_SIZE}`;

		const skinChanged = this.lastSkinRendered !== econ.selectedSkinId;
		this.lastSkinRendered = econ.selectedSkinId;

		for (let i = 0; i < this.dockSlots.length; i += 1) {
			const ds = this.dockSlots[i];
			const shipId = econ.loadout[i];
			if (!shipId) {
				ds.img.classList.add('hidden');
				ds.labelEl.textContent = `${i + 1}: EMPTY`;
				ds.slot.style.borderColor = '';
			} else {
				const sp = FLEET_SHIPS[shipId];
				ds.img.classList.remove('hidden');
				ds.img.src = createSpriteDataUri(sp.sprite, econ.selectedSkinId);
				ds.labelEl.textContent = `${i + 1}: ${sp.shortName.toUpperCase()}`;
				ds.slot.style.borderColor = shipId === selectedFleet ? sp.accent : '';
			}
		}

		for (const ref of this.shipCards) {
			const spec = FLEET_SHIPS[ref.id];
			if (skinChanged) ref.img.src = createSpriteDataUri(spec.sprite, econ.selectedSkinId);
			const unlocked = econ.unlockedShips.includes(ref.id);
			const selected = unlocked && ref.id === selectedFleet;
			const inspecting = ref.id === this.inspectedShip;
			const bayIdx = econ.loadout.indexOf(ref.id);
			const inBay = unlocked && bayIdx >= 0;

			ref.card.style.borderColor = inspecting || selected ? spec.accent : '';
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

		this.showcase.sync(this.inspectedShip, econ, ui.purchasePending);
	}
}
