import type { AccountPreferences, TouchControlMode } from '#lib/platform/profile/types.js';
import {
	getBrowserLocalStorage,
	isPlainRecord,
	readRawStorage,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

const PREFS_KEY = 'side_quest_prefs_v1';

export interface PlatformPreferences {
	screenShake: boolean;
	touchControls: TouchControlMode;
	controlHints: boolean;
}

const DEFAULT_PREFS: PlatformPreferences = {
	screenShake: true,
	touchControls: 'auto',
	controlHints: true
};

// Keep initial SSR & first hydration render deterministic; browser matchMedia/localStorage hydrate in onMount.
export const platformPrefs = $state<PlatformPreferences>({ ...DEFAULT_PREFS });

/** Hydrates saved display preferences and prefers-reduced-motion defaults safely after mount. */
export function initPlatformPreferences(): PlatformPreferences {
	if (typeof window === 'undefined') return platformPrefs;

	const reducedMotion =
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	let nextScreenShake = !reducedMotion;
	let nextTouchControls: TouchControlMode = 'auto';
	let nextControlHints = true;

	const raw = readRawStorage(PREFS_KEY, getBrowserLocalStorage());
	if (raw) {
		try {
			const parsed: unknown = JSON.parse(raw);
			if (isPlainRecord(parsed)) {
				if (typeof parsed.screenShake === 'boolean') {
					nextScreenShake = parsed.screenShake;
				}
				if (parsed.touchControls === 'always' || parsed.touchControls === 'off') {
					nextTouchControls = parsed.touchControls;
				}
				if (typeof parsed.controlHints === 'boolean') {
					nextControlHints = parsed.controlHints;
				}
			}
		} catch {
			// Fall back safely to defaults when stored JSON is malformed
		}
	}

	platformPrefs.screenShake = nextScreenShake;
	platformPrefs.touchControls = nextTouchControls;
	platformPrefs.controlHints = nextControlHints;
	return platformPrefs;
}

function savePreferences(): void {
	writeRawStorage(
		PREFS_KEY,
		{
			screenShake: platformPrefs.screenShake,
			touchControls: platformPrefs.touchControls,
			controlHints: platformPrefs.controlHints
		},
		getBrowserLocalStorage()
	);
}

/** Persists and toggles global screen shake without breaking reduced-motion defaults. */
export function setScreenShakeEnabled(enabled: boolean): void {
	platformPrefs.screenShake = enabled;
	savePreferences();
}

export function setTouchControlPreference(mode: TouchControlMode): void {
	platformPrefs.touchControls = mode;
	savePreferences();
}

export function setControlHintsEnabled(enabled: boolean): void {
	platformPrefs.controlHints = enabled;
	savePreferences();
}

export function syncAccountDisplayPreferences(prefs: AccountPreferences): void {
	platformPrefs.screenShake = prefs.screenShake;
	platformPrefs.touchControls = prefs.touchControls;
	platformPrefs.controlHints = prefs.controlHints;
	savePreferences();
}

/** Toggles global screen shake preference. */
export function toggleScreenShake(): boolean {
	setScreenShakeEnabled(!platformPrefs.screenShake);
	return platformPrefs.screenShake;
}
