import type { GameAccentPresetId } from '#lib/platform/game-catalog.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export type AvatarEmblemId = 'apex' | 'bolt' | 'orbit' | 'prism' | 'paddle' | 'dash';

export type TouchControlMode = 'auto' | 'always' | 'off';

export type SupportCategory =
	'Account & Saves' | 'Bug Report' | 'Audio / Performance' | 'Leaderboard & Privacy' | 'Other';

export const AVATAR_EMBLEM_OPTIONS: readonly {
	readonly id: AvatarEmblemId;
	readonly label: string;
}[] = [
	{ id: 'apex', label: 'Apex Line' },
	{ id: 'bolt', label: 'Circuit Bolt' },
	{ id: 'orbit', label: 'Solar Orbit' },
	{ id: 'prism', label: 'Prism Cut' },
	{ id: 'paddle', label: 'Match Paddle' },
	{ id: 'dash', label: 'Pulse Cube' }
];

export const ACCENT_PRESET_OPTIONS: readonly {
	readonly id: GameAccentPresetId;
	readonly label: string;
}[] = [
	{ id: 'crimson', label: 'Racing Crimson' },
	{ id: 'forest', label: 'Club Forest' },
	{ id: 'cobalt', label: 'Paddock Cobalt' },
	{ id: 'ochre', label: 'Circuit Ochre' },
	{ id: 'indigo', label: 'Tempo Indigo' }
];

export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
	'Account & Saves',
	'Bug Report',
	'Audio / Performance',
	'Leaderboard & Privacy',
	'Other'
];

export interface AccountPreferences {
	readonly theme: 'day' | 'night';
	readonly screenShake: boolean;
	readonly audioMuted: boolean;
	readonly bgmVolume: number;
	readonly sfxVolume: number;
	readonly touchControls: TouchControlMode;
	readonly controlHints: boolean;
}

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = {
	theme: 'night',
	screenShake: true,
	audioMuted: false,
	bgmVolume: 1,
	sfxVolume: 1,
	touchControls: 'auto',
	controlHints: true
};

export interface AccountProfile {
	readonly id: string;
	readonly handle: string;
	readonly authProvider: 'local' | 'google';
	readonly hasEmail: boolean;
	readonly emailVerified: boolean;
	readonly maskedEmail: string | null;
	readonly bio: string;
	readonly avatarEmblem: AvatarEmblemId;
	readonly accentPreset: GameAccentPresetId;
	readonly preferences: AccountPreferences;
	readonly createdAt: string;
}

function clampUnit(value: unknown, fallback: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	return value < 0 ? 0 : value > 1 ? 1 : Math.round(value * 100) / 100;
}

export function isAvatarEmblemId(value: unknown): value is AvatarEmblemId {
	return (
		value === 'apex' ||
		value === 'bolt' ||
		value === 'orbit' ||
		value === 'prism' ||
		value === 'paddle' ||
		value === 'dash'
	);
}

export function isAccentPresetId(value: unknown): value is GameAccentPresetId {
	return (
		value === 'crimson' ||
		value === 'forest' ||
		value === 'cobalt' ||
		value === 'ochre' ||
		value === 'indigo'
	);
}

export function parseTouchControlMode(value: unknown): TouchControlMode {
	return value === 'always' || value === 'off' ? value : 'auto';
}

export function parseSupportCategory(value: unknown): SupportCategory | null {
	return SUPPORT_CATEGORIES.find((cat) => cat === value) ?? null;
}

export function parseAccountPreferences(
	raw: unknown,
	fallback: AccountPreferences = DEFAULT_ACCOUNT_PREFERENCES
): AccountPreferences {
	if (!isPlainRecord(raw)) return { ...fallback };
	return {
		theme: raw.theme === 'night' ? 'night' : raw.theme === 'day' ? 'day' : fallback.theme,
		screenShake: typeof raw.screenShake === 'boolean' ? raw.screenShake : fallback.screenShake,
		audioMuted: typeof raw.audioMuted === 'boolean' ? raw.audioMuted : fallback.audioMuted,
		bgmVolume: clampUnit(raw.bgmVolume, fallback.bgmVolume),
		sfxVolume: clampUnit(raw.sfxVolume, fallback.sfxVolume),
		touchControls:
			raw.touchControls !== undefined
				? parseTouchControlMode(raw.touchControls)
				: fallback.touchControls,
		controlHints: typeof raw.controlHints === 'boolean' ? raw.controlHints : fallback.controlHints
	};
}

/** Masks an email address before returning to the signed-in owner UI (e.g. "de***@gmail.com"). */
export function maskEmailAddress(email: string): string {
	const trimmed = email.trim();
	const atIdx = trimmed.indexOf('@');
	if (atIdx <= 0) return '***';
	const local = trimmed.slice(0, atIdx);
	const domain = trimmed.slice(atIdx + 1);
	const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
	return `${visible}***@${domain}`;
}
