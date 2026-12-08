import {
	getBrowserLocalStorage,
	readRawStorage,
	type StorageLike,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

export type ThemeMode = 'day' | 'night';

export const THEME_STORAGE_KEY = 'kerb_arcade_theme_v1';

export function parseThemeMode(raw: string | null): ThemeMode {
	if (!raw) return 'day';
	const cleaned = raw.trim().replace(/^"|"$/g, '');
	return cleaned === 'night' ? 'night' : 'day';
}

export function loadThemeMode(storage: StorageLike | null = getBrowserLocalStorage()): ThemeMode {
	return parseThemeMode(readRawStorage(THEME_STORAGE_KEY, storage));
}

export function saveThemeMode(
	mode: ThemeMode,
	storage: StorageLike | null = getBrowserLocalStorage()
): void {
	writeRawStorage(THEME_STORAGE_KEY, mode, storage);
}

export function applyThemeToDocument(mode: ThemeMode): void {
	if (typeof document === 'undefined') return;
	document.documentElement.dataset.theme = mode;
	const meta = document.querySelector('meta[name="theme-color"]');
	if (meta) {
		meta.setAttribute('content', mode === 'night' ? '#121211' : '#f5f5f2');
	}
}

