import {
	applyThemeToDocument,
	loadThemeMode,
	saveThemeMode,
	type ThemeMode
} from '#lib/platform/theme.js';

export type { ThemeMode };

export const themeState = $state<{ mode: ThemeMode }>({
	mode: 'night'
});

export function initThemeMode(): ThemeMode {
	const mode = loadThemeMode();
	themeState.mode = mode;
	applyThemeToDocument(mode);
	return mode;
}

export function setThemeMode(mode: ThemeMode): void {
	themeState.mode = mode;
	saveThemeMode(mode);
	applyThemeToDocument(mode);
}

export function toggleThemeMode(): ThemeMode {
	const next: ThemeMode = themeState.mode === 'day' ? 'night' : 'day';
	setThemeMode(next);
	return next;
}
