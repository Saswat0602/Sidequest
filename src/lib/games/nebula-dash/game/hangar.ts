import {
	MODULES,
	MODULE_ORDER,
	SHOP_UPGRADES,
	SHOP_UPGRADE_ORDER
} from '#lib/games/nebula-dash/game/catalog.js';
import type { ModuleId, PlayerState, ShopUpgradeId } from '#lib/games/nebula-dash/game/types.js';

export function getShopUpgradeCost(id: ShopUpgradeId, currentLevel: number): number {
	const spec = SHOP_UPGRADES[id];
	return spec.baseCost + Math.max(0, currentLevel) * spec.costStep;
}

export function rollHangarDraftChoices(player: PlayerState, rng: () => number): ModuleId[] {
	const pool: ModuleId[] = [];
	for (let i = 0; i < MODULE_ORDER.length; i += 1) {
		const id = MODULE_ORDER[i];
		if (player.modules[id] < MODULES[id].maxRank) {
			pool.push(id);
		}
	}
	if (pool.length === 0) {
		for (let i = 0; i < MODULE_ORDER.length; i += 1) {
			pool.push(MODULE_ORDER[i]);
		}
	}
	for (let i = pool.length - 1; i > 0; i -= 1) {
		const j = Math.floor(rng() * (i + 1));
		const tmp = pool[i];
		pool[i] = pool[j];
		pool[j] = tmp;
	}
	return pool.slice(0, Math.min(3, pool.length));
}

export function applyDraftedModule(player: PlayerState, moduleId: ModuleId | null): boolean {
	if (!moduleId) return false;
	const spec = MODULES[moduleId];
	const current = player.modules[moduleId];
	if (current >= spec.maxRank) return false;
	player.modules[moduleId] = current + 1;
	return true;
}

export function canPurchaseShopUpgrade(
	player: PlayerState,
	id: ShopUpgradeId,
	scrap: number
): boolean {
	const spec = SHOP_UPGRADES[id];
	const lvl = player.shopLevels[id];
	if (!spec.repeatable && lvl >= spec.maxLevel) return false;
	if (id === 'repair' && player.hull >= player.maxHull) return false;
	return scrap >= getShopUpgradeCost(id, lvl);
}

export function purchaseShopUpgrade(
	player: PlayerState,
	id: ShopUpgradeId,
	scrap: number
): { readonly purchased: boolean; readonly remainingScrap: number } {
	if (!canPurchaseShopUpgrade(player, id, scrap)) {
		return { purchased: false, remainingScrap: scrap };
	}
	const lvl = player.shopLevels[id];
	const cost = getShopUpgradeCost(id, lvl);
	player.shopLevels[id] = lvl + 1;

	if (id === 'repair') {
		player.hull = Math.min(player.maxHull, player.hull + Math.round(player.maxHull * 0.45));
	} else if (id === 'maxhull') {
		player.maxHull += 35;
		player.hull = Math.min(player.maxHull, player.hull + 35);
	} else if (id === 'shield') {
		player.maxShield += 25;
		player.shield = Math.min(player.maxShield, player.shield + 25);
	}

	return { purchased: true, remainingScrap: scrap - cost };
}

export function createZeroShopLevels(): Record<ShopUpgradeId, number> {
	const out: Record<ShopUpgradeId, number> = {
		repair: 0,
		damage: 0,
		firerate: 0,
		maxhull: 0,
		shield: 0,
		speed: 0,
		magnet: 0
	};
	for (let i = 0; i < SHOP_UPGRADE_ORDER.length; i += 1) {
		out[SHOP_UPGRADE_ORDER[i]] = 0;
	}
	return out;
}

export function createZeroModules(): Record<ModuleId, number> {
	return {
		multishot: 0,
		homing: 0,
		drone: 0,
		chain: 0,
		pierce: 0,
		dashnova: 0,
		cryo: 0,
		magnet: 0,
		overclock: 0
	};
}
