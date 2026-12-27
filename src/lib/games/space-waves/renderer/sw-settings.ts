import type {
	DashboardThemeId,
	SpaceWavesSaveData
} from '#lib/games/space-waves/progression/types.js';
import { createSwSpriteDataUri } from '#lib/games/space-waves/renderer/svg-defs.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';
import {
	getDashboardPalette,
	hexToCss,
	SW_DASHBOARD_THEMES
} from '#lib/games/space-waves/renderer/theme-palettes.js';

export interface SwSettingsCallbacks {
	readonly onSetMusicVol: (vol: number) => void;
	readonly onSetSfxVol: (vol: number) => void;
	readonly onToggleShake: () => void;
	readonly onToggleReducedFlash: () => void;
	readonly onSelectTheme: (themeId: DashboardThemeId) => void;
	readonly onClose: () => void;
}

/**
 * Clean `SETTINGS` overlay: Music/SFX volume sliders, Screen Shake & Reduced Flash toggles,
 * and live-previewing Dashboard backdrop theme selector.
 */
export class SpaceWavesSettingsOverlay {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwSettingsCallbacks;

	constructor(callbacks: SwSettingsCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sw-overlay';
		this.root.dataset.testid = 'sw-settings-overlay';
		this.root.style.display = 'none';
	}

	public hide(): void {
		this.root.style.display = 'none';
		this.root.replaceChildren();
	}

	public show(state: SpaceWavesSaveData): void {
		const pal = getDashboardPalette(state.settings.themeId);
		this.root.style.setProperty('--sw-accent', hexToCss(pal.accentColor));
		this.root.style.display = 'flex';

		const panel = document.createElement('div');
		panel.className = 'sw-panel sw-panel-narrow';

		const header = document.createElement('div');
		header.className = 'sw-panel-header';
		const backBtn = document.createElement('button');
		backBtn.type = 'button';
		backBtn.className = 'sw-cos-icon-btn';
		backBtn.setAttribute('aria-label', 'Back');
		backBtn.dataset.testid = 'sw-settings-back-btn';
		const backImg = document.createElement('img');
		backImg.src = createSwSpriteDataUri('ui_back_arrow');
		backImg.alt = 'Back';
		backBtn.appendChild(backImg);
		backBtn.addEventListener('click', () => {
			blurButton(backBtn);
			this.callbacks.onClose();
		});
		const h2 = document.createElement('h2');
		h2.className = 'sw-title';
		h2.textContent = 'SETTINGS';
		header.append(backBtn, h2);

		const makeSlider = (
			label: string,
			initial: number,
			onChange: (val: number) => void
		): HTMLLabelElement => {
			const row = document.createElement('label');
			row.className = 'sw-stat-row';
			row.style.alignItems = 'center';
			const text = document.createElement('span');
			text.textContent = `${label} (${Math.round(initial * 100)}%)`;
			const input = document.createElement('input');
			input.type = 'range';
			input.min = '0';
			input.max = '100';
			input.value = String(Math.round(initial * 100));
			input.ariaLabel = label;
			input.addEventListener('input', () => {
				const v = Number(input.value) / 100;
				text.textContent = `${label} (${Math.round(v * 100)}%)`;
				onChange(v);
			});
			row.append(text, input);
			return row;
		};

		const toggles = document.createElement('div');
		toggles.className = 'sw-actions';
		const shakeBtn = document.createElement('button');
		shakeBtn.type = 'button';
		shakeBtn.className = state.settings.screenShake ? 'sw-btn sw-btn-accent' : 'sw-btn';
		shakeBtn.dataset.testid = 'sw-toggle-shake';
		shakeBtn.textContent = `Screen Shake: ${state.settings.screenShake ? 'ON' : 'OFF'}`;
		shakeBtn.addEventListener('click', () => {
			blurButton(shakeBtn);
			this.callbacks.onToggleShake();
		});
		const flashBtn = document.createElement('button');
		flashBtn.type = 'button';
		flashBtn.className = state.settings.reducedFlash ? 'sw-btn sw-btn-accent' : 'sw-btn';
		flashBtn.dataset.testid = 'sw-toggle-flash';
		flashBtn.textContent = `Reduced Flash: ${state.settings.reducedFlash ? 'ON' : 'OFF'}`;
		flashBtn.addEventListener('click', () => {
			blurButton(flashBtn);
			this.callbacks.onToggleReducedFlash();
		});
		toggles.append(shakeBtn, flashBtn);

		const themeTitle = document.createElement('div');
		themeTitle.className = 'sw-subtitle';
		themeTitle.textContent = 'Backdrop Theme';

		const themeGrid = document.createElement('div');
		themeGrid.className = 'sw-theme-grid';
		for (const t of SW_DASHBOARD_THEMES) {
			const btn = document.createElement('button');
			btn.type = 'button';
			const active = state.settings.themeId === t.id;
			btn.className = active ? 'sw-theme-chip sw-theme-chip-active' : 'sw-theme-chip';
			btn.dataset.testid = `sw-theme-${t.id}`;
			const swatch = document.createElement('span');
			swatch.className = 'sw-theme-swatch';
			swatch.style.background = `linear-gradient(135deg, ${hexToCss(t.palette.bgTop)}, ${hexToCss(t.palette.accentColor)})`;
			const lbl = document.createElement('span');
			lbl.textContent = t.label;
			btn.append(swatch, lbl);
			btn.addEventListener('click', () => {
				blurButton(btn);
				this.callbacks.onSelectTheme(t.id);
			});
			themeGrid.appendChild(btn);
		}

		panel.append(
			header,
			makeSlider('Music Volume', state.settings.musicVol, this.callbacks.onSetMusicVol),
			makeSlider('SFX Volume', state.settings.sfxVol, this.callbacks.onSetSfxVol),
			toggles,
			themeTitle,
			themeGrid
		);
		this.root.replaceChildren(panel);
	}

	public destroy(): void {
		this.root.remove();
	}
}
