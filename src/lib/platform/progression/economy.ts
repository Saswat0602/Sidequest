export interface WalletState {
	readonly xp: number;
	readonly level: number;
	readonly coins: number;
	readonly lifetimeCoins: number;
}

export interface LevelProgress {
	readonly level: number;
	readonly maxLevel: number;
	readonly currentXp: number;
	readonly levelStartXp: number;
	readonly nextLevelXp: number;
	readonly progress: number;
	readonly isMaxLevel: boolean;
}

export interface UnlockRequirement {
	readonly minLevel: number;
	readonly coinCost: number;
	readonly prerequisiteId?: string;
}

export interface UnlockCheckInput {
	readonly requirement: UnlockRequirement;
	readonly wallet: WalletState;
	readonly alreadyUnlocked: boolean;
	readonly unlockedIds?: readonly string[];
}

export type UnlockCheckResult =
	| { readonly ok: true }
	| {
			readonly ok: false;
			readonly reason:
				'already_unlocked' | 'prerequisite_missing' | 'level_too_low' | 'insufficient_coins';
	  };

export interface RunRewardDelta {
	readonly xpDelta: number;
	readonly coinsDelta: number;
	readonly milestones?: readonly string[];
}

export interface RunRewardSummary {
	readonly xpEarned: number;
	readonly coinsEarned: number;
	readonly previousLevel: number;
	readonly newLevel: number;
	readonly leveledUp: boolean;
	readonly wallet: WalletState;
	readonly unlockedMilestones: readonly string[];
}

export interface PurchaseRequest {
	readonly purchaseId: string;
	readonly kind: string;
	readonly itemId: string;
}

export interface PurchaseSuccessPayload {
	readonly purchaseId: string;
	readonly kind: string;
	readonly itemId: string;
	readonly coinsSpent: number;
	readonly duplicate: boolean;
	readonly wallet: WalletState;
	readonly state: Readonly<Record<string, unknown>>;
	readonly resumeSummary: string;
	readonly revision: number;
}

export const PURCHASE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
export const MAX_RECENT_PURCHASE_IDS = 30;
export const DEFAULT_MAX_ECONOMY_LEVEL = 30;
export const MAX_WALLET_VALUE = 1_000_000_000;

export function sanitizeNonNegativeInt(
	value: unknown,
	fallback = 0,
	max = MAX_WALLET_VALUE
): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	const floored = Math.floor(value);
	if (floored < 0) return 0;
	return floored > max ? max : floored;
}

export function createDefaultWallet(): WalletState {
	return { xp: 0, level: 1, coins: 0, lifetimeCoins: 0 };
}

/**
 * Total cumulative XP required to reach `level` (Lv.1 = 0).
 * Monotonic quadratic curve tuned so early levels feel brisk and late levels reward mastery.
 */
export function xpRequiredForLevel(level: number, maxLevel = DEFAULT_MAX_ECONOMY_LEVEL): number {
	const safeMax = Math.max(1, sanitizeNonNegativeInt(maxLevel, DEFAULT_MAX_ECONOMY_LEVEL, 200));
	const safeLevel = Math.max(1, Math.min(safeMax, sanitizeNonNegativeInt(level, 1, safeMax)));
	if (safeLevel <= 1) return 0;
	const n = safeLevel - 1;
	return Math.round(n * 180 + n * (n - 1) * 55);
}

export function computeLevelFromXp(xp: number, maxLevel = DEFAULT_MAX_ECONOMY_LEVEL): number {
	const safeMax = Math.max(1, sanitizeNonNegativeInt(maxLevel, DEFAULT_MAX_ECONOMY_LEVEL, 200));
	const safeXp = sanitizeNonNegativeInt(xp, 0);
	let level = 1;
	while (level < safeMax && safeXp >= xpRequiredForLevel(level + 1, safeMax)) {
		level += 1;
	}
	return level;
}

export function getLevelProgress(xp: number, maxLevel = DEFAULT_MAX_ECONOMY_LEVEL): LevelProgress {
	const safeMax = Math.max(1, sanitizeNonNegativeInt(maxLevel, DEFAULT_MAX_ECONOMY_LEVEL, 200));
	const safeXp = sanitizeNonNegativeInt(xp, 0);
	const level = computeLevelFromXp(safeXp, safeMax);
	const levelStartXp = xpRequiredForLevel(level, safeMax);
	const isMaxLevel = level >= safeMax;
	const nextLevelXp = isMaxLevel ? levelStartXp : xpRequiredForLevel(level + 1, safeMax);
	const span = Math.max(1, nextLevelXp - levelStartXp);
	const progress = isMaxLevel ? 1 : Math.max(0, Math.min(1, (safeXp - levelStartXp) / span));
	return {
		level,
		maxLevel: safeMax,
		currentXp: safeXp,
		levelStartXp,
		nextLevelXp,
		progress,
		isMaxLevel
	};
}

