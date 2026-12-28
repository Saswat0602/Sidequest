import { BLADE_ORDER, BLADE_PROFILES } from '#lib/games/flip-slice/game/blades.js';
import { FLIP_SLICE_CAMPAIGN_STAGES } from '#lib/games/flip-slice/game/stages.js';
import { formatFlipSliceScore } from '#lib/games/flip-slice/game/rules.js';
import type {
	BladeId,
	FlipSliceHudSnapshot,
	FlipSliceMode
} from '#lib/games/flip-slice/game/types.js';
import type { BakedFlipSliceSprites } from '#lib/games/flip-slice/renderer/assets/svg-sprites.js';

export interface FlipSliceUiCallbacks {
	readonly onStartCampaign: (stageIndex: number) => void;
	readonly onStartEndless: () => void;
	readonly onEquipBlade: (bladeId: BladeId) => void;
	readonly onBuyBlade: (bladeId: BladeId) => void;
	readonly onToggleShake: () => void;
	readonly onPause: () => void;
	readonly onResume: () => void;
	readonly onRetry: () => void;
	readonly onNextStage: () => void;
	readonly onReturnMenu: () => void;
}

export interface FlipSliceUiState {
	readonly coins: number;
	readonly highestStage: number;
	readonly bestScore: number;
	readonly equippedBlade: BladeId;
	readonly unlockedBlades: readonly BladeId[];
	readonly shakeEnabled: boolean;
}

const STYLE_ID = 'flip-slice-styles';

function injectStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = `
.fs-root{position:absolute;inset:0;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;color:var(--ka-ink,#f4f4f1);}
.fs-hidden{display:none !important;}
.fs-hud{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(10px,2vw,18px);pointer-events:none;}
.fs-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.fs-stats{display:flex;gap:16px;align-items:baseline;flex-wrap:wrap;}
.fs-stat{display:flex;flex-direction:column;line-height:1.1;}
.fs-lbl{font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:var(--ka-ink-muted,#b5b5ae);}
.fs-val{font-size:clamp(18px,3vw,26px);font-weight:800;font-variant-numeric:tabular-nums;}
.fs-fever-wrap{width:min(220px,42vw);display:flex;flex-direction:column;gap:4px;}
.fs-bar{height:8px;border-radius:999px;background:rgba(255,255,255,0.14);overflow:hidden;border:1px solid var(--ka-border,#2c2c28);}
[data-theme='day'] .fs-bar{background:rgba(20,20,19,0.12);border-color:#dcdcd6;}
.fs-bar-fill{height:100%;background:#b92b27;width:100%;transform:scaleX(0);transform-origin:left center;will-change:transform;}
.fs-bar-fill.fever{background:#d4ab4e;}
.fs-pill{padding:6px 12px;border-radius:999px;border:1px solid var(--ka-border,#2c2c28);background:rgba(20,20,19,0.86);color:#f4f4f1;font-size:12px;font-weight:700;cursor:pointer;pointer-events:auto;}
[data-theme='day'] .fs-pill{background:rgba(255,255,255,0.94);color:#141413;border-color:#dcdcd6;}
.fs-prog-track{position:relative;width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.14);overflow:hidden;}
[data-theme='day'] .fs-prog-track{background:rgba(20,20,19,0.12);}
.fs-prog-fill{height:100%;background:#b92b27;width:100%;transform:scaleX(0);transform-origin:left center;will-change:transform;}
.fs-dash{position:absolute;inset:0;display:flex;flex-direction:column;padding:clamp(14px,2.5vw,28px);gap:14px;background:linear-gradient(180deg,rgba(18,18,17,0.72),rgba(18,18,17,0.9));overflow-y:auto;pointer-events:auto;}
[data-theme='day'] .fs-dash{background:linear-gradient(180deg,rgba(245,245,242,0.78),rgba(245,245,242,0.94));color:#141413;}
.fs-dash-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;flex-shrink:0;}
.fs-title{margin:0;font-size:clamp(26px,4vw,38px);font-weight:900;letter-spacing:-0.03em;}
.fs-kicker{font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#e05a55;font-weight:700;}
[data-theme='day'] .fs-kicker{color:#9f221f;}
.fs-tabs{display:flex;gap:8px;flex-wrap:wrap;}
.fs-tab{padding:8px 14px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:700;cursor:pointer;}
.fs-tab.active{background:#b92b27;border-color:#b92b27;color:#fff;}
.fs-coin-pill{padding:6px 12px;border-radius:999px;border:1px solid #d4ab4e;background:rgba(28,25,18,0.92);color:#e8cb80;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums;}
[data-theme='day'] .fs-coin-pill{background:#fff8e6;color:#8a5a10;border-color:#c89836;}
.fs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:10px;flex:1 0 auto;align-content:start;}
.fs-endless-row{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:14px 18px;border-radius:10px;border:1px solid var(--ka-border,#2c2c28);background:rgba(26,26,24,0.96);border-left:3px solid #b92b27;}
[data-theme='day'] .fs-endless-row{background:#fff;border-color:#dcdcd6;border-left-color:#b92b27;}
.fs-endless-row .fs-btn{min-width:170px;}
.fs-card{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:10px;border:1px solid var(--ka-border,#2c2c28);background:rgba(26,26,24,0.94);color:inherit;text-align:left;}
[data-theme='day'] .fs-card{background:#fff;border-color:#dcdcd6;}
.fs-card-title{font-size:13px;font-weight:800;}
.fs-card-meta{font-size:11px;color:var(--ka-ink-muted,#b5b5ae);}
.fs-blade-preview{height:84px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(18,18,17,0.65);}
[data-theme='day'] .fs-blade-preview{background:#ecece8;}
.fs-blade-preview img{max-height:76px;max-width:76px;object-fit:contain;}
.fs-btn{padding:9px 14px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:800;cursor:pointer;}
.fs-btn-primary{background:#b92b27;border-color:#b92b27;color:#fff;}
.fs-btn-primary:hover{background:#9f221f;}
.fs-btn:disabled{opacity:0.45;cursor:not-allowed;}
.fs-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(12,12,11,0.72);pointer-events:auto;}
[data-theme='day'] .fs-overlay{background:rgba(245,245,242,0.78);}
.fs-modal{width:min(360px,100%);display:flex;flex-direction:column;gap:12px;padding:22px;border-radius:14px;border:1px solid var(--ka-border,#2c2c28);background:#1a1a18;color:#f4f4f1;text-align:center;}
[data-theme='day'] .fs-modal{background:#fff;color:#141413;border-color:#dcdcd6;}
.fs-modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px solid var(--ka-border,#2c2c28);border-bottom:1px solid var(--ka-border,#2c2c28);padding:10px 0;}
.fs-modal-actions{display:flex;flex-direction:column;gap:8px;}
.fs-hint-toast{align-self:center;padding:5px 12px;border-radius:999px;background:rgba(26,26,24,0.88);border:1px solid #d4ab4e;color:#e8cb80;font-size:11px;font-weight:700;letter-spacing:0.06em;}
@media (max-width:640px){.fs-dash{justify-content:flex-start;}.fs-grid{grid-template-columns:repeat(auto-fill,minmax(145px,1fr));flex:0 0 auto;}}
`;
	document.head.appendChild(style);
}

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className?: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function blurOnClick(btn: HTMLButtonElement, fn: () => void): void {
	btn.addEventListener('click', (e) => {
		e.stopPropagation();
		btn.blur();
		fn();
	});
}

