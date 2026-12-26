import {
	FLEET_SHIP_ORDER,
	FLEET_SHIPS,
	MAX_HANGAR_LOADOUT_SIZE,
	type FleetShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import {
	SECONDARY_ORDNANCE,
	SECONDARY_ORDNANCE_ORDER,
	type SecondaryOrdnanceId
} from '#lib/games/nebula-dash/game/ordnance.js';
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
	readonly onSelectOrdnance: (id: SecondaryOrdnanceId) => void;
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
	private readonly ordnanceBtns: Map<SecondaryOrdnanceId, HTMLButtonElement> = new Map();
	private readonly shipCards: ShipCardRefs[] = [];
	private readonly showcase: NebulaShowcaseStage;
	private inspectedShip: FleetShipId = 'mk1_viper';
	private lastKey = '';
	private lastSkinRendered: ShipSkinId | null = null;
	private latestSave: NebulaSaveData | null = null;
	private latestSelectedFleet: FleetShipId = 'mk1_viper';
	private latestUi: EconomyUiState = { purchasePending: false, error: null };

	constructor(callbacks: NebulaFleetCallbacks) {
		this.root = el('div', 'flex h-full min-h-0 flex-col gap-2');

		this.errorEl = el('div', 'hidden px-3 py-1.5 text-xs font-medium');
		this.errorEl.style.border = '1px solid rgba(234,104,117,0.45)';
		this.errorEl.style.backgroundColor = 'rgba(234,104,117,0.12)';
		this.errorEl.style.color = 'var(--nd-red)';
		this.errorEl.dataset.testid = 'nebula-economy-error';
		this.errorEl.setAttribute('role', 'status');

		const split = el('div', 'grid h-full min-h-0 grid-cols-1 gap-4 lg:grid-cols-3');

		// Left Column: 3-Bay Dock + Compact 8-Ship Roster (all 4 rows fit above fold)
		const leftCol = el('div', 'flex flex-col gap-2 lg:col-span-1 lg:pr-4');
		leftCol.style.borderRightColor = 'var(--nd-border)';
		leftCol.classList.add('lg:border-r');

		const dockHead = el('div', 'flex items-center justify-between gap-2');
		const dockTitle = el(
			'h2',
			'font-mono text-[10px] font-semibold tracking-wider uppercase',
			'Squadron Dock · Keys 1/2/3'
		);
		dockTitle.style.color = 'var(--nd-muted)';
		this.loadoutNoteEl = el('span', 'font-mono text-[10px] font-semibold', '1/3');
		this.loadoutNoteEl.style.color = 'var(--nd-cyan)';
		dockHead.append(dockTitle, this.loadoutNoteEl);

		const dockRow = el('div', 'grid grid-cols-3 gap-1.5');
		for (let i = 0; i < MAX_HANGAR_LOADOUT_SIZE; i += 1) {
			const slot = el(
				'div',
				'nd-dock-slot flex cursor-pointer items-center gap-1.5 px-2 py-1 text-[10px]'
			);
			slot.addEventListener('click', () => {
				if (!this.latestSave) return;
				const econ = readNebulaEconomy(this.latestSave);
				const assigned = econ.loadout[i];
				if (assigned) {
					this.inspectedShip = assigned;
				} else {
					const spare = econ.unlockedShips.find((s) => !econ.loadout.includes(s));
					const nextLocked = FLEET_SHIP_ORDER.find((s) => !econ.unlockedShips.includes(s));
					if (spare) this.inspectedShip = spare;
					else if (nextLocked) this.inspectedShip = nextLocked;
				}
				this.lastKey = '';
				this.sync(this.latestSave, this.latestSelectedFleet, this.latestUi);
			});
			const img = document.createElement('img');
			img.alt = '';
			img.className = 'hidden h-4 w-4 shrink-0 object-contain';
			const labelEl = el('span', 'truncate font-mono', `B${i + 1}: —`);
			labelEl.style.color = 'var(--nd-muted)';
			slot.append(img, labelEl);
			this.dockSlots.push({ img, labelEl, slot });
			dockRow.append(slot);
		}

		const ordHead = el(
			'div',
			'flex items-center justify-between gap-2 pt-1 font-mono text-[10px] font-semibold tracking-wider uppercase',
			'Secondary Ordnance'
		);
		ordHead.style.color = 'var(--nd-muted)';
		const ordRow = el('div', 'grid grid-cols-4 gap-1');
		for (const oid of SECONDARY_ORDNANCE_ORDER) {
			const spec = SECONDARY_ORDNANCE[oid];
			const ob = el('button', 'nd-btn px-1.5 py-1 font-mono text-[10px] font-semibold', spec.label);
			ob.type = 'button';
			ob.title = spec.desc;
			ob.dataset.testid = `nebula-ordnance-${oid}`;
			ob.addEventListener('click', () => {
				callbacks.onSelectOrdnance(oid);
				ob.blur();
			});
			this.ordnanceBtns.set(oid, ob);
			ordRow.append(ob);
		}

		const rosterHead = el(
			'h2',
			'pt-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase',
			'Fleet Roster (8)'
		);
		rosterHead.style.color = 'var(--nd-muted)';
		rosterHead.style.borderTop = '1px solid var(--nd-border)';

		const grid = el(
			'div',
			'flex gap-1.5 overflow-x-auto pb-1 lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-0'
		);
		for (const id of FLEET_SHIP_ORDER) {
			grid.append(this.createShipCard(id, callbacks));
		}
		leftCol.append(dockHead, dockRow, ordHead, ordRow, rosterHead, grid);

		// Right Column: Tactical Hangar Showcase Stage + Liveries + Telemetry Bars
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
			'nd-card relative flex w-40 shrink-0 cursor-pointer flex-col justify-between gap-1.5 p-2 text-left lg:w-auto lg:shrink'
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

		const top = el('div', 'flex items-center gap-2 pt-0.5');
		const img = document.createElement('img');
		img.src = createSpriteDataUri(spec.sprite, 'factory');
		img.alt = spec.name;
		img.className = 'h-8 w-8 shrink-0 object-contain';

		const meta = el('div', 'min-w-0 flex-1 leading-tight');
		const nameEl = el('div', 'truncate text-[11px] font-semibold', spec.shortName);
		const lockBadge = el('span', 'block truncate font-mono text-[9px]', '');
		lockBadge.style.color = 'var(--nd-muted)';
		meta.append(nameEl, lockBadge);
		top.append(img, meta);

		const actions = el('div', 'flex items-center gap-1');
		const selectBtn = el(
			'button',
			'nd-btn flex-1 px-1.5 py-0.5 text-[10px] font-semibold',
			'Select'
		);
		selectBtn.type = 'button';
		selectBtn.dataset.testid = `nebula-ship-${id}`;
		selectBtn.addEventListener('click', () => {
			this.inspectedShip = id;
			callbacks.onSelectShip(id);
			selectBtn.blur();
		});

		const bayBtn = el('button', 'nd-btn px-1.5 py-0.5 font-mono text-[10px] font-medium', '+Bay');
		bayBtn.type = 'button';
		bayBtn.dataset.testid = `nebula-bay-toggle-${id}`;
		bayBtn.addEventListener('click', () => {
			this.inspectedShip = id;
			callbacks.onToggleBay(id);
			bayBtn.blur();
		});

		const unlockBtn = el(
			'button',
			'nd-btn-primary hidden w-full px-1.5 py-0.5 font-mono text-[10px] font-semibold',
			'Unlock'
		);
		unlockBtn.type = 'button';
		unlockBtn.dataset.testid = `nebula-unlock-${id}`;
		unlockBtn.addEventListener('click', () => {
			this.inspectedShip = id;
			callbacks.onPurchase('ship', id);
			unlockBtn.blur();
		});

		actions.append(selectBtn, bayBtn);
		card.append(accentBar, top, actions, unlockBtn);
		this.shipCards.push({ id, card, img, lockBadge, selectBtn, bayBtn, unlockBtn });
		return card;
	}

	sync(save: NebulaSaveData, selectedFleet: FleetShipId, ui: EconomyUiState): void {
		this.latestSave = save;
		this.latestSelectedFleet = selectedFleet;
		this.latestUi = ui;
		const econ = readNebulaEconomy(save);
		const ord = save.selectedOrdnance ?? 'seekers';
		const key = `${this.inspectedShip}|${ord}|${econ.wallet.level}|${econ.wallet.coins}|${econ.wallet.lifetimeCoins}|${selectedFleet}|${econ.selectedSkinId}|${econ.unlockedShips.join(',')}|${econ.unlockedSkins.join(',')}|${econ.loadout.join(',')}|${ui.purchasePending}|${ui.error ?? ''}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		for (const oid of SECONDARY_ORDNANCE_ORDER) {
			const ob = this.ordnanceBtns.get(oid);
			if (!ob) continue;
			const active = oid === ord;
			ob.dataset.active = active ? 'true' : 'false';
			ob.style.borderColor = active ? 'var(--nd-cyan)' : '';
			ob.style.color = active ? 'var(--nd-cyan)' : '';
		}

		this.errorEl.textContent = ui.error ?? '';
		this.errorEl.classList.toggle('hidden', !ui.error);
		this.loadoutNoteEl.textContent = `${econ.loadout.length}/${MAX_HANGAR_LOADOUT_SIZE}`;

		const skinChanged = this.lastSkinRendered !== econ.selectedSkinId;
		this.lastSkinRendered = econ.selectedSkinId;

		const hasSpareUnlocked = econ.unlockedShips.some((s) => !econ.loadout.includes(s));
		for (let i = 0; i < this.dockSlots.length; i += 1) {
			const ds = this.dockSlots[i];
			const shipId = econ.loadout[i];
			if (!shipId) {
				ds.img.classList.add('hidden');
				ds.labelEl.textContent = hasSpareUnlocked ? `B${i + 1}: ASSIGN` : `B${i + 1}: UNLOCK`;
				ds.labelEl.style.color = hasSpareUnlocked ? 'var(--nd-cyan)' : 'var(--nd-muted)';
				ds.slot.title = hasSpareUnlocked
					? 'Click to inspect an owned ship and equip it to this bay'
					: 'Unlock another starfighter with SHD to fill this bay';
				ds.slot.style.borderColor = '';
			} else {
				const sp = FLEET_SHIPS[shipId];
				ds.img.classList.remove('hidden');
				ds.img.src = createSpriteDataUri(sp.sprite, econ.selectedSkinId);
				ds.labelEl.textContent = `${i + 1}: ${sp.shortName.toUpperCase()}`;
				ds.labelEl.style.color = shipId === selectedFleet ? sp.accent : 'var(--nd-ink)';
				ds.slot.title = `${sp.name} — click to inspect`;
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

			ref.card.classList.toggle('nd-card-inspected', inspecting);
			ref.card.style.borderColor = inspecting
				? spec.accent
				: selected
					? 'rgba(69,200,139,0.5)'
					: '';
			ref.selectBtn.dataset.locked = unlocked ? 'false' : 'true';
			ref.selectBtn.dataset.selected = selected ? 'true' : 'false';
			ref.selectBtn.disabled = !unlocked;
			ref.selectBtn.textContent = unlocked ? (selected ? 'Active' : 'Select') : 'Locked';
			ref.selectBtn.style.borderColor = selected ? 'var(--nd-green)' : '';
			ref.selectBtn.style.color = selected ? 'var(--nd-green)' : '';

			ref.bayBtn.dataset.locked = unlocked ? 'false' : 'true';
			ref.bayBtn.dataset.selected = inBay ? 'true' : 'false';
			ref.bayBtn.disabled = !unlocked || (inBay && econ.loadout.length <= 1);
			ref.bayBtn.textContent = inBay ? `Bay ${bayIdx + 1}` : '+ Bay';
			ref.bayBtn.style.borderColor = inBay && !selected ? spec.accent : '';
			ref.bayBtn.classList.toggle('hidden', !unlocked);

			if (unlocked) {
				ref.lockBadge.textContent = inBay ? `BAY ${bayIdx + 1} · READY` : 'OWNED';
				ref.lockBadge.style.color = inBay ? 'var(--nd-green)' : 'var(--nd-cyan)';
				ref.unlockBtn.classList.add('hidden');
			} else {
				ref.lockBadge.textContent = `L${spec.minLevel} · ${spec.coinCost.toLocaleString()} SHD`;
				ref.lockBadge.style.color = 'var(--nd-amber)';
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
						? `Unlock · ${spec.coinCost.toLocaleString()} SHD`
						: check.reason === 'level_too_low'
							? `Need Lv.${spec.minLevel}`
							: `Need ${spec.coinCost.toLocaleString()} SHD`;
			}
		}

		this.showcase.sync(this.inspectedShip, econ, ui.purchasePending);
	}
}