/**
 * Normalizes a persisted wallet snapshot against the level curve so corrupted saves cannot skew level.
 */
export function normalizeWallet(raw: unknown, maxLevel = DEFAULT_MAX_ECONOMY_LEVEL): WalletState {
	if (!raw || typeof raw !== 'object') return createDefaultWallet();
	const rec = raw as Record<string, unknown>;
	const xp = sanitizeNonNegativeInt(rec.xp, 0);
	const coins = sanitizeNonNegativeInt(rec.coins, 0);
	const lifetimeCoins = Math.max(coins, sanitizeNonNegativeInt(rec.lifetimeCoins, coins));
	const level = computeLevelFromXp(xp, maxLevel);
	return { xp, level, coins, lifetimeCoins };
}

/**
 * Applies a server-verified XP + coin reward atomically to a wallet snapshot.
 */
export function applyRunRewardToWallet(
	wallet: WalletState,
	delta: RunRewardDelta,
	maxLevel = DEFAULT_MAX_ECONOMY_LEVEL
): RunRewardSummary {
	const xpEarned = sanitizeNonNegativeInt(delta.xpDelta, 0, 250_000);
	const coinsEarned = sanitizeNonNegativeInt(delta.coinsDelta, 0, 250_000);
	const xp = sanitizeNonNegativeInt(wallet.xp + xpEarned, wallet.xp);
	const coins = sanitizeNonNegativeInt(wallet.coins + coinsEarned, wallet.coins);
	const lifetimeCoins = sanitizeNonNegativeInt(
		Math.max(coins, wallet.lifetimeCoins + coinsEarned),
		Math.max(coins, wallet.lifetimeCoins)
	);
	const previousLevel = computeLevelFromXp(wallet.xp, maxLevel);
	const newLevel = computeLevelFromXp(xp, maxLevel);
	return {
		xpEarned,
		coinsEarned,
		previousLevel,
		newLevel,
		leveledUp: newLevel > previousLevel,
		wallet: { xp, level: newLevel, coins, lifetimeCoins },
		unlockedMilestones: delta.milestones ? [...delta.milestones] : []
	};
}

/**
 * Maps a player level to a deterministic 1..5 power-up potency tier using ascending breakpoints.
 */
export function computePowerupTier(
	level: number,
	breakpoints: readonly number[] = [1, 4, 8, 13, 18]
): 1 | 2 | 3 | 4 | 5 {
	const safeLevel = Math.max(1, sanitizeNonNegativeInt(level, 1, 200));
	let tier = 1;
	for (let i = 1; i < breakpoints.length && i < 5; i += 1) {
		if (safeLevel >= breakpoints[i]) tier = i + 1;
	}
	return Math.max(1, Math.min(5, tier)) as 1 | 2 | 3 | 4 | 5;
}

export function canUnlockItem(input: UnlockCheckInput): UnlockCheckResult {
	if (input.alreadyUnlocked) return { ok: false, reason: 'already_unlocked' };
	const req = input.requirement;
	if (req.prerequisiteId && !(input.unlockedIds ?? []).includes(req.prerequisiteId)) {
		return { ok: false, reason: 'prerequisite_missing' };
	}
	if (input.wallet.level < Math.max(1, req.minLevel)) {
		return { ok: false, reason: 'level_too_low' };
	}
	if (input.wallet.coins < Math.max(0, req.coinCost)) {
		return { ok: false, reason: 'insufficient_coins' };
	}
	return { ok: true };
}

export function spendWalletCoins(wallet: WalletState, coinCost: number): WalletState | null {
	const cost = sanitizeNonNegativeInt(coinCost, 0);
	if (wallet.coins < cost) return null;
	return { ...wallet, coins: wallet.coins - cost };
}

export function isValidPurchaseId(value: unknown): value is string {
	return typeof value === 'string' && PURCHASE_ID_REGEX.test(value.trim());
}

export function appendPurchaseId(
	existing: readonly string[] | undefined,
	purchaseId: string,
	maxEntries = MAX_RECENT_PURCHASE_IDS
): readonly string[] {
	const clean = purchaseId.trim();
	const deduped = (existing ?? []).filter((id) => id !== clean);
	const limit = Math.max(1, maxEntries);
	return [...deduped.slice(-(limit - 1)), clean];
}

export function sanitizePurchaseIdList(raw: unknown): readonly string[] {
	if (!Array.isArray(raw)) return [];
	const out: string[] = [];
	for (const item of raw) {
		if (typeof item === 'string' && PURCHASE_ID_REGEX.test(item) && !out.includes(item)) {
			out.push(item);
		}
	}
	return out.slice(-MAX_RECENT_PURCHASE_IDS);
}
