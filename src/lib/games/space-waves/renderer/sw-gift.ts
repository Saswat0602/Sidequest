import {
	canClaimDailyWheel,
	DAILY_WHEEL_REWARDS
} from '#lib/games/space-waves/progression/economy.js';
import type { SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';
import { createSwSpriteDataUri } from '#lib/games/space-waves/renderer/svg-defs.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';
import { getDashboardPalette, hexToCss } from '#lib/games/space-waves/renderer/theme-palettes.js';

export interface SwGiftCallbacks {
	readonly onClaimSpin: () => {
		readonly awarded: number;
		readonly state: SpaceWavesSaveData;
	} | null;
	readonly onTick?: () => void;
	readonly onSpinComplete?: () => void;
	readonly onClose: () => void;
}

const SLICE_COLORS = ['#1e293b', '#255387', '#1e3a5f', '#2d4a6e', '#1f6e4a', '#5c4b8a', '#b97729'];

function buildWheelSvg(): string {
	const count = DAILY_WHEEL_REWARDS.length;
	const cx = 120;
	const cy = 120;
	const r = 108;
	const stepDeg = 360 / count;
	const parts: string[] = [];

	for (let i = 0; i < count; i += 1) {
		const a0 = ((i * stepDeg - 90) * Math.PI) / 180;
		const a1 = (((i + 1) * stepDeg - 90) * Math.PI) / 180;
		const x0 = (cx + Math.cos(a0) * r).toFixed(2);
		const y0 = (cy + Math.sin(a0) * r).toFixed(2);
		const x1 = (cx + Math.cos(a1) * r).toFixed(2);
		const y1 = (cy + Math.sin(a1) * r).toFixed(2);
		const mid = (((i + 0.5) * stepDeg - 90) * Math.PI) / 180;
		const tx = (cx + Math.cos(mid) * 68).toFixed(2);
		const ty = (cy + Math.sin(mid) * 68).toFixed(2);
		const rot = ((i + 0.5) * stepDeg).toFixed(1);
		parts.push(
			`<path d="M${cx},${cy} L${x0},${y0} A${r},${r} 0 0,1 ${x1},${y1} Z" fill="${SLICE_COLORS[i % SLICE_COLORS.length]}" stroke="#ffffff" stroke-width="2"/>`
		);
		parts.push(
			`<text x="${tx}" y="${ty}" fill="#f8fafc" font-size="14" font-weight="800" text-anchor="middle" dominant-baseline="central" transform="rotate(${rot} ${tx} ${ty})">${DAILY_WHEEL_REWARDS[i]}</text>`
		);
	}
	parts.push(
		`<circle cx="${cx}" cy="${cy}" r="18" fill="#0f172a" stroke="#f8fafc" stroke-width="3"/>`
	);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="220" height="220">${parts.join('')}</svg>`;
}

/**
 * Animated Daily Reward Wheel (`GIFT`) modal: strictly 1 spin per UTC calendar day (`250–1,000 ◆`).
 */
export class SpaceWavesGiftOverlay {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwGiftCallbacks;
	private spinTimer: ReturnType<typeof setTimeout> | null = null;
	private tickTimer: ReturnType<typeof setInterval> | null = null;
	private spinning = false;
	private wheelAngle = 0;

	constructor(callbacks: SwGiftCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sw-overlay';
		this.root.dataset.testid = 'sw-gift-overlay';
		this.root.style.display = 'none';
	}

	public hide(): void {
		if (this.spinTimer) {
			clearTimeout(this.spinTimer);
			this.spinTimer = null;
		}
		if (this.tickTimer) {
			clearInterval(this.tickTimer);
			this.tickTimer = null;
		}
		this.spinning = false;
		this.root.style.display = 'none';
		this.root.replaceChildren();
	}

	public show(state: SpaceWavesSaveData, message?: string): void {
		const pal = getDashboardPalette(state.settings.themeId);
		this.root.style.setProperty('--sw-accent', hexToCss(pal.accentColor));
		this.root.style.display = 'flex';

		const panel = document.createElement('div');
		panel.className = 'sw-panel sw-panel-narrow';
		panel.style.alignItems = 'center';

		const header = document.createElement('div');
		header.className = 'sw-panel-header';
		header.style.width = '100%';
		const backBtn = document.createElement('button');
		backBtn.type = 'button';
		backBtn.className = 'sw-cos-icon-btn';
		backBtn.setAttribute('aria-label', 'Back');
		backBtn.dataset.testid = 'sw-gift-back-btn';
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
		h2.textContent = 'DAILY GIFT';
		header.append(backBtn, h2);

		const stage = document.createElement('div');
		stage.className = 'sw-wheel-stage';
		const pointer = document.createElement('div');
		pointer.className = 'sw-wheel-pointer';
		const wheelWrap = document.createElement('div');
		wheelWrap.className = 'sw-wheel-rotor';
		wheelWrap.style.transform = `rotate(${this.wheelAngle}deg)`;
		wheelWrap.innerHTML = buildWheelSvg();
		stage.append(pointer, wheelWrap);

		const status = document.createElement('p');
		status.className = 'sw-subtitle';
		status.dataset.testid = 'sw-gift-status';
		const ready = canClaimDailyWheel(state);
		status.textContent =
			message ??
			(ready ? '1 free spin every UTC day (250–1,000 ◆)' : 'Claimed today — come back tomorrow!');

		const spinBtn = document.createElement('button');
		spinBtn.type = 'button';
		spinBtn.className = ready ? 'sw-btn sw-btn-accent' : 'sw-btn';
		spinBtn.dataset.testid = 'sw-gift-spin-btn';
		spinBtn.textContent = ready ? 'SPIN WHEEL' : 'CLAIMED TODAY';
		spinBtn.disabled = !ready || this.spinning;
		spinBtn.addEventListener('click', () => {
			blurButton(spinBtn);
			if (this.spinning) return;
			const res = this.callbacks.onClaimSpin();
			if (!res) return;
			this.spinning = true;
			spinBtn.disabled = true;
			spinBtn.textContent = 'SPINNING...';
			const sliceIdx = Math.max(0, DAILY_WHEEL_REWARDS.indexOf(res.awarded));
			const stepDeg = 360 / DAILY_WHEEL_REWARDS.length;
			const targetSliceCenter = (sliceIdx + 0.5) * stepDeg;
			this.wheelAngle = 360 * 5 + (360 - targetSliceCenter);
			wheelWrap.style.transition = 'transform 2.2s cubic-bezier(0.16, 0.88, 0.24, 1)';
			wheelWrap.style.transform = `rotate(${this.wheelAngle}deg)`;
			this.callbacks.onTick?.();
			this.tickTimer = setInterval(() => {
				this.callbacks.onTick?.();
			}, 145);
			this.spinTimer = setTimeout(() => {
				this.spinTimer = null;
				if (this.tickTimer) {
					clearInterval(this.tickTimer);
					this.tickTimer = null;
				}
				this.spinning = false;
				this.callbacks.onSpinComplete?.();
				spinBtn.textContent = 'CLAIMED TODAY';
				spinBtn.className = 'sw-btn';
				status.textContent = `Won +${res.awarded} ◆!`;
			}, 2250);
		});

		panel.append(header, stage, status, spinBtn);
		this.root.replaceChildren(panel);
	}

	public destroy(): void {
		this.hide();
		this.root.remove();
	}
}
