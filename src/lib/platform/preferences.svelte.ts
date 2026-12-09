import {
	getBrowserLocalStorage,
	isPlainRecord,
	readRawStorage,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

const PREFS_KEY = 'side_quest_prefs_v1';

export interface PlatformPreferences {
	screenShake: boolean;
}

function defaultScreenShake(): boolean {
	if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
		return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}
	return true;
}

function loadPreferences(): PlatformPreferences {
	const fallback: PlatformPreferences = { screenShake: defaultScreenShake() };
	const raw = readRawStorage(PREFS_KEY, getBrowserLocalStorage());
	if (!raw) return fallback;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!isPlainRecord(parsed)) return fallback;
		return {
			screenShake:
				typeof parsed.screenShake === 'boolean' ? parsed.screenShake : fallback.screenShake
		};
	} catch {
		return fallback;
	}
}

export const platformPrefs = $state<PlatformPreferences>(loadPreferences());

/** Persists and toggles global screen shake without breaking reduced-motion defaults. */
export function setScreenShakeEnabled(enabled: boolean): void {
	platformPrefs.screenShake = enabled;
	writeRawStorage(PREFS_KEY, { screenShake: platformPrefs.screenShake }, getBrowserLocalStorage());
}

/** Toggles global screen shake preference. */
export function toggleScreenShake(): boolean {
	setScreenShakeEnabled(!platformPrefs.screenShake);
	return platformPrefs.screenShake;
}
