import type { TorqueSettings } from '#lib/games/torque-trials/progression/save.js';

export interface TorqueSettingsCallbacks {
	readonly onMusicVol: (vol: number) => void;
	readonly onSfxVol: (vol: number) => void;
	readonly onToggleShake: () => void;
	readonly onCycleTouchMode: () => void;
	readonly onToggleHaptics: () => void;
	readonly onToggleGhost: () => void;
}

function blurClick(e: Event): void {
	if (e.currentTarget instanceof HTMLElement) e.currentTarget.blur();
}

export function renderTorqueSettingsPanel(
	container: HTMLElement,
	settings: TorqueSettings,
	cb: TorqueSettingsCallbacks
): void {
	container.textContent = '';
	const list = document.createElement('div');
	list.className = 'tt-settings-list';

	const makeRange = (label: string, testId: string, val: number, onChange: (n: number) => void) => {
		const row = document.createElement('label');
		row.className = 'tt-setting-row';
		const span = document.createElement('span');
		span.textContent = `${label} · ${Math.round(val * 100)}%`;
		const input = document.createElement('input');
		input.type = 'range';
		input.min = '0';
		input.max = '100';
		input.value = String(Math.round(val * 100));
		input.dataset.testid = testId;
		input.addEventListener('input', () => {
			const next = Math.max(0, Math.min(1, Number(input.value) / 100));
			span.textContent = `${label} · ${Math.round(next * 100)}%`;
			onChange(next);
		});
		row.append(span, input);
		list.appendChild(row);
	};

	const makeToggle = (
		label: string,
		testId: string,
		btnText: string,
		onClick: () => void,
		pressed?: boolean
	) => {
		const row = document.createElement('div');
		row.className = 'tt-setting-row';
		const span = document.createElement('span');
		span.textContent = label;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'tt-pill';
		btn.dataset.testid = testId;
		btn.textContent = btnText;
		if (pressed !== undefined) btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
		btn.addEventListener('click', (e) => {
			blurClick(e);
			onClick();
		});
		row.append(span, btn);
		list.appendChild(row);
	};

	makeRange('Music Volume', 'tt-set-music', settings.musicVol, cb.onMusicVol);
	makeRange('SFX Volume', 'tt-set-sfx', settings.sfxVol, cb.onSfxVol);
	makeToggle(
		'Screen Shake',
		'tt-set-shake',
		settings.screenShake ? 'On' : 'Off',
		cb.onToggleShake,
		settings.screenShake
	);
	makeToggle(
		'Touch Pedals',
		'tt-set-touch',
		settings.touchMode.toUpperCase(),
		cb.onCycleTouchMode
	);
	makeToggle(
		'Haptics',
		'tt-set-haptics',
		settings.haptics ? 'On' : 'Off',
		cb.onToggleHaptics,
		settings.haptics
	);
	makeToggle(
		'PB Ghost',
		'tt-set-ghost',
		settings.showGhost ? 'On' : 'Off',
		cb.onToggleGhost,
		settings.showGhost
	);

	container.appendChild(list);
}
