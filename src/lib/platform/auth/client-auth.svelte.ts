import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { GAME_ACCENT_PRESETS, getPlayableCatalog } from '#lib/platform/game-catalog.js';
import { syncAccountDisplayPreferences } from '#lib/platform/preferences.svelte.js';
import type { AccountPreferences, AccountProfile } from '#lib/platform/profile/types.js';
import { setThemeMode } from '#lib/platform/theme.svelte.js';
import { clearAccountReplays } from '#lib/platform/storage/replay-db.js';
import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
import type { RunRewardSummary } from '#lib/platform/progression/economy.js';
import type { GameScoreSubmission } from '#lib/platform/progression/types.js';
import {
	clearQueuedScoresForUser,
	flushGameScores,
	queueGameScore
} from '#lib/platform/progression/score-outbox.js';
import {
	clearPendingAccountSaves,
	flushPendingAccountSaves,
	getSaveSyncStatus,
	type SaveSyncStatus
} from '#lib/platform/progression/save-outbox.js';
import type {
	AccountOverviewResponse,
	AuthSessionResponse,
	GameResumeSummaryItem,
	GameScoreRow,
	GlobalPlayerRankSummary,
	GlobalRankingRow,
	LeaderboardPeriod,
	PlayerRankSummary,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import {
	clearPrefixedStorage,
	GAME_METRICS_KEY_PREFIX,
	GAME_SESSION_KEY_PREFIX,
	getResilientSessionStorage,
	isPlainRecord,
	removeStorageKey
} from '#lib/platform/storage/json-storage.js';

const GUEST_SESSION_KEY = 'sq_guest_session_v1';

function parseErrorMessage(raw: unknown, fallback: string): string {
	if (isPlainRecord(raw) && typeof raw.error === 'string' && raw.error.length > 0) {
		return raw.error;
	}
	return fallback;
}

class ClientAuthStore {
	private refreshRequest: Promise<void> | null = null;
	private guestSync: Promise<boolean> = Promise.resolve(false);
	private scoreRetryTimer: ReturnType<typeof setTimeout> | null = null;
	private accountSyncGeneration = 0;
	private overviewRequest: AbortController | null = null;
	private accountSyncPaused = false;
	private rewardListeners: (readonly [string, (rewards: RunRewardSummary) => void])[] = [];

	user = $state<PublicUser | null>(null);
	online = $state(false);
	googleEnabled = $state(false);
	guestActive = $state(false);
	loading = $state(false);
	initialized = $state(false);
	error = $state<string | null>(null);
	summaries = $state<Readonly<Record<string, GameResumeSummaryItem>>>({});
	globalPoints = $state(0);
	saveSyncStatus = $state<SaveSyncStatus>('clear');

	// Shared pre-launch auth gate state
	authModalOpen = $state(false);
	launchGateMode = $state(false);
	pendingLaunchRoute = $state<string | null>(null);

	private syncGuestStorage(write?: boolean): boolean {
		try {
			const session = getResilientSessionStorage();
			if (!session) return false;
			if (write === undefined) return session.getItem(GUEST_SESSION_KEY) === '1';
			if (write) session.setItem(GUEST_SESSION_KEY, '1');
			else removeStorageKey(GUEST_SESSION_KEY, session);
		} catch {
			// Ignore sessionStorage restrictions
		}
		return false;
	}

	canLaunchDirectly = (): boolean => this.user !== null || this.guestActive;

	hydrateFromLayout(initial: {
		readonly user: PublicUser | null;
		readonly dbOnline: boolean;
		readonly googleEnabled: boolean;
	}): void {
		if (typeof window === 'undefined' || this.initialized) return;
		this.online = initial.dbOnline;
		this.googleEnabled = initial.googleEnabled;
		this.user = initial.user;
		this.guestActive = false;
		this.initialized = true;
		if (initial.user) this.applyAccountPreferences(initial.user.preferences);
	}

	syncGuestSessionFlag = (): void => {
		if (!this.user) this.guestActive = this.syncGuestStorage();
	};

	private setAuthModal(open: boolean, route: string | null = null, allowGuest = false): void {
		this.authModalOpen = open;
		this.pendingLaunchRoute = route;
		this.launchGateMode = allowGuest;
	}

	openSignInModal(redirectRoute: string | null = null, allowGuest = false): void {
		this.error = null;
		this.setAuthModal(true, redirectRoute, allowGuest);
	}

	closeAuthModal = (): void => this.setAuthModal(false);

	activateGuestSession(): string | null {
		this.guestActive = true;
		this.syncGuestStorage(true);
		const target = this.pendingLaunchRoute;
		this.setAuthModal(false);
		return target;
	}

	refresh(): Promise<void> {
		return (this.refreshRequest ??= this.loadSession().finally(() => {
			this.refreshRequest = null;
		}));
	}

	private async loadSession(): Promise<void> {
		this.guestActive = this.syncGuestStorage();
		if (typeof fetch === 'undefined') return;
		const res = await fetch('/api/auth/me').catch(() => null);
		const data = res?.ok
			? ((await res.json().catch(() => null)) as AuthSessionResponse | null)
			: null;
		if (!data) {
			if (!res || res.status === 503) this.online = false;
			if (!res || res.ok) this.initialized = true;
			return;
		}
		this.online = Boolean(data.online);
		this.googleEnabled = Boolean(data.googleEnabled);
		if (data.user) await this.finishSignIn(data.user, false);
		else {
			if (this.user !== null) this.cancelScoreRetries();
			this.resetAccountView(false);
		}
		this.initialized = true;
	}

	private resetAccountView(clearGuest: boolean): void {
		this.user = null;
		if (clearGuest) {
			this.guestActive = false;
			this.syncGuestStorage(false);
		}
		this.summaries = {};
		this.globalPoints = 0;
		this.updateSaveSyncStatus();
	}

	private async jsonRequest(url: string, method: 'POST' | 'DELETE', payload?: unknown) {
		return fetch(
			url,
			payload !== undefined
				? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
				: { method }
		).catch(() => null);
	}

	private async finishSignIn(user: PublicUser, syncGuest: boolean): Promise<void> {
		if (this.user?.id !== user.id) {
			this.cancelScoreRetries();
			this.summaries = {};
			this.globalPoints = 0;
		}
		this.user = user;
		this.guestActive = false;
		this.syncGuestStorage(false);
		this.applyAccountPreferences(user.preferences);
		if (syncGuest) await this.syncGuestProgress();
		void this.retryPendingScores();
		void this.retryPendingSaves();
		await this.refreshAccountOverview();
	}

	private async endSession(mode: 'logout' | 'delete', confirmHandle?: string): Promise<boolean> {
		const isDelete = mode === 'delete';
		const prevUserId = this.user?.id ?? null;
		this.loading = true;
		if (isDelete) this.error = null;
		this.accountSyncPaused = true;
		this.cancelScoreRetries();
		try {
			const res = await this.jsonRequest(
				isDelete ? '/api/account' : '/api/auth/logout',
				isDelete ? 'DELETE' : 'POST',
				isDelete ? (confirmHandle !== undefined ? { confirmHandle } : {}) : undefined
			);
			if (!res?.ok) {
				if (isDelete) {
					const body: unknown = res ? await res.json().catch(() => null) : null;
					this.error = res
						? parseErrorMessage(body, 'Unable to delete account.')
						: 'Network error while deleting account.';
				}
				return false;
			}
			if (!isDelete && prevUserId !== (this.user?.id ?? null)) return false;
			clearPrefixedStorage([GAME_SESSION_KEY_PREFIX, GAME_METRICS_KEY_PREFIX]);
			if (prevUserId && isDelete) {
				clearQueuedScoresForUser(prevUserId);
				clearPendingAccountSaves(prevUserId);
			}
			if (prevUserId) void clearAccountReplays(prevUserId);
			this.resetAccountView(true);
			this.error = null;
			return true;
		} finally {
			this.accountSyncPaused = false;
			if (this.user) {
				void this.retryPendingScores();
				void this.retryPendingSaves();
			}
			this.loading = false;
		}
	}

	private applyAccountPreferences(prefs?: AccountPreferences): void {
		if (!prefs) return;
		setThemeMode(prefs.theme);
		syncAccountDisplayPreferences(prefs);
		platformAudio.setMuted(prefs.audioMuted);
		platformAudio.setChannelVolumes({ bgmVolume: prefs.bgmVolume, sfxVolume: prefs.sfxVolume });
	}

	syncFromProfile(profile: AccountProfile): void {
		const accentPreset = Object.hasOwn(GAME_ACCENT_PRESETS, profile.accentPreset)
			? profile.accentPreset
			: 'crimson';
		const { id, handle, authProvider, hasEmail, emailVerified, bio, avatarEmblem, preferences } =
			profile;
		this.user = {
			id,
			handle,
			authProvider,
			hasEmail,
			emailVerified,
			bio,
			avatarEmblem,
			accentPreset,
			preferences
		};
		this.applyAccountPreferences(preferences);
	}

	async refreshAccountOverview(): Promise<void> {
		const sync = this.activeUserSync();
		if (!sync || typeof fetch === 'undefined') return;
		this.overviewRequest?.abort();
		const request = new AbortController();
		this.overviewRequest = request;
		try {
			const res = await fetch('/api/account/overview', { signal: request.signal }).catch(
				() => null
			);
			const data = res?.ok
				? ((await res.json().catch(() => null)) as AccountOverviewResponse | null)
				: null;
			if (!data || request.signal.aborted || !sync.isCurrent()) return;
			this.summaries = data.summaries ?? {};
			this.globalPoints = data.globalPoints ?? 0;
		} finally {
			if (this.overviewRequest === request) this.overviewRequest = null;
		}
	}

	async submitCredentials(
		mode: 'login' | 'register',
		handle: string,
		password: string,
		email = '',
		consent: { readonly ageConfirmed?: boolean; readonly termsAccepted?: boolean } = {}
	): Promise<boolean> {
		this.loading = true;
		this.error = null;
		try {
			const trimmedEmail = email.trim();
			const payload: Record<string, unknown> = { handle, password };
			if (mode === 'register') {
				if (trimmedEmail) payload.email = trimmedEmail;
				payload.ageConfirmed = consent.ageConfirmed === true;
				payload.termsAccepted = consent.termsAccepted === true;
			}
			const res = await this.jsonRequest(`/api/auth/${mode}`, 'POST', payload);
			const body: unknown = res ? await res.json().catch(() => null) : null;
			if (!res?.ok || !body) {
				this.error =
					res && body
						? parseErrorMessage(body, 'Authentication failed.')
						: 'Unable to reach authentication server.';
				return false;
			}
			if (isPlainRecord(body) && isPlainRecord(body.user)) {
				await this.finishSignIn(body.user as unknown as PublicUser, true);
			}
			return true;
		} finally {
			this.loading = false;
		}
	}

	logout = (): Promise<boolean> => this.endSession('logout');

	deleteAccount = (confirmHandle?: string): Promise<boolean> =>
		this.endSession('delete', confirmHandle);

	syncGuestProgress(): Promise<boolean> {
		const userId = this.user?.id;
		if (!this.online || !userId || typeof window === 'undefined') return Promise.resolve(false);
		this.guestSync = this.guestSync.then(async () => {
			if (!this.online || this.user?.id !== userId) return false;
			const storage = getResilientSessionStorage();
			const syncedFlags = await Promise.all(
				getPlayableCatalog().map(
					(g) =>
						getClientGameRuntime(g.slug)?.syncGuestState?.(userId, {
							isCurrent: () => this.user?.id === userId,
							storage
						}) ?? Promise.resolve(false)
				)
			);
			if (this.user?.id !== userId || !syncedFlags.some(Boolean)) return false;
			await this.refreshAccountOverview();
			return true;
		});
		return this.guestSync;
	}

	private cancelScoreRetries(): void {
		this.accountSyncGeneration += 1;
		this.overviewRequest?.abort();
		this.overviewRequest = null;
		if (this.scoreRetryTimer !== null) clearTimeout(this.scoreRetryTimer);
		this.scoreRetryTimer = null;
	}

	private accountSyncGuard(userId: string): () => boolean {
		const generation = this.accountSyncGeneration;
		return () =>
			this.user?.id === userId &&
			this.accountSyncGeneration === generation &&
			this.online &&
			!this.accountSyncPaused &&
			(typeof navigator === 'undefined' || navigator.onLine !== false);
	}

	private activeUserSync(): { userId: string; isCurrent: () => boolean } | null {
		const userId = this.user?.id;
		if (!userId) return null;
		const isCurrent = this.accountSyncGuard(userId);
		return isCurrent() ? { userId, isCurrent } : null;
	}

	updateSaveSyncStatus = (): void => {
		this.saveSyncStatus = this.user?.id ? getSaveSyncStatus(this.user.id) : 'clear';
	};

	async retryPendingSaves(): Promise<void> {
		this.updateSaveSyncStatus();
		const sync = this.activeUserSync();
		if (!sync) return;
		if ((await flushPendingAccountSaves(sync.userId, sync.isCurrent)) && sync.isCurrent()) {
			await this.refreshAccountOverview();
		}
	}

	onGameRewards(slug: string, listener: (rewards: RunRewardSummary) => void): () => void {
		if (!this.rewardListeners.some(([s, fn]) => s === slug && fn === listener)) {
			this.rewardListeners.push([slug, listener]);
		}
		return () => {
			this.rewardListeners = this.rewardListeners.filter(
				([s, fn]) => s !== slug || fn !== listener
			);
		};
	}

	async retryPendingScores(): Promise<void> {
		const sync = this.activeUserSync();
		if (!sync) return;
		const onRewards = (slug: string, rewards: RunRewardSummary): void => {
			for (const [s, fn] of [...this.rewardListeners]) if (s === slug) fn(rewards);
		};
		const result = await flushGameScores(sync.userId, undefined, sync.isCurrent, onRewards);
		if (!sync.isCurrent()) return;
		if (this.scoreRetryTimer !== null) clearTimeout(this.scoreRetryTimer);
		this.scoreRetryTimer =
			result.retryAt !== null
				? setTimeout(
						() => {
							this.scoreRetryTimer = null;
							if (sync.isCurrent()) void this.retryPendingScores();
						},
						Math.max(0, Math.min(result.retryAt - Date.now(), 2_147_483_647))
					)
				: null;
		if (result.synced) await this.refreshAccountOverview();
	}

	async requestRunToken(slug: string, boardKey?: string): Promise<string | null> {
		if (!this.user || !this.online || typeof fetch === 'undefined') return null;
		const res = await this.jsonRequest(
			`/api/games/${encodeURIComponent(slug)}/session`,
			'POST',
			boardKey ? { boardKey } : undefined
		);
		const data: unknown = res?.ok ? await res.json().catch(() => null) : null;
		return isPlainRecord(data) && typeof data.runToken === 'string' ? data.runToken : null;
	}

	async submitGameScore(slug: string, submission: GameScoreSubmission): Promise<void> {
		const userId = this.user?.id;
		if (!userId) return;
		queueGameScore(userId, slug, submission);
		await this.retryPendingScores();
	}
}

export const authState = new ClientAuthStore();

export interface LeaderboardFetchResult<TRow, TRank> {
	readonly online: boolean;
	readonly entries: TRow[];
	readonly playerRank: TRank | null;
}

async function fetchLeaderboardRows<TRow, TRank>(
	url: string,
	signal?: AbortSignal
): Promise<LeaderboardFetchResult<TRow, TRank>> {
	const res = await fetch(url, { signal }).catch(() => null);
	const data = res?.ok
		? ((await res.json().catch(() => null)) as {
				online: boolean;
				entries: TRow[];
				playerRank?: TRank | null;
			} | null)
		: null;
	return {
		online: data?.online ?? false,
		entries: data?.entries ?? [],
		playerRank: data?.playerRank ?? null
	};
}

export const fetchGlobalRankings = (
	signal?: AbortSignal,
	options: { readonly includeMe?: boolean; readonly limit?: number } = {}
): Promise<LeaderboardFetchResult<GlobalRankingRow, GlobalPlayerRankSummary>> => {
	const limit = options.limit ?? 15;
	const query = options.includeMe ? `limit=${limit}&includeMe=1` : `limit=${limit}`;
	return fetchLeaderboardRows<GlobalRankingRow, GlobalPlayerRankSummary>(
		`/api/leaderboards/global?${query}`,
		signal
	);
};

export const fetchUnifiedGameLeaderboard = (
	slug: string,
	boardKey: string,
	signal?: AbortSignal,
	options: {
		readonly period?: LeaderboardPeriod;
		readonly includeMe?: boolean;
		readonly limit?: number;
	} = {}
): Promise<LeaderboardFetchResult<GameScoreRow, PlayerRankSummary>> => {
	const limit = options.limit ?? 15;
	const parts = [`boardKey=${encodeURIComponent(boardKey)}`, `limit=${limit}`];
	if (options.period && options.period !== 'all-time') parts.push(`period=${options.period}`);
	if (options.includeMe) parts.push('includeMe=1');
	return fetchLeaderboardRows<GameScoreRow, PlayerRankSummary>(
		`/api/games/${encodeURIComponent(slug)}/scores?${parts.join('&')}`,
		signal
	);
};
