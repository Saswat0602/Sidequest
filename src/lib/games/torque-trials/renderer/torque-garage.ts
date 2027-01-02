import {
	MAX_EQUIPPED_PARTS,
	TUNING_PART_ORDER,
	TUNING_PART_SPECS,
	type TuningPartId
} from '#lib/games/torque-trials/game/tuning-parts.js';
import type {
	TorqueUpgradeKey,
	TorqueVehicleUpgrades,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import {
	computeEffectiveVehicle,
	computeStatBars,
	getFourthPillarLabel,
	getUpgradeCost,
	MAX_UPGRADE_RANK,
	UPGRADE_KEYS,
	UPGRADE_SPECS
} from '#lib/games/torque-trials/game/upgrades.js';
import { VEHICLE_ORDER, VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';
import {
	TORQUE_PAINT_ORDER,
	TORQUE_PAINT_SWATCHES,
	type TorquePaintId
} from '#lib/games/torque-trials/progression/save.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

export interface TorqueGarageState {
	readonly coins: number;
	readonly gems: number;
	readonly totalStars: number;
	readonly selectedVehicleId: VehicleId;
	readonly previewVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly upgrades: Readonly<Record<VehicleId, TorqueVehicleUpgrades>>;
	readonly ownedParts: readonly TuningPartId[];
	readonly equippedParts: readonly TuningPartId[];
	readonly ownedPaints: readonly TorquePaintId[];
	readonly selectedPaints: Readonly<Partial<Record<VehicleId, TorquePaintId>>>;
	readonly purchaseStatus: string | null;
}

export interface TorqueGarageCallbacks {
	readonly onPreviewVehicle: (id: VehicleId) => void;
	readonly onSelectVehicle: (id: VehicleId) => void;
	readonly onBuyVehicle: (id: VehicleId) => void;
	readonly onBuyUpgrade: (vehicleId: VehicleId, key: TorqueUpgradeKey) => void;
	readonly onBuyPart: (partId: TuningPartId) => void;
	readonly onTogglePart: (partId: TuningPartId) => void;
	readonly onBuyPaint: (paintId: TorquePaintId) => void;
	readonly onSelectPaint: (vehicleId: VehicleId, paintId: TorquePaintId) => void;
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

	// 12-rig selector strip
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
	const fourthLabel = getFourthPillarLabel(baseVeh);

	// Preview header + stat bars
	const header = document.createElement('div');
	header.className = 'tt-garage-head';
	const previewWrap = document.createElement('div');
	previewWrap.className = `tt-garage-preview${isUnlocked ? '' : ' locked'}`;
	const activePaint = state.selectedPaints[activeId] ?? 'stock';
	const paintHex = TORQUE_PAINT_SWATCHES[activePaint].hex;
	if (paintHex) previewWrap.style.borderBottom = `3px solid ${paintHex}`;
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
		[fourthLabel, bars.fuel]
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

	// Lv.1-20 Upgrade bars
	const list = document.createElement('div');
	list.className = 'tt-upgrade-list';
	for (let i = 0; i < UPGRADE_KEYS.length; i += 1) {
		const key = UPGRADE_KEYS[i];
		const spec = UPGRADE_SPECS[key];
		const lvl = ranks[key];
		const cost = getUpgradeCost(key, lvl);
		const row = document.createElement('div');
		row.className = 'tt-upgrade-row';
		const info = document.createElement('div');
		info.className = 'tt-upgrade-info';
		const title = document.createElement('div');
		title.className = 'tt-card-title';
		title.textContent = `${key === 'fuel' ? fourthLabel : spec.label}  Lv.${lvl}/${MAX_UPGRADE_RANK}`;
		const desc = document.createElement('div');
		desc.className = 'tt-card-meta';
		desc.textContent = spec.desc;
		const bar = document.createElement('div');
		bar.className = 'tt-stat-track';
		const barFill = document.createElement('div');
		barFill.className = 'tt-stat-fill';
		barFill.style.transform = `scaleX(${(lvl / MAX_UPGRADE_RANK).toFixed(3)})`;
		bar.appendChild(barFill);
		info.append(title, desc, bar);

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

	// 16 Tuning Parts (max 3 equipped slots)
	const partHead = document.createElement('div');
	partHead.className = 'tt-subhead';
	partHead.textContent = `Tuning Parts · ${state.equippedParts.length}/${MAX_EQUIPPED_PARTS} Equipped`;
	container.appendChild(partHead);

	const partsGrid = document.createElement('div');
	partsGrid.className = 'tt-parts-grid';
	for (let i = 0; i < TUNING_PART_ORDER.length; i += 1) {
		const pid = TUNING_PART_ORDER[i];
		const spec = TUNING_PART_SPECS[pid];
		const owned = state.ownedParts.includes(pid);
		const equipped = state.equippedParts.includes(pid);
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `tt-part-btn${equipped ? ' equipped' : owned ? ' owned' : ''}`;
		btn.dataset.testid = `tt-part-${pid}`;
		btn.setAttribute('aria-pressed', equipped ? 'true' : 'false');
		const pImg = document.createElement('img');
		pImg.src = sprites.bitmaps[spec.spriteKey].toDataURL();
		pImg.alt = '';
		const pLabel = document.createElement('strong');
		pLabel.textContent = spec.label;
		const pCost = document.createElement('span');
		if (equipped) pCost.textContent = 'Equipped ✓';
		else if (owned) pCost.textContent = 'Equip';
		else
			pCost.textContent =
				spec.costGems > 0 ? `${spec.costCoins}¢ + ${spec.costGems}◆` : `${spec.costCoins}¢`;
		btn.disabled = !owned && (state.coins < spec.costCoins || state.gems < spec.costGems);
		btn.title = spec.desc;
		btn.addEventListener('click', (e) => {
			blurClick(e);
			if (owned) cb.onTogglePart(pid);
			else cb.onBuyPart(pid);
		});
		btn.append(pImg, pLabel, pCost);
		partsGrid.appendChild(btn);
	}
	container.appendChild(partsGrid);

	// Paint swatches
	const paintHead = document.createElement('div');
	paintHead.className = 'tt-subhead';
	paintHead.textContent = 'Chassis Paint';
	container.appendChild(paintHead);
	const paintRow = document.createElement('div');
	paintRow.className = 'tt-paint-row';
	for (let i = 0; i < TORQUE_PAINT_ORDER.length; i += 1) {
		const pId = TORQUE_PAINT_ORDER[i];
		const sw = TORQUE_PAINT_SWATCHES[pId];
		const owned = state.ownedPaints.includes(pId);
		const sel = activePaint === pId;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `tt-paint-btn${sel ? ' active' : ''}`;
		btn.dataset.testid = `tt-paint-${pId}`;
		const dot = document.createElement('span');
		dot.className = 'tt-paint-dot';
		dot.style.background = sw.hex || '#888880';
		const txt = document.createElement('span');
		txt.textContent = owned ? (sel ? `${sw.label} ✓` : sw.label) : `${sw.label} · ${sw.costCoins}¢`;
		btn.disabled = !owned && state.coins < sw.costCoins;
		btn.addEventListener('click', (e) => {
			blurClick(e);
			if (owned) cb.onSelectPaint(activeId, pId);
			else cb.onBuyPaint(pId);
		});
		btn.append(dot, txt);
		paintRow.appendChild(btn);
	}
	container.appendChild(paintRow);
}
