import {
	createZeroShooterUpgrades,
	getShooterUpgradeCost,
	SHOOTER_MAX_LEVEL,
	SHOOTER_UPGRADE_ORDER,
	SHOOTER_UPGRADES,
	WEAPON_UNLOCKS
} from '#lib/games/shooter/game/armory-catalog.js';
import type { ShooterUpgradeId, WeaponId } from '#lib/games/shooter/game/types.js';
import {
	isWeaponId,
	MAX_SHOOTER_LOADOUT_SIZE,
	STARTER_WEAPON_ORDER,
	WEAPON_ORDER
} from '#lib/games/shooter/game/weapons.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import {
	appendPurchaseId,
	canUnlockItem,
	createDefaultWallet,
	normalizeWallet,
	sanitizeNonNegativeInt,
	sanitizePurchaseIdList,
	spendWalletCoins,
	type WalletState
} from '#lib/platform/progression/economy.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export interface NormalizedShooterEconomy {
	readonly wallet: WalletState;
	readonly unlockedWeapons: readonly WeaponId[];
	readonly loadout: readonly WeaponId[];
	readonly upgrades: Record<ShooterUpgradeId, number>;
	readonly recentPurchaseIds: readonly string[];
}

export function normalizeShooterUpgrades(raw: unknown): Record<ShooterUpgradeId, number> {
	const out = createZeroShooterUpgrades();
	if (!isPlainRecord(raw)) return out;
	for (const id of SHOOTER_UPGRADE_ORDER) {
		out[id] = sanitizeNonNegativeInt(raw[id], 0, SHOOTER_UPGRADES[id].maxRank);
	}
	return out;
}

export function normalizeUnlockedWeapons(raw: unknown): readonly WeaponId[] {
	const seen = new Set<WeaponId>(STARTER_WEAPON_ORDER);
	if (Array.isArray(raw)) {
		for (const item of raw) {
			if (isWeaponId(item)) seen.add(item);
		}
	}
	return WEAPON_ORDER.filter((id) => seen.has(id));
}

export function normalizeShooterLoadout(
	raw: unknown,
	unlocked: readonly WeaponId[]
): readonly WeaponId[] {
	const out: WeaponId[] = [];
	if (Array.isArray(raw)) {
		for (const item of raw) {
			if (
				isWeaponId(item) &&
				unlocked.includes(item) &&
				!out.includes(item) &&
				out.length < MAX_SHOOTER_LOADOUT_SIZE
			) {
				out.push(item);
			}
		}
	}
	for (const fallback of unlocked) {
		if (out.length >= MAX_SHOOTER_LOADOUT_SIZE) break;
		if (!out.includes(fallback)) out.push(fallback);
	}
	return out;
}

export function readShooterEconomy(save: ShooterSaveData): NormalizedShooterEconomy {
	const wallet = save.wallet
		? normalizeWallet(save.wallet, SHOOTER_MAX_LEVEL)
		: createDefaultWallet();
	const unlockedWeapons = normalizeUnlockedWeapons(save.unlockedWeapons);
	const loadout = normalizeShooterLoadout(save.loadout, unlockedWeapons);
	const upgrades = normalizeShooterUpgrades(save.upgrades);
	const recentPurchaseIds = sanitizePurchaseIdList(save.recentPurchaseIds);
	return { wallet, unlockedWeapons, loadout, upgrades, recentPurchaseIds };
}

export function mergeShooterEconomy(
	a: ShooterSaveData,
	b: ShooterSaveData
): NormalizedShooterEconomy {
	const ea = readShooterEconomy(a);
	const eb = readShooterEconomy(b);
	const xp = Math.max(ea.wallet.xp, eb.wallet.xp);
	const lifetimeCoins = Math.max(ea.wallet.lifetimeCoins, eb.wallet.lifetimeCoins);
	const coins = Math.max(ea.wallet.coins, eb.wallet.coins);
	const wallet = normalizeWallet({ xp, coins, lifetimeCoins }, SHOOTER_MAX_LEVEL);
	const unlockedWeapons = normalizeUnlockedWeapons([...ea.unlockedWeapons, ...eb.unlockedWeapons]);
	const loadout = normalizeShooterLoadout(ea.loadout, unlockedWeapons);
	const upgrades = createZeroShooterUpgrades();
	for (const id of SHOOTER_UPGRADE_ORDER) {
		upgrades[id] = Math.max(ea.upgrades[id], eb.upgrades[id]);
	}
	const recentPurchaseIds = sanitizePurchaseIdList([
		...ea.recentPurchaseIds,
		...eb.recentPurchaseIds
	]);
	return { wallet, unlockedWeapons, loadout, upgrades, recentPurchaseIds };
}

