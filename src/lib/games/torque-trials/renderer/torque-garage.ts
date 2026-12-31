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
	readonly previewVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly upgrades: Readonly<Record<VehicleId, TorqueVehicleUpgrades>>;
	readonly purchaseStatus: string | null;
}

export interface TorqueGarageCallbacks {
	readonly onPreviewVehicle: (id: VehicleId) => void;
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

	// Vehicle selector strip: clicking ANY tab previews it; only unlocked rigs can be equipped
	const rigStrip = document.createElement('div');
	rigStrip.className = 'tt-rig-strip';
	for (let i = 0; i < VEHICLE_ORDER.length; i += 1) {
		const id = VEHICLE_ORDER[i];
		const veh = VEHICLE_PROFILES[id];
		const unlocked = state.unlockedVehicles.includes(id);
		const equipped = state.selectedVehicleId === id;
		const previewing = state.previewVehicleId === id;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `tt-rig-tab${previewing ? ' active' : ''}${unlocked ? '' : ' locked'}`;
		btn.dataset.vehicle = id;
		btn.dataset.testid = `tt-rig-${id}`;
		btn.dataset.locked = unlocked ? 'false' : 'true';
		btn.setAttribute('aria-pressed', previewing ? 'true' : 'false');
		const thumb = document.createElement('img');
		thumb.src = sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey].toDataURL();
		thumb.alt = veh.name;
		const name = document.createElement('span');
		const shortName = veh.name.split(' ')[0];
		name.textContent = equipped ? `${shortName} ✓` : unlocked ? shortName : `🔒 ${shortName}`;
		btn.append(thumb, name);
		btn.addEventListener('click', (e) => {
			blurClick(e);
			cb.onPreviewVehicle(id);
			if (unlocked && id !== state.selectedVehicleId) cb.onSelectVehicle(id);
		});
		rigStrip.appendChild(btn);
	}
	container.appendChild(rigStrip);

	const activeId = state.previewVehicleId;
	const isUnlocked = state.unlockedVehicles.includes(activeId);
	const isEquipped = state.selectedVehicleId === activeId;
	const baseVeh = VEHICLE_PROFILES[activeId];
	const ranks = state.upgrades[activeId];
	const eff = computeEffectiveVehicle(baseVeh, ranks);
	const bars = computeStatBars(eff);

	// Selected / previewed rig header + live stat bars
	const header = document.createElement('div');
	header.className = 'tt-garage-head';
	const previewWrap = document.createElement('div');
	previewWrap.className = `tt-garage-preview${isUnlocked ? '' : ' locked'}`;
	const img = document.createElement('img');
	img.src = sprites.bitmaps[baseVeh.chassisSprite as TorqueSpriteKey].toDataURL();
	img.alt = baseVeh.name;
	previewWrap.appendChild(img);

	const meta = document.createElement('div');
	meta.className = 'tt-garage-meta';
	const hTitle = document.createElement('div');
	hTitle.className = 'tt-card-title';
	hTitle.textContent = isEquipped
		? `${baseVeh.name} · ${baseVeh.driveType} · Equipped`
		: isUnlocked
			? `${baseVeh.name} · ${baseVeh.driveType}`
			: `🔒 ${baseVeh.name} · Locked`;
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

	// Locked vehicle unlock action right beside the preview (cannot equip while locked!)
	if (!isUnlocked) {
		const unlockBox = document.createElement('div');
		unlockBox.className = 'tt-unlock-box';
		const req = document.createElement('div');
		req.className = 'tt-card-meta';
		req.textContent = `Earn ${baseVeh.unlockStars}★ (${state.totalStars}/${baseVeh.unlockStars}) or buy now`;
		const buyBtn = document.createElement('button');
		buyBtn.type = 'button';
		buyBtn.className = 'tt-btn tt-btn-primary';
		buyBtn.dataset.testid = `tt-unlock-${activeId}`;
		buyBtn.textContent = `Unlock · ${baseVeh.unlockCoins.toLocaleString()} ¢`;
		buyBtn.disabled = state.coins < baseVeh.unlockCoins;
		buyBtn.addEventListener('click', (e) => {
			blurClick(e);
			cb.onBuyVehicle(activeId);
		});
		unlockBox.append(req, buyBtn);
		header.appendChild(unlockBox);
	} else if (!isEquipped) {
		const equipBtn = document.createElement('button');
		equipBtn.type = 'button';
		equipBtn.className = 'tt-btn tt-btn-primary';
		equipBtn.dataset.testid = `tt-equip-${activeId}`;
		equipBtn.textContent = 'Equip Rig';
		equipBtn.addEventListener('click', (e) => {
			blurClick(e);
			cb.onSelectVehicle(activeId);
		});
		header.appendChild(equipBtn);
	}
	container.appendChild(header);

	if (state.purchaseStatus) {
		const status = document.createElement('div');
		status.className = 'tt-purchase-status';
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		status.textContent = state.purchaseStatus;
		container.appendChild(status);
	}

	// Flat hairline upgrade list (disabled cleanly while previewing a locked rig)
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
		if (!isUnlocked) {
			buyBtn.textContent = 'Locked';
			buyBtn.disabled = true;
		} else if (cost === null) {
			buyBtn.textContent = 'MAX';
			buyBtn.disabled = true;
		} else {
			buyBtn.textContent = `${cost.toLocaleString()} ¢`;
			buyBtn.disabled = state.coins < cost;
		}
		buyBtn.addEventListener('click', (e) => {
			blurClick(e);
			if (isUnlocked) cb.onBuyUpgrade(activeId, key);
		});

		row.append(info, buyBtn);
		list.appendChild(row);
	}
	container.appendChild(list);
}