export class FlipSliceUi {
	public readonly root: HTMLDivElement;
	private readonly cb: FlipSliceUiCallbacks;
	private readonly sprites: BakedFlipSliceSprites;
	private readonly hud: HTMLDivElement;
	private readonly scoreVal: HTMLSpanElement;
	private readonly comboVal: HTMLSpanElement;
	private readonly multVal: HTMLSpanElement;
	private readonly coinsVal: HTMLSpanElement;
	private readonly feverFill: HTMLDivElement;
	private readonly feverLbl: HTMLSpanElement;
	private readonly progFill: HTMLDivElement;
	private readonly armorHint: HTMLDivElement;
	private readonly dash: HTMLDivElement;
	private readonly dashCoins: HTMLSpanElement;
	private readonly dashBody: HTMLDivElement;
	private readonly stagesTabBtn: HTMLButtonElement;
	private readonly armoryTabBtn: HTMLButtonElement;
	private readonly overlay: HTMLDivElement;
	private readonly modalTitle: HTMLHeadingElement;
	private readonly modalSub: HTMLParagraphElement;
	private readonly modalGrid: HTMLDivElement;
	private readonly modalActions: HTMLDivElement;
	private activeTab: 'stages' | 'armory' = 'stages';
	private lastKey = '';
	private lastDashKey = '';
	private lastMode: FlipSliceMode = 'campaign';
	private lastScoreText = '';
	private lastComboText = '';
	private lastMultText = '';
	private lastCoinsText = '';
	private lastFeverPct = -1;
	private lastFeverActive = false;
	private lastFeverLbl = '';
	private lastProgPct = -1;
	private lastArmorHint = false;

	constructor(cb: FlipSliceUiCallbacks, sprites: BakedFlipSliceSprites) {
		this.cb = cb;
		this.sprites = sprites;
		injectStyles();

		this.root = el('div', 'fs-root');
		this.hud = el('div', 'fs-hud fs-hidden');
		this.hud.dataset.testid = 'fs-hud';

		const top = el('div', 'fs-top');
		const stats = el('div', 'fs-stats');
		const makeStat = (label: string, testId: string): HTMLSpanElement => {
			const box = el('div', 'fs-stat');
			box.appendChild(el('span', 'fs-lbl', label));
			const val = el('span', 'fs-val', '0');
			val.dataset.testid = testId;
			box.appendChild(val);
			stats.appendChild(box);
			return val;
		};
		this.scoreVal = makeStat('Score', 'fs-hud-score');
		this.comboVal = makeStat('Combo', 'fs-hud-combo');
		this.multVal = makeStat('Mult', 'fs-hud-mult');
		this.coinsVal = makeStat('Coins', 'fs-hud-coins');

		const feverWrap = el('div', 'fs-fever-wrap');
		this.feverLbl = el('span', 'fs-lbl', 'FEVER');
		const feverBar = el('div', 'fs-bar');
		this.feverFill = el('div', 'fs-bar-fill');
		feverBar.appendChild(this.feverFill);
		feverWrap.append(this.feverLbl, feverBar);

		const pauseBtn = el('button', 'fs-pill', 'Pause');
		pauseBtn.type = 'button';
		pauseBtn.dataset.testid = 'fs-pause-btn';
		blurOnClick(pauseBtn, () => this.cb.onPause());
		top.append(stats, feverWrap, pauseBtn);

		this.armorHint = el('div', 'fs-hint-toast fs-hidden', 'SPIN FAST OR USE CLEAVER');
		const progTrack = el('div', 'fs-prog-track');
		this.progFill = el('div', 'fs-prog-fill');
		progTrack.appendChild(this.progFill);
		this.hud.append(top, this.armorHint, progTrack);

		this.dash = el('div', 'fs-dash');
		this.dash.dataset.testid = 'fs-menu';
		const head = el('div', 'fs-dash-head');
		const titleBox = el('div');
		titleBox.append(
			el('div', 'fs-kicker', 'Angular Blade Arcade'),
			el('h1', 'fs-title', 'Flip Slice')
		);
		const headRight = el('div', 'fs-tabs');
		this.dashCoins = el('span', 'fs-coin-pill', '0 COINS');
		this.dashCoins.dataset.testid = 'fs-menu-coins';
		this.stagesTabBtn = el('button', 'fs-tab active', 'Campaign & Endless');
		this.stagesTabBtn.type = 'button';
		this.stagesTabBtn.dataset.testid = 'fs-tab-stages';
		blurOnClick(this.stagesTabBtn, () => {
			this.activeTab = 'stages';
			this.lastDashKey = '';
		});
		this.armoryTabBtn = el('button', 'fs-tab', 'Blade Armory (6)');
		this.armoryTabBtn.type = 'button';
		this.armoryTabBtn.dataset.testid = 'fs-tab-armory';
		blurOnClick(this.armoryTabBtn, () => {
			this.activeTab = 'armory';
			this.lastDashKey = '';
		});
		headRight.append(this.dashCoins, this.stagesTabBtn, this.armoryTabBtn);
		head.append(titleBox, headRight);
		this.dashBody = el('div', 'fs-grid');
		this.dash.append(head, this.dashBody);

		this.overlay = el('div', 'fs-overlay fs-hidden');
		this.overlay.dataset.testid = 'fs-overlay';
		const modal = el('div', 'fs-modal');
		this.modalTitle = el('h2', 'fs-title');
		this.modalSub = el('p', 'fs-card-meta');
		this.modalGrid = el('div', 'fs-modal-grid');
		this.modalActions = el('div', 'fs-modal-actions');
		modal.append(this.modalTitle, this.modalSub, this.modalGrid, this.modalActions);
		this.overlay.appendChild(modal);

		this.root.append(this.hud, this.dash, this.overlay);
	}

