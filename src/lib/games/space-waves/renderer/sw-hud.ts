import type { HudSnapshot } from '#lib/games/space-waves/game/types.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';

export interface SwHudCallbacks {
	readonly onPause: () => void;
	readonly onRestart: () => void;
	readonly onOpenMenu: () => void;
	readonly onPlaceFlag: () => void;
	readonly onRemoveFlag: () => void;
}

const MAX_RACE_DOTS = 6;

/**
 * Edge-pinned imperative DOM HUD for Space Waves.
 * Writes textContent/style only when integer or state fields actually change.
 */
export class SpaceWavesHud {
	public readonly root: HTMLDivElement;
	private readonly levelLabel: HTMLSpanElement;
	private readonly progressText: HTMLSpanElement;
	private readonly progressFill: HTMLDivElement;
	private readonly pbMarker: HTMLDivElement;
	private readonly pbLabel: HTMLSpanElement;
	private readonly attemptChip: HTMLSpanElement;
	private readonly diamondChip: HTMLSpanElement;
	private readonly practiceRow: HTMLDivElement;
	private readonly flagsLeftText: HTMLSpanElement;
	private readonly readyHint: HTMLDivElement;
	private readonly pauseBtn: HTMLButtonElement;
	private readonly raceDots: HTMLDivElement[] = [];

	private lastLevelName = '';
	private lastPctText = '';
	private lastAttemptText = '';
	private lastDiamondText = '';
	private lastFlagsText = '';
	private lastMode = '';
	private lastRunState = '';
	private lastFillPct = -1;
	private lastPbPct = -1;

	constructor(callbacks: SwHudCallbacks) {
		this.root = document.createElement('div');
		this.root.className = 'sw-hud';

		const top = document.createElement('div');
		top.className = 'sw-hud-top';

		const left = document.createElement('div');
		left.className = 'sw-hud-group';

		const menuBtn = document.createElement('button');
		menuBtn.type = 'button';
		menuBtn.className = 'sw-btn';
		menuBtn.textContent = 'Stages';
		menuBtn.addEventListener('click', () => {
			blurButton(menuBtn);
			callbacks.onOpenMenu();
		});

		this.levelLabel = document.createElement('span');
		this.levelLabel.className = 'sw-chip sw-chip-muted sw-level-chip';
		this.levelLabel.textContent = 'First Ignition';
		left.append(menuBtn, this.levelLabel);

		const progressWrap = document.createElement('div');
		progressWrap.className = 'sw-progress-wrap';

		const track = document.createElement('div');
		track.className = 'sw-progress-track';
		this.progressFill = document.createElement('div');
		this.progressFill.className = 'sw-progress-fill';
		this.pbMarker = document.createElement('div');
		this.pbMarker.className = 'sw-pb-marker';
		this.pbMarker.dataset.testid = 'sw-hud-pb-marker';
		this.pbMarker.style.display = 'none';
		this.pbLabel = document.createElement('span');
		this.pbLabel.className = 'sw-pb-label';
		this.pbMarker.appendChild(this.pbLabel);
		track.append(this.progressFill, this.pbMarker);

		for (let i = 0; i < MAX_RACE_DOTS; i += 1) {
			const dot = document.createElement('div');
			dot.className = i === 0 ? 'sw-race-dot sw-race-dot-player' : 'sw-race-dot';
			dot.style.display = 'none';
			track.appendChild(dot);
			this.raceDots.push(dot);
		}

		this.progressText = document.createElement('span');
		this.progressText.className = 'sw-chip';
		this.progressText.dataset.testid = 'sw-hud-pct';
		this.progressText.style.alignSelf = 'center';
		this.progressText.textContent = '0%';
		progressWrap.append(track, this.progressText);

		const right = document.createElement('div');
		right.className = 'sw-hud-group';

		this.attemptChip = document.createElement('span');
		this.attemptChip.className = 'sw-chip sw-chip-muted';
		this.attemptChip.dataset.testid = 'sw-hud-attempt';
		this.attemptChip.textContent = 'ATT 1';

		this.diamondChip = document.createElement('span');
		this.diamondChip.className = 'sw-chip';
		this.diamondChip.dataset.testid = 'sw-hud-diamonds';
		this.diamondChip.textContent = '0 ◆';

		this.pauseBtn = document.createElement('button');
		this.pauseBtn.type = 'button';
		this.pauseBtn.className = 'sw-btn';
		this.pauseBtn.textContent = 'Pause';
		this.pauseBtn.addEventListener('click', () => {
			blurButton(this.pauseBtn);
			callbacks.onPause();
		});

		right.append(this.attemptChip, this.diamondChip, this.pauseBtn);
		top.append(left, progressWrap, right);

		this.readyHint = document.createElement('div');
		this.readyHint.className = 'sw-ready-hint';
		this.readyHint.textContent = 'Hold Space / W / ↑ / Click / Touch to climb';

		const bottom = document.createElement('div');
		bottom.className = 'sw-hud-bottom';

		this.practiceRow = document.createElement('div');
		this.practiceRow.className = 'sw-hud-group';
		this.practiceRow.style.display = 'none';

		const placeBtn = document.createElement('button');
		placeBtn.type = 'button';
		placeBtn.className = 'sw-btn sw-btn-flag-add';
		placeBtn.textContent = '+ Flag [Q]';
		placeBtn.addEventListener('click', () => {
			blurButton(placeBtn);
			callbacks.onPlaceFlag();
		});

		const undoBtn = document.createElement('button');
		undoBtn.type = 'button';
		undoBtn.className = 'sw-btn sw-btn-flag-del';
		undoBtn.textContent = 'Undo [E]';
		undoBtn.addEventListener('click', () => {
			blurButton(undoBtn);
			callbacks.onRemoveFlag();
		});

		this.flagsLeftText = document.createElement('span');
		this.flagsLeftText.className = 'sw-chip sw-chip-muted';
		this.flagsLeftText.textContent = 'FLAGS 5';
		this.practiceRow.append(placeBtn, undoBtn, this.flagsLeftText);

		const restartBtn = document.createElement('button');
		restartBtn.type = 'button';
		restartBtn.className = 'sw-btn';
		restartBtn.textContent = 'Restart [R]';
		restartBtn.addEventListener('click', () => {
			blurButton(restartBtn);
			callbacks.onRestart();
		});

		bottom.append(this.practiceRow, restartBtn);
		this.root.append(top, this.readyHint, bottom);
	}

