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

function defaultScreenShake(): boolean {
	if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
		return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}
	return true;
}

function loadPreferences(): PlatformPreferences {
	const fallback: PlatformPreferences = {
		screenShake: defaultScreenShake(),
		touchControls: 'auto',
		controlHints: true
	};
	const raw = readRawStorage(PREFS_KEY, getBrowserLocalStorage());
	if (!raw) return fallback;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!isPlainRecord(parsed)) return fallback;
		return {
			screenShake:
				typeof parsed.screenShake === 'boolean' ? parsed.screenShake : fallback.screenShake,
			touchControls:
				parsed.touchControls === 'always' || parsed.touchControls === 'off'
					? parsed.touchControls
					: 'auto',
			controlHints:
				typeof parsed.controlHints === 'boolean' ? parsed.controlHints : fallback.controlHints
		};
	} catch {
		return fallback;
	}
}

export const platformPrefs = $state<PlatformPreferences>(loadPreferences());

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
