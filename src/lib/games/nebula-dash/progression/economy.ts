import {
	createZeroPermUpgrades,
	getPermUpgradeCost,
	PERM_UPGRADE_ORDER,
	PERM_UPGRADES
} from '#lib/games/nebula-dash/game/armory-catalog.js';
import {
	FLEET_SHIPS,
	isFleetShipId,
	MAX_HANGAR_LOADOUT_SIZE,
	PILOT_MAX_LEVEL,
	resolveCanonicalShipId,
	type FleetShipId,
	type PermUpgradeId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import {
	isShipSkinId,
	SHIP_SKINS,
	type ShipSkinId
} from '#lib/games/nebula-dash/renderer/assets/skins.js';
import {
	appendPurchaseId,
	applyRunRewardToWallet,
	canUnlockItem,
	createDefaultWallet,
	normalizeWallet,
	sanitizeNonNegativeInt,
	sanitizePurchaseIdList,
	spendWalletCoins,
	type PurchaseRequest,
	type WalletState
} from '#lib/platform/progression/economy.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export interface NebulaEconomySnapshot {
	readonly wallet: WalletState;
	readonly unlockedShips: readonly FleetShipId[];
	readonly unlockedSkins: readonly ShipSkinId[];
	readonly selectedFleetShip: FleetShipId;
	readonly selectedSkinId: ShipSkinId;
	readonly loadout: readonly FleetShipId[];
	readonly permUpgrades: Readonly<Record<PermUpgradeId, number>>;
	readonly recentPurchaseIds: readonly string[];
	readonly grandfatheredLegacy: boolean;
}

export function createDefaultNebulaEconomy(): NebulaEconomySnapshot {
	return {
		wallet: createDefaultWallet(),
		unlockedShips: ['mk1_viper'],
		unlockedSkins: ['factory'],
		selectedFleetShip: 'mk1_viper',
		selectedSkinId: 'factory',
		loadout: ['mk1_viper'],
		permUpgrades: createZeroPermUpgrades(),
		recentPurchaseIds: [],
		grandfatheredLegacy: false
	};
}

export function sanitizeNebulaEconomy(raw: Record<string, unknown>): NebulaEconomySnapshot {
	const wallet = normalizeWallet(raw.wallet, PILOT_MAX_LEVEL);
	const shipSet = new Set<FleetShipId>(['mk1_viper']);
	if (Array.isArray(raw.unlockedShips)) {
		for (const item of raw.unlockedShips) {
			if (isFleetShipId(item)) shipSet.add(item);
		}
	}
	const unlockedShips = [...shipSet];

	const skinSet = new Set<ShipSkinId>(['factory']);
	if (Array.isArray(raw.unlockedSkins)) {
		for (const item of raw.unlockedSkins) {
			if (isShipSkinId(item)) skinSet.add(item);
		}
	}
	const unlockedSkins = [...skinSet];

	const rawSelected = resolveCanonicalShipId(raw.selectedFleetShip ?? raw.selectedShipId);
	const selectedFleetShip: FleetShipId = shipSet.has(rawSelected) ? rawSelected : 'mk1_viper';
	const selectedSkinId: ShipSkinId =
		isShipSkinId(raw.selectedSkinId) && skinSet.has(raw.selectedSkinId)
			? raw.selectedSkinId
			: 'factory';

	const loadout: FleetShipId[] = [];
	if (Array.isArray(raw.loadout)) {
		for (const item of raw.loadout) {
			if (
				isFleetShipId(item) &&
				shipSet.has(item) &&
				!loadout.includes(item) &&
				loadout.length < MAX_HANGAR_LOADOUT_SIZE
			) {
				loadout.push(item);
			}
		}
	}
	if (!loadout.includes(selectedFleetShip)) {
		loadout.unshift(selectedFleetShip);
		if (loadout.length > MAX_HANGAR_LOADOUT_SIZE) loadout.length = MAX_HANGAR_LOADOUT_SIZE;
	}

	const permRec = isPlainRecord(raw.permUpgrades) ? raw.permUpgrades : {};
	const permUpgrades = createZeroPermUpgrades();
	for (const id of PERM_UPGRADE_ORDER) {
		permUpgrades[id] = sanitizeNonNegativeInt(permRec[id], 0, PERM_UPGRADES[id].maxRank);
	}

	return {
		wallet,
		unlockedShips,
		unlockedSkins,
		selectedFleetShip,
		selectedSkinId,
		loadout,
		permUpgrades,
		recentPurchaseIds: sanitizePurchaseIdList(raw.recentPurchaseIds),
		grandfatheredLegacy: raw.grandfatheredLegacy === true
	};
}

export function readNebulaEconomy(save: NebulaSaveData): NebulaEconomySnapshot {
	return sanitizeNebulaEconomy(save as unknown as Record<string, unknown>);
}

/**
 * One-time idempotent grant so returning v1 players with verified scores keep their prior ships.
 */
