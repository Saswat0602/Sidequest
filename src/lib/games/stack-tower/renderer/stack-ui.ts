import { STACK_PALETTES } from '#lib/games/stack-tower/game/palettes.js';
import type {
	StackPaletteId,
	StackTowerMode,
	StackTowerSnapshot
} from '#lib/games/stack-tower/game/types.js';

export interface StackUiCallbacks {
	readonly onStart: (mode: StackTowerMode) => void;
	readonly onSelectMode: (mode: StackTowerMode) => void;
	readonly onSelectPalette: (paletteId: StackPaletteId) => void;
	readonly onToggleShake: () => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onOpenTitle: () => void;
	readonly onPause: () => void;
}

const STYLE_ID = 'stack-tower-styles';

function injectStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = `
.st-root{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none;font-family:inherit;color:var(--ka-ink,#f4f4f1);}
.st-stage{position:absolute;inset:0;width:100%;height:100%;touch-action:none;}
.st-hud{position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(12px,2.5vw,24px);}
.st-hud-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
.st-stat{display:flex;flex-direction:column;line-height:1.05;}
.st-stat-label{font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:var(--ka-ink-muted,#b5b5ae);}
.st-stat-val{font-size:clamp(22px,4vw,32px);font-weight:700;font-variant-numeric:tabular-nums;}
.st-center{text-align:center;display:flex;flex-direction:column;align-items:center;}
.st-height{font-size:clamp(42px,8vw,68px);font-weight:800;line-height:0.95;font-variant-numeric:tabular-nums;text-shadow:0 2px 12px rgba(0,0,0,0.2);}
.st-score-sub{font-size:13px;font-weight:600;margin-top:4px;opacity:0.86;font-variant-numeric:tabular-nums;}
.st-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;background:rgba(20,20,19,0.72);color:#f4f4f1;border:1px solid rgba(255,255,255,0.16);margin-top:8px;}
[data-theme='day'] .st-pill{background:rgba(250,250,247,0.88);color:#141413;border-color:rgba(20,20,19,0.14);}
.st-hud-hint{text-align:center;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.7;padding-bottom:4px;}
.st-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;background:rgba(12,12,14,0.44);}
[data-theme='day'] .st-overlay{background:rgba(245,245,242,0.52);}
.st-panel{width:min(360px,100%);display:flex;flex-direction:column;align-items:center;gap:14px;padding:24px 20px;border-radius:14px;background:rgba(22,22,24,0.92);border:1px solid var(--ka-border,#2c2c28);color:var(--ka-ink,#f4f4f1);text-align:center;}
[data-theme='day'] .st-panel{background:rgba(255,255,255,0.94);color:#141413;border-color:#dcdcd6;}
.st-title{font-size:clamp(26px,5vw,34px);font-weight:800;letter-spacing:-0.02em;margin:0;}
.st-sub{font-size:13px;color:var(--ka-ink-muted,#b5b5ae);margin:0;}
.st-row{display:flex;gap:8px;width:100%;justify-content:center;flex-wrap:wrap;}
.st-seg{flex:1;min-width:110px;padding:9px 12px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:13px;font-weight:600;cursor:pointer;}
.st-seg[data-active='true']{background:#3f4b75;color:#fff;border-color:#3f4b75;}
.st-chip{padding:6px 10px;border-radius:999px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;}
.st-chip[data-active='true']{border-color:#3f4b75;background:rgba(63,75,117,0.22);}
.st-btn{width:100%;padding:12px 16px;border-radius:10px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:14px;font-weight:700;cursor:pointer;}
.st-btn-primary{background:#3f4b75;color:#fff;border-color:#3f4b75;}
.st-btn-primary:hover{background:#303a5c;}
.st-stats-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;border-top:1px solid var(--ka-border,#2c2c28);border-bottom:1px solid var(--ka-border,#2c2c28);padding:12px 0;}
.st-badge{font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#d6b267;}
.st-pause-btn{pointer-events:auto;padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(20,20,19,0.64);color:#f4f4f1;font-size:12px;font-weight:700;cursor:pointer;}
[data-theme='day'] .st-pause-btn{background:rgba(255,255,255,0.85);color:#141413;border-color:rgba(20,20,19,0.16);}
@media (max-height:460px){.st-panel{padding:14px 16px;gap:10px;}.st-height{font-size:38px;}}
`;
	document.head.appendChild(style);
}

