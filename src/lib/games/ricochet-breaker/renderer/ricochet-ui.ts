import type { RicochetSnapshot } from '#lib/games/ricochet-breaker/game/types.js';

export interface RicochetUiCallbacks {
	readonly onStart: () => void;
	readonly onToggleSpeed: () => void;
	readonly onRecall: () => void;
	readonly onToggleShake: () => void;
	readonly onPause: () => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
}

const STYLE_ID = 'ricochet-breaker-styles';

function injectStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = `
.rb-root{position:relative;width:100%;height:100%;overflow:hidden;background:var(--ka-canvas,#121211);color:var(--ka-ink,#f4f4f1);user-select:none;-webkit-user-select:none;}
.rb-stage{position:absolute;inset:0;width:100%;height:100%;touch-action:none;}
.rb-hud{position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(10px,2vw,20px);}
.rb-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
.rb-stat{display:flex;flex-direction:column;line-height:1.1;}
.rb-lbl{font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:var(--ka-ink-muted,#b5b5ae);}
.rb-val{font-size:clamp(18px,3.2vw,26px);font-weight:700;font-variant-numeric:tabular-nums;}
.rb-actions{display:flex;gap:8px;justify-content:center;pointer-events:auto;}
.rb-pill{padding:8px 14px;border-radius:999px;border:1px solid var(--ka-border,#2c2c28);background:rgba(20,20,19,0.82);color:#f4f4f1;font-size:12px;font-weight:700;cursor:pointer;pointer-events:auto;}
[data-theme='day'] .rb-pill{background:rgba(255,255,255,0.9);color:#141413;border-color:#dcdcd6;}
.rb-pill[data-active='true']{background:#1f6e4a;border-color:#1f6e4a;color:#fff;}
.rb-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(12,12,11,0.5);pointer-events:auto;}
[data-theme='day'] .rb-overlay{background:rgba(245,245,242,0.58);}
.rb-panel{width:min(340px,100%);display:flex;flex-direction:column;align-items:center;gap:14px;padding:24px 20px;border-radius:14px;background:rgba(22,22,20,0.94);border:1px solid var(--ka-border,#2c2c28);color:var(--ka-ink,#f4f4f1);text-align:center;}
[data-theme='day'] .rb-panel{background:rgba(255,255,255,0.96);color:#141413;border-color:#dcdcd6;}
.rb-title{font-size:clamp(24px,4.5vw,32px);font-weight:800;letter-spacing:-0.02em;margin:0;}
.rb-sub{font-size:13px;color:var(--ka-ink-muted,#b5b5ae);margin:0;}
.rb-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;border-top:1px solid var(--ka-border,#2c2c28);border-bottom:1px solid var(--ka-border,#2c2c28);padding:12px 0;}
.rb-btn{width:100%;padding:12px 16px;border-radius:10px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:14px;font-weight:700;cursor:pointer;}
.rb-btn-primary{background:#1f6e4a;color:#fff;border-color:#1f6e4a;}
.rb-btn-primary:hover{background:#175539;}
.rb-hint{text-align:center;font-size:12px;color:var(--ka-ink-muted,#b5b5ae);}
`;
	document.head.appendChild(style);
}

export class RicochetUi {
	public readonly root: HTMLDivElement;
	private readonly hud: HTMLDivElement;
	private readonly turnVal: HTMLSpanElement;
	private readonly bestVal: HTMLSpanElement;
	private readonly scoreVal: HTMLSpanElement;
	private readonly ballsVal: HTMLSpanElement;
	private readonly volleyRow: HTMLDivElement;
	private readonly speedBtn: HTMLButtonElement;
	private readonly hint: HTMLDivElement;
	private readonly overlay: HTMLDivElement;
	private readonly cb: RicochetUiCallbacks;
	private lastKey = '';