	public update(snap: HudSnapshot, totalDiamonds: number): void {
		const modeLabel =
			snap.mode === 'endless'
				? 'Endless'
				: snap.mode === 'race'
					? `Race · ${snap.levelName}`
					: snap.levelName;
		if (modeLabel !== this.lastLevelName) {
			this.lastLevelName = modeLabel;
			this.levelLabel.textContent = modeLabel;
		}

		const pctText =
			snap.mode === 'endless'
				? `${snap.meters} m`
				: snap.runState === 'RESUME_COUNTDOWN'
					? `Resume in ${snap.countdownSec.toFixed(1)}s`
					: `${snap.progressPct}%`;
		if (pctText !== this.lastPctText) {
			this.lastPctText = pctText;
			this.progressText.textContent = pctText;
		}

		const fillPct = snap.mode === 'endless' ? Math.min(100, snap.meters % 100) : snap.progressPct;
		if (fillPct !== this.lastFillPct) {
			this.lastFillPct = fillPct;
			this.progressFill.style.width = `${fillPct}%`;
		}

		const pbPct =
			snap.mode === 'classic' &&
			typeof snap.pbPct === 'number' &&
			snap.pbPct > 0 &&
			snap.pbPct < 100
				? Math.round(snap.pbPct)
				: 0;
		if (pbPct !== this.lastPbPct || snap.mode !== this.lastMode) {
			this.lastPbPct = pbPct;
			if (pbPct > 0) {
				this.pbMarker.style.display = 'block';
				this.pbMarker.style.left = `${pbPct}%`;
				this.pbLabel.textContent = `PB ${pbPct}%`;
			} else {
				this.pbMarker.style.display = 'none';
			}
		}

		const attText = `ATT ${snap.attempt}`;
		if (attText !== this.lastAttemptText) {
			this.lastAttemptText = attText;
			this.attemptChip.textContent = attText;
		}

		const dmText = `${totalDiamonds + snap.diamondsSession} ◆`;
		if (dmText !== this.lastDiamondText) {
			this.lastDiamondText = dmText;
			this.diamondChip.textContent = dmText;
		}

		if (snap.mode !== this.lastMode) {
			this.lastMode = snap.mode;
			this.practiceRow.style.display = snap.mode === 'practice' ? 'flex' : 'none';
		}

		const fText = `FLAGS ${snap.practiceFlagsLeft} · CP ${snap.practiceCheckpoints}`;
		if (fText !== this.lastFlagsText) {
			this.lastFlagsText = fText;
			this.flagsLeftText.textContent = fText;
		}

		if (snap.runState !== this.lastRunState || snap.runState === 'RESUME_COUNTDOWN') {
			this.lastRunState = snap.runState;
			this.readyHint.style.display =
				snap.runState === 'READY' || snap.runState === 'RESUME_COUNTDOWN' ? 'block' : 'none';
			this.readyHint.textContent =
				snap.runState === 'RESUME_COUNTDOWN'
					? `Checkpoint restored — resuming in ${snap.countdownSec.toFixed(1)}s`
					: 'Hold Space / W / ↑ / Click / Touch to climb';
			this.pauseBtn.disabled =
				snap.runState !== 'PLAYING' &&
				snap.runState !== 'PAUSED' &&
				snap.runState !== 'RESUME_COUNTDOWN';
		}

		const rp = snap.racePositions;
		for (let i = 0; i < MAX_RACE_DOTS; i += 1) {
			const dot = this.raceDots[i];
			if (rp && i < rp.length) {
				dot.style.display = 'block';
				dot.style.left = `${Math.max(0, Math.min(100, rp[i] * 100)).toFixed(1)}%`;
			} else {
				dot.style.display = 'none';
			}
		}
	}

	public destroy(): void {
		this.root.remove();
	}
}