export function canPurchaseShooterUpgrade(
	econ: NormalizedShooterEconomy,
	id: ShooterUpgradeId
): { readonly ok: true; readonly cost: number } | { readonly ok: false; readonly error: string } {
	const spec = SHOOTER_UPGRADES[id];
	const cur = econ.upgrades[id];
	if (cur >= spec.maxRank) return { ok: false, error: 'Already at max rank.' };
	const cost = getShooterUpgradeCost(id, cur);
	if (econ.wallet.coins < cost) return { ok: false, error: `Need ${cost} CRD.` };
	return { ok: true, cost };
}

export function isShooterUpgradeId(value: unknown): value is ShooterUpgradeId {
	return typeof value === 'string' && Object.hasOwn(SHOOTER_UPGRADES, value);
}

export type ShooterPurchaseOutcome =
	| {
			readonly ok: true;
			readonly duplicate: boolean;
			readonly coinsSpent: number;
			readonly wallet: WalletState;
			readonly save: ShooterSaveData;
	  }
	| { readonly ok: false; readonly error: string };

export function applyShooterPurchase(
	save: ShooterSaveData,
	kind: string,
	itemId: string,
	purchaseId: string
): ShooterPurchaseOutcome {
	const econ = readShooterEconomy(save);
	if (econ.recentPurchaseIds.includes(purchaseId)) {
		return {
			ok: true,
			duplicate: true,
			coinsSpent: 0,
			wallet: econ.wallet,
			save: { ...save, ...econ }
		};
	}

	if (kind === 'weapon') {
		if (!isWeaponId(itemId)) return { ok: false, error: 'Unknown weapon.' };
		const req = WEAPON_UNLOCKS[itemId];
		const check = canUnlockItem({
			requirement: req,
			wallet: econ.wallet,
			alreadyUnlocked: econ.unlockedWeapons.includes(itemId)
		});
		if (!check.ok) {
			const msg =
				check.reason === 'already_unlocked'
					? 'Weapon already unlocked.'
					: check.reason === 'level_too_low'
						? `Requires Operator Lv.${req.minLevel}.`
						: `Need ${req.coinCost} CRD.`;
			return { ok: false, error: msg };
		}
		const nextWallet = spendWalletCoins(econ.wallet, req.coinCost);
		if (!nextWallet) return { ok: false, error: 'Insufficient Credits.' };
		const nextUnlocked = normalizeUnlockedWeapons([...econ.unlockedWeapons, itemId]);
		return {
			ok: true,
			duplicate: false,
			coinsSpent: req.coinCost,
			wallet: nextWallet,
			save: {
				...save,
				wallet: nextWallet,
				unlockedWeapons: nextUnlocked,
				loadout: econ.loadout,
				upgrades: econ.upgrades,
				recentPurchaseIds: appendPurchaseId(econ.recentPurchaseIds, purchaseId)
			}
		};
	}

	if (kind === 'upgrade') {
		if (!isShooterUpgradeId(itemId)) return { ok: false, error: 'Unknown upgrade.' };
		const check = canPurchaseShooterUpgrade(econ, itemId);
		if (!check.ok) return { ok: false, error: check.error };
		const nextWallet = spendWalletCoins(econ.wallet, check.cost);
		if (!nextWallet) return { ok: false, error: 'Insufficient Credits.' };
		const nextUpgrades = { ...econ.upgrades, [itemId]: econ.upgrades[itemId] + 1 };
		return {
			ok: true,
			duplicate: false,
			coinsSpent: check.cost,
			wallet: nextWallet,
			save: {
				...save,
				wallet: nextWallet,
				unlockedWeapons: econ.unlockedWeapons,
				loadout: econ.loadout,
				upgrades: nextUpgrades,
				recentPurchaseIds: appendPurchaseId(econ.recentPurchaseIds, purchaseId)
			}
		};
	}

	return { ok: false, error: 'Unsupported purchase type.' };
}

export function toggleShooterLoadoutWeapon(
	save: ShooterSaveData,
	weaponId: WeaponId
): ShooterSaveData | null {
	const econ = readShooterEconomy(save);
	if (!econ.unlockedWeapons.includes(weaponId)) return null;
	if (econ.loadout.includes(weaponId)) {
		if (econ.loadout.length <= 1) return null;
		const next = econ.loadout.filter((id) => id !== weaponId);
		const nextStart = next.includes(save.selectedWeaponId) ? save.selectedWeaponId : next[0];
		return {
			...save,
			selectedWeaponId: nextStart,
			loadout: next
		};
	}
	const next =
		econ.loadout.length >= MAX_SHOOTER_LOADOUT_SIZE
			? [...econ.loadout.slice(0, MAX_SHOOTER_LOADOUT_SIZE - 1), weaponId]
			: [...econ.loadout, weaponId];
	return { ...save, loadout: next };
}