	constructor(cb: RicochetUiCallbacks) {
		this.cb = cb;
		injectStyles();
		this.root = document.createElement('div');
		this.root.style.cssText = 'position:absolute;inset:0;pointer-events:none;';

		this.hud = document.createElement('div');
		this.hud.className = 'rb-hud';
		this.hud.dataset.testid = 'rb-hud';

		const top = document.createElement('div');
		top.className = 'rb-top';

		const left = document.createElement('div');
		left.style.cssText = 'display:flex;gap:18px;';
		const turnBox = document.createElement('div');
		turnBox.className = 'rb-stat';
		turnBox.innerHTML = '<span class="rb-lbl">Turn</span>';
		this.turnVal = document.createElement('span');
		this.turnVal.className = 'rb-val';
		this.turnVal.dataset.testid = 'rb-hud-turn';
		turnBox.appendChild(this.turnVal);

		const bestBox = document.createElement('div');
		bestBox.className = 'rb-stat';
		bestBox.innerHTML = '<span class="rb-lbl">Best</span>';
		this.bestVal = document.createElement('span');
		this.bestVal.className = 'rb-val';
		this.bestVal.dataset.testid = 'rb-hud-best';
		bestBox.appendChild(this.bestVal);
		left.append(turnBox, bestBox);

		const center = document.createElement('div');
		center.className = 'rb-stat';
		center.style.textAlign = 'center';
		center.innerHTML = '<span class="rb-lbl">Score</span>';
		this.scoreVal = document.createElement('span');
		this.scoreVal.className = 'rb-val';
		this.scoreVal.dataset.testid = 'rb-hud-score';
		center.appendChild(this.scoreVal);

		const right = document.createElement('div');
		right.style.cssText = 'display:flex;align-items:center;gap:12px;';
		const ballsBox = document.createElement('div');
		ballsBox.className = 'rb-stat';
		ballsBox.style.textAlign = 'right';
		ballsBox.innerHTML = '<span class="rb-lbl">Balls</span>';
		this.ballsVal = document.createElement('span');
		this.ballsVal.className = 'rb-val';
		this.ballsVal.dataset.testid = 'rb-hud-balls';
		ballsBox.appendChild(this.ballsVal);

		const pauseBtn = document.createElement('button');
		pauseBtn.type = 'button';
		pauseBtn.className = 'rb-pill';
		pauseBtn.textContent = 'Pause';
		pauseBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			pauseBtn.blur();
			this.cb.onPause();
		});
		right.append(ballsBox, pauseBtn);
		top.append(left, center, right);

		const bottom = document.createElement('div');
		this.volleyRow = document.createElement('div');
		this.volleyRow.className = 'rb-actions';
		this.speedBtn = document.createElement('button');
		this.speedBtn.type = 'button';
		this.speedBtn.className = 'rb-pill';
		this.speedBtn.dataset.testid = 'rb-speed-btn';
		this.speedBtn.textContent = 'Speed 1×';
		this.speedBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.speedBtn.blur();
			this.cb.onToggleSpeed();
		});
		const recallBtn = document.createElement('button');
		recallBtn.type = 'button';
		recallBtn.className = 'rb-pill';
		recallBtn.dataset.testid = 'rb-recall-btn';
		recallBtn.textContent = '↓ Recall';
		recallBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			recallBtn.blur();
			this.cb.onRecall();
		});
		this.volleyRow.append(this.speedBtn, recallBtn);

		this.hint = document.createElement('div');
		this.hint.className = 'rb-hint';
		this.hint.textContent = 'Drag up to aim · Release to fire · Drag down to cancel';
		bottom.append(this.volleyRow, this.hint);
		this.hud.append(top, bottom);

		this.overlay = document.createElement('div');
		this.overlay.className = 'rb-overlay';
		this.overlay.style.display = 'none';
		this.root.append(this.hud, this.overlay);
	}

	public update(
		snap: RicochetSnapshot,
		bestTurn: number,
		shakeEnabled: boolean,
		isNewBest: boolean
	): void {
		this.hud.style.display = snap.phase === 'title' ? 'none' : 'flex';
		this.turnVal.textContent = `${snap.turn}`;
		this.bestVal.textContent = `${bestTurn}`;
		this.scoreVal.textContent = `${snap.score}`;
		this.ballsVal.textContent = `×${snap.ballCount}`;

		this.volleyRow.style.display = snap.phase === 'firing' ? 'flex' : 'none';
		this.speedBtn.textContent = snap.fastForward ? 'Speed 2×' : 'Speed 1×';
		this.speedBtn.dataset.active = String(snap.fastForward);
		this.hint.style.display = snap.phase === 'aiming' && snap.turn <= 2 ? 'block' : 'none';

		const key = `${snap.phase}|${snap.turn}|${snap.score}|${bestTurn}|${shakeEnabled}|${isNewBest}`;
		if (key === this.lastKey) return;
		this.lastKey = key;

		if (snap.phase === 'aiming' || snap.phase === 'firing' || snap.phase === 'recalling') {
			this.overlay.style.display = 'none';
			this.overlay.replaceChildren();
			return;
		}
		this.overlay.style.display = 'flex';
		if (snap.phase === 'title') this.renderTitle(bestTurn, shakeEnabled);
		else if (snap.phase === 'paused') this.renderPause(snap.turn, shakeEnabled);
		else this.renderGameOver(snap, bestTurn, isNewBest);
	}

	private renderTitle(bestTurn: number, shakeEnabled: boolean): void {
		const panel = document.createElement('div');
		panel.className = 'rb-panel';
		panel.dataset.testid = 'rb-title-panel';
		const h = document.createElement('h1');
		h.className = 'rb-title';
		h.textContent = 'Ricochet Breaker';
		const sub = document.createElement('p');
		sub.className = 'rb-sub';
		sub.textContent =
			bestTurn > 0
				? `Best Turn ${bestTurn} · Bank shots off walls & chain bombs/lasers.`
				: 'Aim a volley, grab +1 orbs, and clear descending bricks.';
		const shakeBtn = document.createElement('button');
		shakeBtn.type = 'button';
		shakeBtn.className = 'rb-pill';
		shakeBtn.textContent = shakeEnabled ? 'Screen Shake: On' : 'Screen Shake: Off';
		shakeBtn.addEventListener('click', () => {
			shakeBtn.blur();
			this.cb.onToggleShake();
		});
		const play = document.createElement('button');
		play.type = 'button';
		play.className = 'rb-btn rb-btn-primary';
		play.dataset.testid = 'rb-play-btn';
		play.textContent = 'Play';
		play.addEventListener('click', () => {
			play.blur();
			this.cb.onStart();
		});
		panel.append(h, sub, shakeBtn, play);
		this.overlay.replaceChildren(panel);
	}

	private renderPause(turn: number, shakeEnabled: boolean): void {
		const panel = document.createElement('div');
		panel.className = 'rb-panel';
		panel.dataset.testid = 'rb-pause-panel';
		const h = document.createElement('h2');
		h.className = 'rb-title';
		h.textContent = 'Paused';
		const sub = document.createElement('p');
		sub.className = 'rb-sub';
		sub.textContent = `Turn ${turn}`;
		const resume = document.createElement('button');
		resume.type = 'button';
		resume.className = 'rb-btn rb-btn-primary';
		resume.dataset.testid = 'rb-resume-btn';
		resume.textContent = 'Resume';
		resume.addEventListener('click', () => {
			resume.blur();
			this.cb.onResume();
		});
		const shakeBtn = document.createElement('button');
		shakeBtn.type = 'button';
		shakeBtn.className = 'rb-btn';
		shakeBtn.textContent = shakeEnabled ? 'Screen Shake: On' : 'Screen Shake: Off';
		shakeBtn.addEventListener('click', () => {
			shakeBtn.blur();
			this.cb.onToggleShake();
		});
		const restart = document.createElement('button');
		restart.type = 'button';
		restart.className = 'rb-btn';
		restart.textContent = 'Restart';
		restart.addEventListener('click', () => {
			restart.blur();
			this.cb.onRestart();
		});
		panel.append(h, sub, resume, shakeBtn, restart);
		this.overlay.replaceChildren(panel);
	}

	private renderGameOver(snap: RicochetSnapshot, bestTurn: number, isNewBest: boolean): void {
		const panel = document.createElement('div');
		panel.className = 'rb-panel';
		panel.dataset.testid = 'rb-gameover-panel';
		if (isNewBest) {
			const badge = document.createElement('div');
			badge.style.cssText =
				'font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#d6b267;';
			badge.textContent = 'New Best Turn';
			panel.appendChild(badge);
		}
		const h = document.createElement('h2');
		h.className = 'rb-title';
		h.textContent = `Turn ${snap.turn}`;
		const grid = document.createElement('div');
		grid.className = 'rb-grid';
		const entries: readonly [string, string][] = [
			['Score', `${snap.score}`],
			['Best Turn', `${bestTurn}`],
			['Max Balls', `×${snap.maxBalls}`],
			['Bricks', `${snap.bricksBroken}`]
		];
		for (let i = 0; i < entries.length; i += 1) {
			const cell = document.createElement('div');
			cell.className = 'rb-stat';
			cell.innerHTML = `<span class="rb-lbl">${entries[i][0]}</span>`;
			const v = document.createElement('span');
			v.style.cssText = 'font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;';
			v.textContent = entries[i][1];
			cell.appendChild(v);
			grid.appendChild(cell);
		}
		const retry = document.createElement('button');
		retry.type = 'button';
		retry.className = 'rb-btn rb-btn-primary';
		retry.dataset.testid = 'rb-retry-btn';
		retry.textContent = 'Retry [R]';
		retry.addEventListener('click', () => {
			retry.blur();
			this.cb.onRestart();
		});
		panel.append(h, grid, retry);
		this.overlay.replaceChildren(panel);
	}

	public destroy(): void {
		this.root.remove();
	}
}