	public update(snap: FlipSliceHudSnapshot, uiState: FlipSliceUiState): void {
		this.lastMode = snap.mode;
		const showDash = snap.phase === 'menu';
		const showHud = snap.phase === 'playing' || snap.phase === 'finish_slowmo';
		const showOverlay =
			snap.phase === 'paused' || snap.phase === 'stage_clear' || snap.phase === 'shattered';

		this.dash.classList.toggle('fs-hidden', !showDash);
		this.hud.classList.toggle('fs-hidden', !showHud);
		this.overlay.classList.toggle('fs-hidden', !showOverlay);

		if (showDash) {
			const dashKey = `${this.activeTab}|${uiState.coins}|${uiState.highestStage}|${uiState.bestScore}|${uiState.equippedBlade}|${uiState.unlockedBlades.join(',')}|${uiState.shakeEnabled}`;
			if (dashKey !== this.lastDashKey) {
				this.lastDashKey = dashKey;
				this.renderDashboard(uiState);
			}
			return;
		}

		if (showHud) {
			const scoreText = formatFlipSliceScore(snap.score);
			if (scoreText !== this.lastScoreText) {
				this.lastScoreText = scoreText;
				this.scoreVal.textContent = scoreText;
			}
			const comboText = `×${snap.combo}`;
			if (comboText !== this.lastComboText) {
				this.lastComboText = comboText;
				this.comboVal.textContent = comboText;
			}
			const multText = `×${snap.gateMultiplier * snap.finishMultiplier}`;
			if (multText !== this.lastMultText) {
				this.lastMultText = multText;
				this.multVal.textContent = multText;
			}
			const coinsText = `${snap.coinsRun}`;
			if (coinsText !== this.lastCoinsText) {
				this.lastCoinsText = coinsText;
				this.coinsVal.textContent = coinsText;
			}
			const pct = snap.feverActive ? 100 : Math.round(snap.feverCharge * 100);
			if (pct !== this.lastFeverPct) {
				this.lastFeverPct = pct;
				this.feverFill.style.transform = `scaleX(${pct / 100})`;
			}
			if (snap.feverActive !== this.lastFeverActive) {
				this.lastFeverActive = snap.feverActive;
				this.feverFill.classList.toggle('fever', snap.feverActive);
			}
			const feverLbl = snap.feverActive
				? `FEVER ${snap.feverRemaining.toFixed(1)}s`
				: `FEVER ${pct}%`;
			if (feverLbl !== this.lastFeverLbl) {
				this.lastFeverLbl = feverLbl;
				this.feverLbl.textContent = feverLbl;
			}
			if (snap.progressPct !== this.lastProgPct) {
				this.lastProgPct = snap.progressPct;
				this.progFill.style.transform = `scaleX(${snap.progressPct / 100})`;
			}
			if (snap.armorHintVisible !== this.lastArmorHint) {
				this.lastArmorHint = snap.armorHintVisible;
				this.armorHint.classList.toggle('fs-hidden', !snap.armorHintVisible);
			}
		}

		if (showOverlay) {
			const key = `${snap.phase}|${snap.score}|${snap.rank}|${snap.finishMultiplier}|${snap.coinsRun}|${snap.stageIndex}|${uiState.shakeEnabled}`;
			if (key !== this.lastKey) {
				this.lastKey = key;
				this.renderOverlay(snap, uiState);
			}
		}
	}

