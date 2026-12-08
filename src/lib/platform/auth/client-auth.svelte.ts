import { loadCareerSave, saveCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
import type { CareerSaveData } from '#lib/games/kerb-racing/progression/types.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type {
	AuthSessionResponse,
	GlobalRankingRow,
	KerbTrackLeaderboardRow,
	PublicUser,
	SubmitKerbRecordPayload
} from '#lib/platform/leaderboard/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function parseErrorMessage(raw: unknown, fallback: string): string {
	if (isPlainRecord(raw) && typeof raw.error === 'string' && raw.error.length > 0) {
		return raw.error;
	}
	return fallback;
}

class ClientAuthStore {
	user = $state<PublicUser | null>(null);
	online = $state(false);
	googleEnabled = $state(false);
	loading = $state(false);
	initialized = $state(false);
	error = $state<string | null>(null);

	async refresh(): Promise<void> {
		if (typeof fetch === 'undefined') return;
		try {
			const res = await fetch('/api/auth/me');
			if (!res.ok) return;
			const data = (await res.json()) as AuthSessionResponse;
			this.online = Boolean(data.online);
			this.googleEnabled = Boolean(data.googleEnabled);
			this.user = data.user ?? null;
			this.initialized = true;
		} catch {
			this.online = false;
			this.initialized = true;
		}
	}

	async submitCredentials(
		mode: 'login' | 'register',
		handle: string,
		password: string
	): Promise<boolean> {
		this.loading = true;
		this.error = null;
		try {
			const res = await fetch(`/api/auth/${mode}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ handle, password })
			});
			const body: unknown = await res.json();
			if (!res.ok) {
				this.error = parseErrorMessage(body, 'Authentication failed.');
				return false;
			}
			if (isPlainRecord(body) && isPlainRecord(body.user)) {
				this.user = body.user as unknown as PublicUser;
			}
			await this.syncLocalKerbCareer();
			return true;
		} catch {
			this.error = 'Unable to reach authentication server.';
			return false;
		} finally {
			this.loading = false;
		}
	}

	async logout(): Promise<void> {
		this.loading = true;
		try {
			await fetch('/api/auth/logout', { method: 'POST' });
			this.user = null;
			this.error = null;
		} finally {
			this.loading = false;
		}
	}

	async syncLocalKerbCareer(): Promise<CareerSaveData | null> {
		if (!this.online || !this.user || typeof window === 'undefined') return null;
		try {
			const localSave = loadCareerSave(window.localStorage, TRACK_CATALOG);
			const res = await fetch('/api/games/kerb-racing/career', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(localSave)
			});
			if (!res.ok) return null;
			const data = (await res.json()) as { online?: boolean; career?: CareerSaveData | null };
			if (data.career) {
				saveCareerSave(data.career, window.localStorage);
				return data.career;
			}
			return null;
		} catch {
			return null;
		}
	}

	async submitKerbRecord(payload: SubmitKerbRecordPayload): Promise<CareerSaveData | null> {
		if (!this.online || !this.user) return null;
		try {
			const res = await fetch('/api/games/kerb-racing/records', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			if (!res.ok) return null;
			const data = (await res.json()) as { career?: CareerSaveData };
			if (data.career && typeof window !== 'undefined') {
				saveCareerSave(data.career, window.localStorage);
				return data.career;
			}
			return null;
		} catch {
			return null;
		}
	}
}

export const authState = new ClientAuthStore();

export async function fetchGlobalRankings(): Promise<{
	online: boolean;
	entries: GlobalRankingRow[];
}> {
	try {
		const res = await fetch('/api/leaderboards/global?limit=15');
		if (!res.ok) return { online: false, entries: [] };
		return (await res.json()) as { online: boolean; entries: GlobalRankingRow[] };
	} catch {
		return { online: false, entries: [] };
	}
}

export async function fetchKerbTrackLeaderboard(
	trackId: string,
	mode: 'race' | 'time-trial'
): Promise<{ online: boolean; entries: KerbTrackLeaderboardRow[] }> {
	try {
		const res = await fetch(
			`/api/games/kerb-racing/records?trackId=${encodeURIComponent(trackId)}&mode=${encodeURIComponent(mode)}&limit=15`
		);
		if (!res.ok) return { online: false, entries: [] };
		return (await res.json()) as { online: boolean; entries: KerbTrackLeaderboardRow[] };
	} catch {
		return { online: false, entries: [] };
	}
}
