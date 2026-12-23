import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { GAME_ACCENT_PRESETS, getPlayableCatalog } from '#lib/platform/game-catalog.js';
import { syncAccountDisplayPreferences } from '#lib/platform/preferences.svelte.js';
import type { AccountPreferences, AccountProfile } from '#lib/platform/profile/types.js';
import { setThemeMode } from '#lib/platform/theme.svelte.js';
import { clearAccountReplays } from '#lib/platform/storage/replay-db.js';
import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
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
	GlobalRankingRow,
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

	private readGuestFlag(): boolean {
		const session = getResilientSessionStorage();
		if (!session) return false;
		try {
			return session.getItem(GUEST_SESSION_KEY) === '1';
		} catch {
			return false;
		}
	}

	private writeGuestFlag(active: boolean): void {
		const session = getResilientSessionStorage();
		if (!session) return;
		try {
			if (active) {
				session.setItem(GUEST_SESSION_KEY, '1');
			} else {
				removeStorageKey(GUEST_SESSION_KEY, session);
			}
		} catch {
			// Ignore sessionStorage restrictions
		}
	}

	canLaunchDirectly(): boolean {
		return this.user !== null || this.guestActive;
	}

	hydrateFromLayout(initial: {
		readonly user: PublicUser | null;
		readonly dbOnline: boolean;
		readonly googleEnabled: boolean;
	}): void {
		// Never mutate module-scoped store state inside Node SSR across requests.
		if (typeof window === 'undefined' || this.initialized) return;
		this.online = initial.dbOnline;
		this.googleEnabled = initial.googleEnabled;
		this.user = initial.user;
		this.guestActive = false;
		this.initialized = true;
		if (initial.user) {
			this.applyAccountPreferences(initial.user.preferences);
		}
	}

	syncGuestSessionFlag(): void {
		if (!this.user) {
			this.guestActive = this.readGuestFlag();
		}
	}

	openSignInModal(redirectRoute: string | null = null, allowGuest = false): void {
		this.error = null;
		this.pendingLaunchRoute = redirectRoute;
		this.launchGateMode = allowGuest;
		this.authModalOpen = true;
	}

	closeAuthModal(): void {
		this.authModalOpen = false;
		this.launchGateMode = false;
		this.pendingLaunchRoute = null;
	}

	activateGuestSession(): string | null {
		this.guestActive = true;
		this.writeGuestFlag(true);
		const target = this.pendingLaunchRoute;
		this.closeAuthModal();
		return target;
	}

	refresh(): Promise<void> {
		this.refreshRequest ??= this.loadSession().finally(() => {
			this.refreshRequest = null;
		});
		return this.refreshRequest;
	}

	private async loadSession(): Promise<void> {
		this.guestActive = this.readGuestFlag();
		if (typeof fetch === 'undefined') return;
		try {
			const res = await fetch('/api/auth/me');
			if (!res.ok) {
				if (res.status === 503) this.online = false;
				return;
			}
			const data = (await res.json()) as AuthSessionResponse;
			this.online = Boolean(data.online);
			this.googleEnabled = Boolean(data.googleEnabled);
			if (this.user?.id !== data.user?.id) {
				this.cancelScoreRetries();
				this.summaries = {};
				this.globalPoints = 0;
			}
			this.user = data.user ?? null;
			if (this.user) {
				this.guestActive = false;
				this.writeGuestFlag(false);
				this.applyAccountPreferences(this.user.preferences);
				void this.retryPendingScores();
				void this.retryPendingSaves();
				await this.refreshAccountOverview();
			} else {
				this.summaries = {};
				this.globalPoints = 0;
				this.updateSaveSyncStatus();
			}
			this.initialized = true;
		} catch {
			this.online = false;
			this.initialized = true;
		}
	}

	private applyAccountPreferences(prefs?: AccountPreferences): void {
		if (!prefs) return;
		setThemeMode(prefs.theme);
		syncAccountDisplayPreferences(prefs);
		platformAudio.setMuted(prefs.audioMuted);
		platformAudio.setChannelVolumes({
			bgmVolume: prefs.bgmVolume,
			sfxVolume: prefs.sfxVolume
		});
	}

	syncFromProfile(profile: AccountProfile): void {
		const accentExists = Object.prototype.hasOwnProperty.call(
			GAME_ACCENT_PRESETS,
			profile.accentPreset
		);
		this.user = {
			id: profile.id,
			handle: profile.handle,
			authProvider: profile.authProvider,
			hasEmail: profile.hasEmail,
			emailVerified: profile.emailVerified,
			bio: profile.bio,
			avatarEmblem: profile.avatarEmblem,
			accentPreset: accentExists ? profile.accentPreset : 'crimson',
			preferences: profile.preferences
		};
		this.applyAccountPreferences(profile.preferences);
	}

	async refreshAccountOverview(): Promise<void> {
		const userId = this.user?.id;
		if (!userId || !this.online || typeof fetch === 'undefined') return;
		const isCurrent = this.accountSyncGuard(userId);
		if (!isCurrent()) return;
		this.overviewRequest?.abort();
		const request = new AbortController();
		this.overviewRequest = request;
		try {
			const res = await fetch('/api/account/overview', { signal: request.signal });
			if (!res.ok) return;
			const data = (await res.json()) as AccountOverviewResponse;
			if (request.signal.aborted || !isCurrent()) return;
			this.summaries = data.summaries ?? {};
			this.globalPoints = data.globalPoints ?? 0;
		} catch {
			// Ignore transient overview errors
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
			const payload: Record<string, unknown> = { handle, password };
			if (mode === 'register') {
				if (email.trim().length > 0) {
					payload.email = email.trim();
				}
				payload.ageConfirmed = consent.ageConfirmed === true;
				payload.termsAccepted = consent.termsAccepted === true;
			}
			const res = await fetch(`/api/auth/${mode}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const body: unknown = await res.json();
			if (!res.ok) {
				this.error = parseErrorMessage(body, 'Authentication failed.');
				return false;
			}
			if (isPlainRecord(body) && isPlainRecord(body.user)) {
				const user = body.user as unknown as PublicUser;
				if (this.user?.id !== user.id) {
					this.cancelScoreRetries();
					this.summaries = {};
					this.globalPoints = 0;
				}
				this.user = user;
				this.guestActive = false;
				this.writeGuestFlag(false);
				this.applyAccountPreferences(this.user.preferences);
			}
			await this.syncGuestProgress();
			void this.retryPendingScores();
			void this.retryPendingSaves();
			await this.refreshAccountOverview();
			return true;
		} catch {
			this.error = 'Unable to reach authentication server.';
			return false;
		} finally {
			this.loading = false;
		}
	}

	async logout(): Promise<boolean> {
		const prevUserId = this.user?.id ?? null;
		this.loading = true;
		this.accountSyncPaused = true;
		this.cancelScoreRetries();
		try {
			const response = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
			if (!response?.ok || prevUserId !== (this.user?.id ?? null)) return false;
			this.user = null;
			this.guestActive = false;
			this.writeGuestFlag(false);
			clearPrefixedStorage([GAME_SESSION_KEY_PREFIX, GAME_METRICS_KEY_PREFIX]);
			if (prevUserId) {
				void clearAccountReplays(prevUserId);
			}
			this.summaries = {};
			this.globalPoints = 0;
			this.error = null;
			this.updateSaveSyncStatus();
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

	async deleteAccount(confirmHandle?: string): Promise<boolean> {
		const prevUserId = this.user?.id ?? null;
		this.loading = true;
		this.error = null;
		this.accountSyncPaused = true;
		this.cancelScoreRetries();
		try {
			const res = await fetch('/api/account', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(confirmHandle !== undefined ? { confirmHandle } : {})
			});
			const body: unknown = await res.json().catch(() => null);
			if (!res.ok) {
				this.error = parseErrorMessage(body, 'Unable to delete account.');
				return false;
			}
			this.user = null;
			this.guestActive = false;
			this.writeGuestFlag(false);
			clearPrefixedStorage([GAME_SESSION_KEY_PREFIX, GAME_METRICS_KEY_PREFIX]);
			if (prevUserId) {
				clearQueuedScoresForUser(prevUserId);
				clearPendingAccountSaves(prevUserId);
				void clearAccountReplays(prevUserId);
			}
			this.summaries = {};
			this.globalPoints = 0;
			this.updateSaveSyncStatus();
			return true;
		} catch {
			this.error = 'Network error while deleting account.';
			return false;
		} finally {
			this.accountSyncPaused = false;
			if (this.user) {
				void this.retryPendingScores();
				void this.retryPendingSaves();
			}
			this.loading = false;
		}
	}

	syncGuestProgress(): Promise<boolean> {
		const userId = this.user?.id;
		if (!this.online || !userId || typeof window === 'undefined') return Promise.resolve(false);

		this.guestSync = this.guestSync.then(async () => {
			if (!this.online || this.user?.id !== userId) return false;
			const storage = getResilientSessionStorage();
			const playable = getPlayableCatalog();
			const syncedFlags = await Promise.all(
				playable.map(async (game) => {
					const runtime = getClientGameRuntime(game.slug);
					if (!runtime?.syncGuestState) return false;
					return runtime.syncGuestState(userId, {
						isCurrent: () => this.user?.id === userId,
						storage
					});
				})
			);
			if (this.user?.id !== userId) return false;
			const anySynced = syncedFlags.some(Boolean);
			if (anySynced) {
				await this.refreshAccountOverview();
			}
			return anySynced;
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

	updateSaveSyncStatus(): void {
		const userId = this.user?.id;
		this.saveSyncStatus = userId ? getSaveSyncStatus(userId) : 'clear';
	}

	async retryPendingSaves(): Promise<void> {
		this.updateSaveSyncStatus();
		const userId = this.user?.id;
		if (!userId) return;
		const isCurrent = this.accountSyncGuard(userId);
		if (!isCurrent()) return;
		const synced = await flushPendingAccountSaves(userId, isCurrent);
		if (isCurrent() && synced) await this.refreshAccountOverview();
	}

	async retryPendingScores(): Promise<void> {
		const userId = this.user?.id;
		if (!userId) return;
		const isCurrent = this.accountSyncGuard(userId);
		if (!isCurrent()) return;
		const result = await flushGameScores(userId, undefined, isCurrent);
		if (!isCurrent()) return;
		if (this.scoreRetryTimer !== null) clearTimeout(this.scoreRetryTimer);
		this.scoreRetryTimer = null;
		if (result.retryAt !== null) {
			const delay = Math.max(0, Math.min(result.retryAt - Date.now(), 2_147_483_647));
			this.scoreRetryTimer = setTimeout(() => {
				this.scoreRetryTimer = null;
				if (isCurrent()) void this.retryPendingScores();
			}, delay);
		}
		if (result.synced) await this.refreshAccountOverview();
	}

	async requestRunToken(slug: string, boardKey?: string): Promise<string | null> {
		if (!this.user || !this.online || typeof fetch === 'undefined') return null;
		try {
			const res = await fetch(`/api/games/${encodeURIComponent(slug)}/session`, {
				method: 'POST',
				...(boardKey
					? {
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({ boardKey })
						}
					: {})
			});
			if (!res.ok) return null;
			const data: unknown = await res.json();
			return isPlainRecord(data) && typeof data.runToken === 'string' ? data.runToken : null;
		} catch {
			return null;
		}
	}

	async submitGameScore(slug: string, submission: GameScoreSubmission): Promise<void> {
		const userId = this.user?.id;
		if (!userId) return;
		queueGameScore(userId, slug, submission);
		await this.retryPendingScores();
	}
}

export const authState = new ClientAuthStore();

export async function fetchGlobalRankings(signal?: AbortSignal): Promise<{
	online: boolean;
	entries: GlobalRankingRow[];
}> {
	try {
		const res = await fetch('/api/leaderboards/global?limit=15', { signal });
		if (!res.ok) return { online: false, entries: [] };
		return (await res.json()) as { online: boolean; entries: GlobalRankingRow[] };
	} catch {
		return { online: false, entries: [] };
	}
}

export async function fetchUnifiedGameLeaderboard(
	slug: string,
	boardKey: string,
	signal?: AbortSignal
): Promise<{ online: boolean; entries: GameScoreRow[] }> {
	try {
		const res = await fetch(
			`/api/games/${encodeURIComponent(slug)}/scores?boardKey=${encodeURIComponent(boardKey)}&limit=15`,
			{ signal }
		);
		if (!res.ok) return { online: false, entries: [] };
		return (await res.json()) as { online: boolean; entries: GameScoreRow[] };
	} catch {
		return { online: false, entries: [] };
	}
}