	private renderDashboard(uiState: FlipSliceUiState): void {
		this.dashCoins.textContent = `${uiState.coins.toLocaleString('en-US')} COINS`;
		this.stagesTabBtn.classList.toggle('active', this.activeTab === 'stages');
		this.armoryTabBtn.classList.toggle('active', this.activeTab === 'armory');
		this.dashBody.replaceChildren();

		if (this.activeTab === 'stages') {
			const endlessCard = el('div', 'fs-endless-row');
			const info = el('div');
			info.append(
				el('div', 'fs-kicker', 'Endless Mode'),
				el('div', 'fs-card-title', 'Endless Slice Gauntlet'),
				el(
					'div',
					'fs-card-meta',
					`Best ${formatFlipSliceScore(uiState.bestScore)} pts · Seeded escalating corridors`
				)
			);
			const endBtn = el('button', 'fs-btn fs-btn-primary', 'PLAY ENDLESS');
			endBtn.type = 'button';
			endBtn.dataset.testid = 'fs-play-endless';
			blurOnClick(endBtn, () => this.cb.onStartEndless());
			endlessCard.append(info, endBtn);
			this.dashBody.appendChild(endlessCard);

			for (let i = 0; i < FLIP_SLICE_CAMPAIGN_STAGES.length; i += 1) {
				const st = FLIP_SLICE_CAMPAIGN_STAGES[i];
				const unlocked = i <= uiState.highestStage;
				const card = el('div', 'fs-card');
				card.append(
					el('div', 'fs-kicker', `${st.biome.toUpperCase()} BIOME`),
					el('div', 'fs-card-title', st.title),
					el('div', 'fs-card-meta', `${st.targets.length} targets · Bonus Tower`)
				);
				const btn = el(
					'button',
					i === 0 || i === uiState.highestStage ? 'fs-btn fs-btn-primary' : 'fs-btn',
					unlocked ? 'PLAY' : 'LOCKED'
				);
				btn.type = 'button';
				btn.disabled = !unlocked;
				btn.dataset.testid = `fs-stage-${i}`;
				blurOnClick(btn, () => this.cb.onStartCampaign(i));
				card.appendChild(btn);
				this.dashBody.appendChild(card);
			}
			return;
		}

		for (let i = 0; i < BLADE_ORDER.length; i += 1) {
			const id = BLADE_ORDER[i];
			const spec = BLADE_PROFILES[id];
			const owned = uiState.unlockedBlades.includes(id);
			const equipped = uiState.equippedBlade === id;
			const card = el('div', 'fs-card');
			const preview = el('div', 'fs-blade-preview');
			const bitmap = this.sprites.bitmaps[spec.sprite as keyof typeof this.sprites.bitmaps];
			const img = document.createElement('img');
			img.alt = spec.name;
			if (bitmap && bitmap.width > 0) img.src = bitmap.toDataURL();
			preview.appendChild(img);
			card.append(
				preview,
				el('div', 'fs-card-title', spec.name),
				el('div', 'fs-card-meta', spec.passiveLabel)
			);
			const btn = el(
				'button',
				equipped
					? 'fs-btn'
					: owned || uiState.coins >= spec.costCoins
						? 'fs-btn fs-btn-primary'
						: 'fs-btn',
				equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `${spec.costCoins} COINS`
			);
			btn.type = 'button';
			btn.disabled = equipped || (!owned && uiState.coins < spec.costCoins);
			btn.dataset.testid = `fs-blade-${id}`;
			blurOnClick(btn, () => {
				if (owned) this.cb.onEquipBlade(id);
				else this.cb.onBuyBlade(id);
			});
			card.appendChild(btn);
			this.dashBody.appendChild(card);
		}
	}