export function applyLegacyGrandfathering(
	econ: NebulaEconomySnapshot,
	hasVerifiedScores: boolean
): NebulaEconomySnapshot {
	if (!hasVerifiedScores || econ.grandfatheredLegacy) return econ;
	const ships = new Set<FleetShipId>(econ.unlockedShips);
	ships.add('mk4_phantom');
	ships.add('mk5_aegis');
	const granted = applyRunRewardToWallet(
		econ.wallet,
		{ xpDelta: econ.wallet.xp < 220 ? 220 - econ.wallet.xp : 0, coinsDelta: 450 },
		PILOT_MAX_LEVEL
	).wallet;
	const loadout: FleetShipId[] = [...econ.loadout];
	for (const s of ['mk4_phantom', 'mk5_aegis'] as const) {
		if (!loadout.includes(s) && loadout.length < MAX_HANGAR_LOADOUT_SIZE) loadout.push(s);
	}
	return {
		...econ,
		wallet: granted,
		unlockedShips: [...ships],
		loadout,
		grandfatheredLegacy: true
	};
}

export type NebulaPurchaseOutcome =
	| {
			readonly ok: true;
			readonly duplicate: boolean;
			readonly coinsSpent: number;
			readonly wallet: WalletState;
			readonly save: NebulaSaveData;
	  }
	| { readonly ok: false; readonly status: 400 | 409; readonly error: string };

export function applyNebulaPurchase(
	save: NebulaSaveData,
	req: PurchaseRequest
): NebulaPurchaseOutcome {
	const econ = readNebulaEconomy(save);
	if (econ.recentPurchaseIds.includes(req.purchaseId)) {
		return { ok: true, duplicate: true, coinsSpent: 0, wallet: econ.wallet, save };
	}

	let nextEcon: NebulaEconomySnapshot;
	let coinsSpent: number;

	if (req.kind === 'ship') {
		if (!isFleetShipId(req.itemId)) return { ok: false, status: 400, error: 'Unknown fighter.' };
		const spec = FLEET_SHIPS[req.itemId];
		const check = canUnlockItem({
			requirement: { minLevel: spec.minLevel, coinCost: spec.coinCost },
			wallet: econ.wallet,
			alreadyUnlocked: econ.unlockedShips.includes(req.itemId)
		});
		if (!check.ok) {
			return { ok: false, status: 409, error: formatUnlockError(check.reason, spec.minLevel) };
		}
		const wallet = spendWalletCoins(econ.wallet, spec.coinCost);
		if (!wallet) return { ok: false, status: 409, error: 'Insufficient Aether Shards.' };
		coinsSpent = spec.coinCost;
		const loadout =
			econ.loadout.length < MAX_HANGAR_LOADOUT_SIZE && !econ.loadout.includes(req.itemId)
				? [...econ.loadout, req.itemId]
				: econ.loadout;
		nextEcon = {
			...econ,
			wallet,
			unlockedShips: [...econ.unlockedShips, req.itemId],
			selectedFleetShip: req.itemId,
			loadout,
			recentPurchaseIds: appendPurchaseId(econ.recentPurchaseIds, req.purchaseId)
		};
	} else if (req.kind === 'skin') {
		if (!isShipSkinId(req.itemId)) return { ok: false, status: 400, error: 'Unknown hull skin.' };
		const spec = SHIP_SKINS[req.itemId];
		const check = canUnlockItem({
			requirement: { minLevel: spec.minLevel, coinCost: spec.coinCost },
			wallet: econ.wallet,
			alreadyUnlocked: econ.unlockedSkins.includes(req.itemId)
		});
		if (!check.ok) {
			return { ok: false, status: 409, error: formatUnlockError(check.reason, spec.minLevel) };
		}
		const wallet = spendWalletCoins(econ.wallet, spec.coinCost);
		if (!wallet) return { ok: false, status: 409, error: 'Insufficient Aether Shards.' };
		coinsSpent = spec.coinCost;
		nextEcon = {
			...econ,
			wallet,
			unlockedSkins: [...econ.unlockedSkins, req.itemId],
			selectedSkinId: req.itemId,
			recentPurchaseIds: appendPurchaseId(econ.recentPurchaseIds, req.purchaseId)
		};
	} else if (req.kind === 'upgrade') {
		if (!PERM_UPGRADE_ORDER.includes(req.itemId as PermUpgradeId)) {
			return { ok: false, status: 400, error: 'Unknown Armory upgrade.' };
		}
		const id = req.itemId as PermUpgradeId;
		const rank = econ.permUpgrades[id];
		if (rank >= PERM_UPGRADES[id].maxRank) {
			return { ok: false, status: 409, error: 'Upgrade already at max rank.' };
		}
		const cost = getPermUpgradeCost(id, rank);
		const wallet = spendWalletCoins(econ.wallet, cost);
		if (!wallet) return { ok: false, status: 409, error: 'Insufficient Aether Shards.' };
		coinsSpent = cost;
		nextEcon = {
			...econ,
			wallet,
			permUpgrades: { ...econ.permUpgrades, [id]: rank + 1 },
			recentPurchaseIds: appendPurchaseId(econ.recentPurchaseIds, req.purchaseId)
		};
	} else {
		return { ok: false, status: 400, error: 'Unsupported purchase category.' };
	}

	return {
		ok: true,
		duplicate: false,
		coinsSpent,
		wallet: nextEcon.wallet,
		save: { ...save, ...nextEcon }
	};
}

function formatUnlockError(reason: string, minLevel: number): string {
	if (reason === 'already_unlocked') return 'Item already unlocked.';
	if (reason === 'level_too_low') return `Reach Pilot Lv.${minLevel} to unlock.`;
	if (reason === 'insufficient_coins') return 'Insufficient Aether Shards.';
	return 'Unlock prerequisite missing.';
}