function blurEl(btn: HTMLButtonElement): void {
	btn.blur();
}

export class StackTowerUi {
	public readonly root: HTMLDivElement;
	private readonly hud: HTMLDivElement;
	private readonly bestVal: HTMLSpanElement;
	private readonly heightVal: HTMLSpanElement;
	private readonly scoreVal: HTMLSpanElement;
	private readonly rushWrap: HTMLDivElement;
	private readonly rushVal: HTMLSpanElement;
	private readonly comboPill: HTMLDivElement;
	private readonly hint: HTMLDivElement;
	private readonly overlay: HTMLDivElement;
	private readonly cb: StackUiCallbacks;

	private lastOverlayKey = '';

	constructor(cb: StackUiCallbacks) {
		this.cb = cb;
		injectStyles();

		this.root = document.createElement('div');
		this.root.style.cssText = 'position:absolute;inset:0;pointer-events:none;';

		this.hud = document.createElement('div');
		this.hud.className = 'st-hud';
		this.hud.dataset.testid = 'st-hud';

		const top = document.createElement('div');
		top.className = 'st-hud-top';

		const bestBox = document.createElement('div');
		bestBox.className = 'st-stat';
		const bestLbl = document.createElement('span');
		bestLbl.className = 'st-stat-label';
		bestLbl.textContent = 'Best';
		this.bestVal = document.createElement('span');
		this.bestVal.className = 'st-stat-val';
		this.bestVal.dataset.testid = 'st-hud-best';
		this.bestVal.textContent = '0';
		bestBox.append(bestLbl, this.bestVal);

		const center = document.createElement('div');
		center.className = 'st-center';
		this.heightVal = document.createElement('span');
		this.heightVal.className = 'st-height';
		this.heightVal.dataset.testid = 'st-hud-height';
		this.heightVal.textContent = '0';
		this.scoreVal = document.createElement('span');
		this.scoreVal.className = 'st-score-sub';
		this.scoreVal.dataset.testid = 'st-hud-score';
		this.scoreVal.textContent = '0 pts';
		this.comboPill = document.createElement('div');
		this.comboPill.className = 'st-pill';
		this.comboPill.dataset.testid = 'st-hud-combo';
		this.comboPill.style.display = 'none';
		center.append(this.heightVal, this.scoreVal, this.comboPill);

		const rightBox = document.createElement('div');
		rightBox.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:8px;';
		this.rushWrap = document.createElement('div');
		this.rushWrap.className = 'st-stat';
		this.rushWrap.style.textAlign = 'right';
		this.rushWrap.style.display = 'none';
		const rushLbl = document.createElement('span');
		rushLbl.className = 'st-stat-label';
		rushLbl.textContent = 'Time';
		this.rushVal = document.createElement('span');
		this.rushVal.className = 'st-stat-val';
		this.rushVal.dataset.testid = 'st-hud-timer';
		this.rushVal.textContent = '60';
		this.rushWrap.append(rushLbl, this.rushVal);

		const pauseBtn = document.createElement('button');
		pauseBtn.type = 'button';
		pauseBtn.className = 'st-pause-btn';
		pauseBtn.textContent = 'Pause';
		pauseBtn.dataset.testid = 'st-pause-btn';
		pauseBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			blurEl(pauseBtn);
			this.cb.onPause();
		});
		rightBox.append(this.rushWrap, pauseBtn);

		top.append(bestBox, center, rightBox);

		this.hint = document.createElement('div');
		this.hint.className = 'st-hud-hint';
		this.hint.textContent = 'Tap / Space to drop slab';

		this.hud.append(top, this.hint);

		this.overlay = document.createElement('div');
		this.overlay.className = 'st-overlay';
		this.overlay.dataset.testid = 'st-overlay';
		this.overlay.style.display = 'none';
		this.overlay.style.pointerEvents = 'auto';

		this.root.append(this.hud, this.overlay);
	}

	public update(
		snap: StackTowerSnapshot,
		bestHeight: number,
		shakeEnabled: boolean,
		isNewBest: boolean
	): void {
		this.hud.style.display = snap.phase === 'title' ? 'none' : 'flex';
		this.bestVal.textContent = `${bestHeight}`;
		this.heightVal.textContent = `${snap.height}`;
		this.scoreVal.textContent = `${snap.score} pts`;
		this.rushWrap.style.display = snap.mode === 'rush' ? 'flex' : 'none';
		this.rushVal.textContent = `${Math.ceil(snap.rushTimeLeftSec)}`;

		if (snap.combo >= 1 && snap.phase === 'playing') {
			this.comboPill.style.display = 'inline-flex';
			this.comboPill.textContent = snap.feverActive
				? `Fever ×${snap.combo}`
				: `Perfect ×${snap.combo}`;
		} else {
			this.comboPill.style.display = 'none';
		}

		this.hint.style.display = snap.phase === 'playing' && snap.height < 2 ? 'block' : 'none';

		const overlayKey = `${snap.phase}|${snap.mode}|${snap.paletteId}|${shakeEnabled}|${snap.height}|${snap.score}|${isNewBest}|${bestHeight}`;
		if (overlayKey === this.lastOverlayKey) return;
		this.lastOverlayKey = overlayKey;

		if (snap.phase === 'playing') {
			this.overlay.style.display = 'none';
			this.overlay.replaceChildren();
			return;
		}

		this.overlay.style.display = 'flex';
		if (snap.phase === 'title') {
			this.renderTitle(snap.mode, snap.paletteId, bestHeight, shakeEnabled);
		} else if (snap.phase === 'paused') {
			this.renderPause(snap.height, shakeEnabled);
		} else {
			this.renderGameOver(snap, bestHeight, isNewBest);
		}
	}

	private renderTitle(
		mode: StackTowerMode,
		paletteId: StackPaletteId,
		bestHeight: number,
		shakeEnabled: boolean
	): void {
		const panel = document.createElement('div');
		panel.className = 'st-panel';
		panel.dataset.testid = 'st-title-panel';

		const title = document.createElement('h1');
		title.className = 'st-title';
		title.textContent = 'Stack Tower 3D';

		const sub = document.createElement('p');
		sub.className = 'st-sub';
		sub.textContent =
			bestHeight > 0
				? `Best ${bestHeight}F · Chain 3+ Perfects to widen your slab.`
				: 'Align moving slabs cleanly. Overhangs slice away live.';

		const modeRow = document.createElement('div');
		modeRow.className = 'st-row';
		const classicBtn = document.createElement('button');
		classicBtn.type = 'button';
		classicBtn.className = 'st-seg';
		classicBtn.dataset.active = String(mode === 'classic');
		classicBtn.dataset.testid = 'st-mode-classic';
		classicBtn.textContent = 'Classic';
		classicBtn.addEventListener('click', () => {
			blurEl(classicBtn);
			this.cb.onSelectMode('classic');
		});

		const rushBtn = document.createElement('button');
		rushBtn.type = 'button';
		rushBtn.className = 'st-seg';
		rushBtn.dataset.active = String(mode === 'rush');
		rushBtn.dataset.testid = 'st-mode-rush';
		rushBtn.textContent = 'Rush 60s';
		rushBtn.addEventListener('click', () => {
			blurEl(rushBtn);
			this.cb.onSelectMode('rush');
		});
		modeRow.append(classicBtn, rushBtn);

		const palRow = document.createElement('div');
		palRow.className = 'st-row';
		for (let i = 0; i < STACK_PALETTES.length; i += 1) {
			const p = STACK_PALETTES[i];
			const chip = document.createElement('button');
			chip.type = 'button';
			chip.className = 'st-chip';
			chip.dataset.active = String(p.id === paletteId);
			chip.dataset.testid = `st-palette-${p.id}`;
			chip.textContent = p.label;
			chip.addEventListener('click', () => {
				blurEl(chip);
				this.cb.onSelectPalette(p.id);
			});
			palRow.appendChild(chip);
		}

		const shakeBtn = document.createElement('button');
		shakeBtn.type = 'button';
		shakeBtn.className = 'st-chip';
		shakeBtn.textContent = shakeEnabled ? 'Shake: On' : 'Shake: Off';
		shakeBtn.addEventListener('click', () => {
			blurEl(shakeBtn);
			this.cb.onToggleShake();
		});

		const playBtn = document.createElement('button');
		playBtn.type = 'button';
		playBtn.className = 'st-btn st-btn-primary';
		playBtn.dataset.testid = 'st-play-btn';
		playBtn.textContent = 'Play';
		playBtn.addEventListener('click', () => {
			blurEl(playBtn);
			this.cb.onStart(mode);
		});

		panel.append(title, sub, modeRow, palRow, shakeBtn, playBtn);
		this.overlay.replaceChildren(panel);
	}

	private renderPause(height: number, shakeEnabled: boolean): void {
		const panel = document.createElement('div');
		panel.className = 'st-panel';
		panel.dataset.testid = 'st-pause-panel';

		const title = document.createElement('h2');
		title.className = 'st-title';
		title.textContent = 'Paused';
		const sub = document.createElement('p');
		sub.className = 'st-sub';
		sub.textContent = `Floor ${height}`;

		const resumeBtn = document.createElement('button');
		resumeBtn.type = 'button';
		resumeBtn.className = 'st-btn st-btn-primary';
		resumeBtn.dataset.testid = 'st-resume-btn';
		resumeBtn.textContent = 'Resume';
		resumeBtn.addEventListener('click', () => {
			blurEl(resumeBtn);
			this.cb.onResume();
		});

		const shakeBtn = document.createElement('button');
		shakeBtn.type = 'button';
		shakeBtn.className = 'st-btn';
		shakeBtn.textContent = shakeEnabled ? 'Screen Shake: On' : 'Screen Shake: Off';
		shakeBtn.addEventListener('click', () => {
			blurEl(shakeBtn);
			this.cb.onToggleShake();
		});

		const row = document.createElement('div');
		row.className = 'st-row';
		const restartBtn = document.createElement('button');
		restartBtn.type = 'button';
		restartBtn.className = 'st-btn';
		restartBtn.textContent = 'Restart';
		restartBtn.addEventListener('click', () => {
			blurEl(restartBtn);
			this.cb.onRestart();
		});
		const menuBtn = document.createElement('button');
		menuBtn.type = 'button';
		menuBtn.className = 'st-btn';
		menuBtn.textContent = 'Modes';
		menuBtn.addEventListener('click', () => {
			blurEl(menuBtn);
			this.cb.onOpenTitle();
		});
		row.append(restartBtn, menuBtn);

		panel.append(title, sub, resumeBtn, shakeBtn, row);
		this.overlay.replaceChildren(panel);
	}

	private renderGameOver(snap: StackTowerSnapshot, bestHeight: number, isNewBest: boolean): void {
		const panel = document.createElement('div');
		panel.className = 'st-panel';
		panel.dataset.testid = 'st-gameover-panel';

		if (isNewBest) {
			const badge = document.createElement('div');
			badge.className = 'st-badge';
			badge.textContent = 'New Best Record';
			panel.appendChild(badge);
		}

		const title = document.createElement('h2');
		title.className = 'st-title';
		title.textContent = snap.rushExpired ? 'Time Up' : `Tower ${snap.height}F`;

		const perfectPct = snap.height > 0 ? Math.round((snap.perfectCount / snap.height) * 100) : 0;
		const grid = document.createElement('div');
		grid.className = 'st-stats-grid';
		const stats: readonly [string, string][] = [
			['Height', `${snap.height}F (Best ${bestHeight}F)`],
			['Score', `${snap.score}`],
			['Max Combo', `×${snap.maxCombo}`],
			['Perfect Rate', `${perfectPct}%`]
		];
		for (let i = 0; i < stats.length; i += 1) {
			const cell = document.createElement('div');
			cell.className = 'st-stat';
			const lbl = document.createElement('span');
			lbl.className = 'st-stat-label';
			lbl.textContent = stats[i][0];
			const val = document.createElement('span');
			val.style.cssText = 'font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;';
			val.textContent = stats[i][1];
			cell.append(lbl, val);
			grid.appendChild(cell);
		}

		const retryBtn = document.createElement('button');
		retryBtn.type = 'button';
		retryBtn.className = 'st-btn st-btn-primary';
		retryBtn.dataset.testid = 'st-retry-btn';
		retryBtn.textContent = 'Retry [Space / R]';
		retryBtn.addEventListener('click', () => {
			blurEl(retryBtn);
			this.cb.onRestart();
		});

		const menuBtn = document.createElement('button');
		menuBtn.type = 'button';
		menuBtn.className = 'st-btn';
		menuBtn.textContent = 'Modes';
		menuBtn.addEventListener('click', () => {
			blurEl(menuBtn);
			this.cb.onOpenTitle();
		});

		panel.append(title, grid, retryBtn, menuBtn);
		this.overlay.replaceChildren(panel);
	}

	public destroy(): void {
		this.root.remove();
	}
}
