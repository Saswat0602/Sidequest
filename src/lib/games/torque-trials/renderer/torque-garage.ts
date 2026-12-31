import {
	computeEffectiveVehicle,
	computeStatBars,
	getUpgradeCost,
	MAX_UPGRADE_RANK,
	UPGRADE_KEYS,
	UPGRADE_SPECS
} from '#lib/games/torque-trials/game/upgrades.js';
import type {
	TorqueUpgradeKey,
	TorqueVehicleUpgrades,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import { VEHICLE_ORDER, VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

export interface TorqueGarageState {
	readonly coins: number;
	readonly totalStars: number;
	readonly selectedVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly upgrades: Readonly<Record<VehicleId, TorqueVehicleUpgrades>>;
	readonly purchaseStatus: string | null;
}

export interface TorqueGarageCallbacks {
	readonly onSelectVehicle: (id: VehicleId) => void;
	readonly onBuyVehicle: (id: VehicleId) => void;
	readonly onBuyUpgrade: (vehicleId: VehicleId, key: TorqueUpgradeKey) => void;
}

function blurClick(e: Event): void {
	if (e.currentTarget instanceof HTMLElement) e.currentTarget.blur();
}

export function renderTorqueGarage(
	container: HTMLElement,
	state: TorqueGarageState,
	sprites: BakedTorqueSprites,
	cb: TorqueGarageCallbacks
): void {
	container.textContent = '';

	// Vehicle selector strip (flat tabs + hairline bottom divider)
	const rigStrip = document.createElement('div');
	rigStrip.className = 'tt-rig-strip';
	for (let i = 0; i < VEHICLE_ORDER.length; i += 1) {
		const id = VEHICLE_ORDER[i];
		const veh = VEHICLE_PROFILES[id];
		const unlocked = state.unlockedVehicles.includes(id);
		const active = state.selectedVehicleId === id;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `tt-rig-tab${active ? ' active' : ''}`;
		btn.dataset.vehicle = id;
		btn.dataset.testid = `tt-rig-${id}`;
		btn.setAttribute('aria-pressed', active ? 'true' : 'false');
		const thumb = document.createElement('img');
		thumb.src = sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey].toDataURL();
		thumb.alt = veh.name;
		const name = document.createElement('span');
		name.textContent = unlocked ? veh.name.split(' ')[0] : `🔒 ${veh.name.split(' ')[0]}`;
		btn.append(thumb, name);
		btn.addEventListener('click', (e) => {
			blurClick(e);
			if (unlocked) cb.onSelectVehicle(id);
			else cb.onBuyVehicle(id);
		});
		rigStrip.appendChild(btn);
	}
	container.appendChild(rigStrip);

	const activeId = state.selectedVehicleId;
	const baseVeh = VEHICLE_PROFILES[activeId];
	const ranks = state.upgrades[activeId];
	const eff = computeEffectiveVehicle(baseVeh, ranks);
	const bars = computeStatBars(eff);

	// Selected rig header + live stat bars
	const header = document.createElement('div');
	header.className = 'tt-garage-head';
	const previewWrap = document.createElement('div');
	previewWrap.className = 'tt-garage-preview';
	const img = document.createElement('img');
	img.src = sprites.bitmaps[baseVeh.chassisSprite as TorqueSpriteKey].toDataURL();
	img.alt = baseVeh.name;
	previewWrap.appendChild(img);

	const meta = document.createElement('div');
	meta.className = 'tt-garage-meta';
	const hTitle = document.createElement('div');
	hTitle.className = 'tt-card-title';
	hTitle.textContent = `${baseVeh.name} · ${baseVeh.driveType}`;
	const hDesc = document.createElement('div');
	hDesc.className = 'tt-card-meta';
	hDesc.textContent = baseVeh.desc;

	const stats = document.createElement('div');
	stats.className = 'tt-stat-bars';
	const barEntries: readonly [string, number][] = [
		['Speed', bars.speed],
		['Torque', bars.torque],
		['Grip', bars.grip],
		['Fuel', bars.fuel]
	];
	for (let i = 0; i < barEntries.length; i += 1) {
		const [label, pct] = barEntries[i];
		const row = document.createElement('div');
		row.className = 'tt-stat-row';
		const lbl = document.createElement('span');
		lbl.textContent = label;
		const track = document.createElement('div');
		track.className = 'tt-stat-track';
		const fill = document.createElement('div');
		fill.className = 'tt-stat-fill';
		fill.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
		track.appendChild(fill);
		const num = document.createElement('span');
		num.textContent = `${pct}`;
		row.append(lbl, track, num);
		stats.appendChild(row);
	}
	meta.append(hTitle, hDesc, stats);
	header.append(previewWrap, meta);
	container.appendChild(header);

	if (state.purchaseStatus) {
		const status = document.createElement('div');
		status.className = 'tt-purchase-status';
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		status.textContent = state.purchaseStatus;
		container.appendChild(status);
	}

	// Flat hairline upgrade list (divide-y, zero nested boxes)
	const list = document.createElement('div');
	list.className = 'tt-upgrade-list';
	for (let i = 0; i < UPGRADE_KEYS.length; i += 1) {
		const key = UPGRADE_KEYS[i];
		const spec = UPGRADE_SPECS[key];
		const rank = ranks[key];
		const cost = getUpgradeCost(key, rank);

		const row = document.createElement('div');
		row.className = 'tt-upgrade-row';

		const info = document.createElement('div');
		info.className = 'tt-upgrade-info';
		const title = document.createElement('div');
		title.className = 'tt-card-title';
		title.textContent = `${spec.label}  Lv.${rank}/${MAX_UPGRADE_RANK}`;
		const desc = document.createElement('div');
		desc.className = 'tt-card-meta';
		desc.textContent = spec.desc;

		const pips = document.createElement('div');
		pips.className = 'tt-pips';
		for (let p = 0; p < MAX_UPGRADE_RANK; p += 1) {
			const pip = document.createElement('span');
			pip.className = `tt-pip${p < rank ? ' on' : ''}`;
			pips.appendChild(pip);
		}
		info.append(title, desc, pips);

		const buyBtn = document.createElement('button');
		buyBtn.type = 'button';
		buyBtn.className = 'tt-btn tt-btn-primary tt-buy-btn';
		buyBtn.dataset.upgrade = key;
		buyBtn.dataset.testid = `tt-upgrade-${key}`;
		if (cost === null) {
			buyBtn.textContent = 'MAX';
			buyBtn.disabled = true;
		} else {
			buyBtn.textContent = `${cost.toLocaleString()} ¢`;
			buyBtn.disabled = state.coins < cost;
		}
		buyBtn.addEventListener('click', (e) => {
			blurClick(e);
			cb.onBuyUpgrade(activeId, key);
		});

		row.append(info, buyBtn);
		list.appendChild(row);
	}
	container.appendChild(list);

	// Locked vehicle coin-unlock shelf (only shown if any rig is still locked)
	const locked = VEHICLE_ORDER.filter((id) => !state.unlockedVehicles.includes(id));
	if (locked.length > 0) {
		const lockHead = document.createElement('div');
		lockHead.className = 'tt-kicker';
		lockHead.style.marginTop = '10px';
		lockHead.textContent = 'Unlock Vehicles (Stars OR Coins)';
		container.appendChild(lockHead);
		const lockList = document.createElement('div');
		lockList.className = 'tt-upgrade-list';
		for (let i = 0; i < locked.length; i += 1) {
			const id = locked[i];
			const veh = VEHICLE_PROFILES[id];
			const row = document.createElement('div');
			row.className = 'tt-upgrade-row';
			const info = document.createElement('div');
			info.className = 'tt-upgrade-info';
			info.innerHTML = `<div class="tt-card-title">${veh.name}</div><div class="tt-card-meta">Unlock at ${veh.unlockStars}★ or buy with coins</div>`;
			const buy = document.createElement('button');
			buy.type = 'button';
			buy.className = 'tt-btn';
			buy.textContent = `${veh.unlockCoins.toLocaleString()} ¢`;
			buy.disabled = state.coins < veh.unlockCoins;
			buy.addEventListener('click', (e) => {
				blurClick(e);
				cb.onBuyVehicle(id);
			});
			row.append(info, buy);
			lockList.appendChild(row);
		}
		container.appendChild(lockList);
	}
}