	private renderOverlay(snap: FlipSliceHudSnapshot, uiState: FlipSliceUiState): void {
		this.modalGrid.replaceChildren();
		this.modalActions.replaceChildren();
		const addStat = (label: string, val: string): void => {
			const box = el('div', 'fs-stat');
			box.append(el('span', 'fs-lbl', label), el('span', 'fs-val', val));
			this.modalGrid.appendChild(box);
		};
		const addBtn = (label: string, primary: boolean, testId: string, fn: () => void): void => {
			const b = el('button', primary ? 'fs-btn fs-btn-primary' : 'fs-btn', label);
			b.type = 'button';
			b.dataset.testid = testId;
			blurOnClick(b, fn);
			this.modalActions.appendChild(b);
		};

		if (snap.phase === 'paused') {
			this.modalTitle.textContent = 'Paused';
			this.modalSub.textContent = snap.stageTitle;
			addStat('Score', formatFlipSliceScore(snap.score));
			addStat('Slices', `${snap.slicesCount}/${snap.totalTargets}`);
			addBtn('Resume', true, 'fs-resume-btn', () => this.cb.onResume());
			addBtn(`Screen Shake: ${uiState.shakeEnabled ? 'ON' : 'OFF'}`, false, 'fs-shake-btn', () =>
				this.cb.onToggleShake()
			);
			addBtn('Restart [R]', false, 'fs-retry-btn', () => this.cb.onRetry());
			addBtn('Dashboard', false, 'fs-menu-btn', () => this.cb.onReturnMenu());
			return;
		}

		if (snap.phase === 'shattered') {
			this.modalTitle.textContent = 'Blade Shattered';
			this.modalSub.textContent =
				snap.failReason === 'pit' ? 'Missed the landing pad.' : 'Struck a hazard beam.';
			addStat('Score', formatFlipSliceScore(snap.score));
			addStat('Progress', `${snap.progressPct}%`);
			addBtn('Instant Retry [R]', true, 'fs-retry-btn', () => this.cb.onRetry());
			addBtn('Dashboard', false, 'fs-menu-btn', () => this.cb.onReturnMenu());
			return;
		}

		this.modalTitle.textContent =
			this.lastMode === 'endless' ? `Run Complete · ${snap.rank}` : `Stage Clear · ${snap.rank}`;
		this.modalSub.textContent = `Hit ×${snap.finishMultiplier} Bonus Tower`;
		addStat('Final Score', formatFlipSliceScore(snap.score));
		addStat('Coins Earned', `+${snap.coinsRun}`);
		if (this.lastMode === 'endless' || snap.stageIndex + 1 < FLIP_SLICE_CAMPAIGN_STAGES.length) {
			addBtn(
				this.lastMode === 'endless' ? 'Next Endless Run' : 'Next Stage',
				true,
				'fs-next-btn',
				() => this.cb.onNextStage()
			);
		}
		addBtn('Replay [R]', false, 'fs-retry-btn', () => this.cb.onRetry());
		addBtn('Dashboard', false, 'fs-menu-btn', () => this.cb.onReturnMenu());
	}

	public destroy(): void {
		this.root.remove();
	}
}
