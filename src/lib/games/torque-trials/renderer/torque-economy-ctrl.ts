import { spendWalletCoins } from '#lib/platform/progression/economy.js';
import {
	createPurchaseId,
	submitServerPurchase
} from '#lib/platform/progression/purchase-client.js';
import {
	MAX_EQUIPPED_PARTS,
	TUNING_PART_ORDER,
	TUNING_PART_SPECS,
	type TuningPartId
} from '#lib/games/torque-trials/game/tuning-parts.js';
import type { TorqueUpgradeKey, VehicleId } from '#lib/games/torque-trials/game/types.js';
import { getUpgradeCost, MAX_UPGRADE_RANK } from '#lib/games/torque-trials/game/upgrades.js';
import { VEHICLE_ORDER, VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';
import {
	parseTorqueSave,
	TORQUE_PAINT_ORDER,
	TORQUE_PAINT_SWATCHES,
	type TorquePaintId,
	type TorqueSaveData
} from '#lib/games/torque-trials/progression/save.js';

export interface EconomyHost {
	readonly slug: string;
	readonly getOwner: () => string | null;
	readonly isAlive: () => boolean;
	readonly getSave: () => TorqueSaveData;
	readonly commitSave: (next: TorqueSaveData, persistRemote: boolean) => void;
	readonly setStatus: (msg: string | null) => void;
	readonly onPurchased: () => void;
}

export class TorqueEconomyController {
	private readonly host: EconomyHost;

	constructor(host: EconomyHost) {
		this.host = host;
	}

	private sendServer(
		kind: 'upgrade' | 'vehicle' | 'part' | 'paint',
		itemId: string,
		prefix: string,
		pendingMsg: string,
		successMsg: (next: TorqueSaveData) => string
	): void {
		const owner = this.host.getOwner();
		if (!owner) return;
		this.host.setStatus(pendingMsg);
		void submitServerPurchase({
			slug: this.host.slug,
			accountId: owner,
			online: navigator.onLine !== false,
			request: { purchaseId: createPurchaseId(prefix), kind, itemId }
		}).then((res) => {
			if (!this.host.isAlive()) return;
			if (res.ok) {
				this.host.onPurchased();
				const next = parseTorqueSave(res.purchase.state);
				this.host.commitSave(next, false);
				this.host.setStatus(successMsg(next));
			} else {
				this.host.setStatus(res.error);
			}
		});
	}

	public buyUpgrade(vehicleId: VehicleId, key: TorqueUpgradeKey): void {
		const save = this.host.getSave();
		const lvl = save.upgrades[vehicleId][key];
		const cost = getUpgradeCost(key, lvl);
		if (cost === null || lvl >= MAX_UPGRADE_RANK) return;
		if (!this.host.getOwner()) {
			const nextWallet = spendWalletCoins(save.wallet, cost);
			if (!nextWallet) return this.host.setStatus('Not enough coins.');
			this.host.onPurchased();
			this.host.commitSave(
				{
					...save,
					wallet: nextWallet,
					upgrades: {
						...save.upgrades,
						[vehicleId]: { ...save.upgrades[vehicleId], [key]: lvl + 1 }
					}
				},
				true
			);
			this.host.setStatus(`Upgraded ${key} to Lv.${lvl + 1}!`);
			return;
		}
		this.sendServer(
			'upgrade',
			`${vehicleId}:${key}`,
			'ttup',
			'Saving upgrade…',
			(next) => `Upgraded ${key} to Lv.${next.upgrades[vehicleId][key]}!`
		);
	}

	public buyVehicle(id: VehicleId): void {
		const save = this.host.getSave();
		if (save.unlockedVehicles.includes(id)) return;
		const cost = VEHICLE_PROFILES[id].unlockCoins;
		if (!this.host.getOwner()) {
			const nextWallet = spendWalletCoins(save.wallet, cost);
			if (!nextWallet) return this.host.setStatus('Not enough coins.');
			this.host.onPurchased();
			const unlocked = VEHICLE_ORDER.filter((v) => v === id || save.unlockedVehicles.includes(v));
			this.host.commitSave(
				{ ...save, wallet: nextWallet, unlockedVehicles: unlocked, selectedVehicleId: id },
				true
			);
			this.host.setStatus(`Unlocked ${VEHICLE_PROFILES[id].name}!`);
			return;
		}
		this.sendServer(
			'vehicle',
			id,
			'ttveh',
			'Unlocking vehicle…',
			() => `Unlocked ${VEHICLE_PROFILES[id].name}!`
		);
	}

	public buyPart(partId: TuningPartId): void {
		const save = this.host.getSave();
		if (save.ownedParts.includes(partId)) return;
		const spec = TUNING_PART_SPECS[partId];
		if (!this.host.getOwner()) {
			if (save.gems < spec.costGems) return this.host.setStatus('Not enough gems.');
			const nextWallet = spendWalletCoins(save.wallet, spec.costCoins);
			if (!nextWallet) return this.host.setStatus('Not enough coins.');
			this.host.onPurchased();
			const ownedParts = TUNING_PART_ORDER.filter(
				(p) => p === partId || save.ownedParts.includes(p)
			);
			const equippedParts =
				save.equippedParts.length < MAX_EQUIPPED_PARTS
					? [...save.equippedParts, partId]
					: save.equippedParts;
			this.host.commitSave(
				{ ...save, wallet: nextWallet, gems: save.gems - spec.costGems, ownedParts, equippedParts },
				true
			);
			this.host.setStatus(`Unlocked ${spec.label}!`);
			return;
		}
		this.sendServer('part', partId, 'ttprt', 'Unlocking part…', () => `Unlocked ${spec.label}!`);
	}

	public togglePart(partId: TuningPartId): void {
		const save = this.host.getSave();
		if (!save.ownedParts.includes(partId)) return;
		const equipped = save.equippedParts.includes(partId)
			? save.equippedParts.filter((p) => p !== partId)
			: save.equippedParts.length < MAX_EQUIPPED_PARTS
				? [...save.equippedParts, partId]
				: [...save.equippedParts.slice(1), partId];
		this.host.commitSave({ ...save, equippedParts: equipped }, true);
		this.host.setStatus(
			equipped.includes(partId)
				? `Equipped ${TUNING_PART_SPECS[partId].label} (${equipped.length}/${MAX_EQUIPPED_PARTS})`
				: `Unequipped ${TUNING_PART_SPECS[partId].label}`
		);
	}

	public buyPaint(paintId: TorquePaintId): void {
		const save = this.host.getSave();
		if (save.ownedPaints.includes(paintId)) return;
		const sw = TORQUE_PAINT_SWATCHES[paintId];
		if (!this.host.getOwner()) {
			const nextWallet = spendWalletCoins(save.wallet, sw.costCoins);
			if (!nextWallet) return this.host.setStatus('Not enough coins.');
			this.host.onPurchased();
			const ownedPaints = TORQUE_PAINT_ORDER.filter(
				(p) => p === paintId || save.ownedPaints.includes(p)
			);
			this.host.commitSave({ ...save, wallet: nextWallet, ownedPaints }, true);
			this.host.setStatus(`Unlocked ${sw.label} paint!`);
			return;
		}
		this.sendServer(
			'paint',
			paintId,
			'ttpnt',
			'Unlocking paint…',
			() => `Unlocked ${sw.label} paint!`
		);
	}

	public selectPaint(vehicleId: VehicleId, paintId: TorquePaintId): void {
		const save = this.host.getSave();
		if (!save.ownedPaints.includes(paintId)) return;
		this.host.commitSave(
			{ ...save, selectedPaints: { ...save.selectedPaints, [vehicleId]: paintId } },
			true
		);
	}
}
