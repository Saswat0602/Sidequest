import type { BakedTorqueSprites } from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

export class TorqueHudGauges {
	public readonly root: HTMLDivElement;
	private readonly needleEl: HTMLImageElement;
	private readonly boostFill: HTMLDivElement;
	private readonly gemEl: HTMLSpanElement;
	private lastNeedleDeg = -999;
	private lastBoostPct = -1;
	private lastGems = -1;

	constructor(sprites: BakedTorqueSprites) {
		this.root = document.createElement('div');
		this.root.className = 'tt-gauges';

		const dialWrap = document.createElement('div');
		dialWrap.className = 'tt-rpm-dial';
		dialWrap.setAttribute('aria-hidden', 'true');
		const dialBg = document.createElement('img');
		dialBg.src = sprites.bitmaps.hud_rpm_gauge.toDataURL();
		dialBg.alt = '';
		dialBg.className = 'tt-rpm-bg';
		this.needleEl = document.createElement('img');
		this.needleEl.src = sprites.bitmaps.hud_needle.toDataURL();
		this.needleEl.alt = '';
		this.needleEl.className = 'tt-rpm-needle';
		dialWrap.append(dialBg, this.needleEl);

		const boostWrap = document.createElement('div');
		boostWrap.className = 'tt-boost-wrap';
		boostWrap.setAttribute('aria-hidden', 'true');
		const boostLbl = document.createElement('span');
		boostLbl.textContent = 'BST';
		const boostTrack = document.createElement('div');
		boostTrack.className = 'tt-boost-track';
		this.boostFill = document.createElement('div');
		this.boostFill.className = 'tt-boost-fill';
		boostTrack.appendChild(this.boostFill);
		boostWrap.append(boostLbl, boostTrack);

		this.gemEl = document.createElement('span');
		this.gemEl.className = 'tt-pill tt-gem-pill';
		this.gemEl.dataset.testid = 'tt-gems';
		this.gemEl.textContent = '◆ 0';

		this.root.append(dialWrap, boostWrap, this.gemEl);
	}

	public update(rpmRatio: number, boostRatio: number, gems: number): void {
		// hud_rpm_gauge (140x120) centers arc at (70, 82); needle (40x90) pivots at (20, 72)
		const deg = Math.round(-90 + Math.max(0, Math.min(1, rpmRatio)) * 180);
		if (deg !== this.lastNeedleDeg) {
			this.lastNeedleDeg = deg;
			this.needleEl.style.transform = `translate(-50%, -80%) rotate(${deg}deg)`;
		}
		const bPct = Math.round(Math.max(0, Math.min(1, boostRatio)) * 100);
		if (bPct !== this.lastBoostPct) {
			this.lastBoostPct = bPct;
			this.boostFill.style.transform = `scaleX(${(bPct / 100).toFixed(3)})`;
		}
		if (gems !== this.lastGems) {
			this.lastGems = gems;
			this.gemEl.textContent = `◆ ${gems}`;
		}
	}
}
