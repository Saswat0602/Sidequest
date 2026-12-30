import { TORQUE_CAMPAIGN_STAGES } from '#lib/games/torque-trials/game/stages.js';
import { formatTorqueTime } from '#lib/games/torque-trials/game/rules.js';
import { VEHICLE_ORDER, VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';
import type {
	TorqueHudSnapshot,
	TorqueMode,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

export interface TorqueUiCallbacks {
	readonly onStartCampaign: (stageIndex: number) => void;
	readonly onStartEndless: () => void;
	readonly onSelectVehicle: (id: VehicleId) => void;
	readonly onPedalChange: (pedal: 'gas' | 'brake', pressed: boolean) => void;
	readonly onToggleShake: () => void;
	readonly onPause: () => void;
	readonly onResume: () => void;
	readonly onRespawnCheckpoint: () => void;
	readonly onRetry: () => void;
	readonly onNextStage: () => void;
	readonly onReturnMenu: () => void;
}

export interface TorqueStageBest {
	readonly bestTimeSec: number;
	readonly stars: number;
}

export interface TorqueUiState {
	readonly totalStars: number;
	readonly bestEndlessMeters: number;
	readonly selectedVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly stageRecords: Readonly<Record<string, TorqueStageBest>>;
	readonly shakeEnabled: boolean;
}

const STYLE_ID = 'torque-trials-styles';

function injectStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = `
.tt-root{position:absolute;inset:0;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;color:var(--ka-ink,#f4f4f1);}
.tt-hidden{display:none !important;}
.tt-hud{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(10px,2vw,18px);pointer-events:none;}
.tt-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.tt-stats{display:flex;gap:16px;align-items:baseline;flex-wrap:wrap;}
.tt-stat{display:flex;flex-direction:column;line-height:1.1;}
.tt-lbl{font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:var(--ka-ink-muted,#b5b5ae);}
.tt-val{font-size:clamp(18px,3vw,26px);font-weight:800;font-variant-numeric:tabular-nums;}
.tt-pill{padding:6px 12px;border-radius:999px;border:1px solid var(--ka-border,#2c2c28);background:rgba(20,20,19,0.86);color:#f4f4f1;font-size:12px;font-weight:700;cursor:pointer;pointer-events:auto;}
[data-theme='day'] .tt-pill{background:rgba(255,255,255,0.94);color:#141413;border-color:#dcdcd6;}
.tt-bottom{display:flex;flex-direction:column;gap:10px;width:100%;}
.tt-pedals{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;pointer-events:none;}
.tt-pedal{width:clamp(84px,16vw,118px);height:clamp(74px,13vw,98px);border-radius:14px;border:1px solid var(--ka-border,#2c2c28);background:rgba(20,20,19,0.82);color:#f4f4f1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:800;letter-spacing:0.08em;cursor:pointer;pointer-events:auto;touch-action:none;}
[data-theme='day'] .tt-pedal{background:rgba(255,255,255,0.9);color:#141413;border-color:#dcdcd6;}
.tt-pedal[data-pressed='true']{background:#a95826;border-color:#db8c5a;color:#fff;}
.tt-pedal img{width:34px;height:34px;object-fit:contain;pointer-events:none;}
.tt-prog-track{width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.14);overflow:hidden;}
[data-theme='day'] .tt-prog-track{background:rgba(20,20,19,0.12);}
.tt-prog-fill{height:100%;background:#a95826;width:100%;transform:scaleX(0);transform-origin:left center;will-change:transform;}
.tt-dash{position:absolute;inset:0;display:flex;flex-direction:column;padding:clamp(14px,2.5vw,28px);gap:14px;background:linear-gradient(180deg,rgba(18,18,17,0.74),rgba(18,18,17,0.92));overflow-y:auto;pointer-events:auto;}
[data-theme='day'] .tt-dash{background:linear-gradient(180deg,rgba(245,245,242,0.8),rgba(245,245,242,0.95));color:#141413;}
.tt-dash-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;flex-shrink:0;}
.tt-title{margin:0;font-size:clamp(26px,4vw,38px);font-weight:900;letter-spacing:-0.03em;}
.tt-kicker{font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#db8c5a;font-weight:700;}
[data-theme='day'] .tt-kicker{color:#8a4419;}
.tt-tabs{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}
.tt-tab{padding:8px 14px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:700;cursor:pointer;}
.tt-tab.active{background:#a95826;border-color:#a95826;color:#fff;}
.tt-star-pill{padding:6px 12px;border-radius:999px;border:1px solid #d4ab4e;background:rgba(28,25,18,0.92);color:#e8cb80;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums;}
[data-theme='day'] .tt-star-pill{background:#fff8e6;color:#8a5a10;border-color:#c89836;}
.tt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:10px;flex:1 0 auto;align-content:start;}
.tt-endless-row{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:14px 18px;border-radius:10px;border:1px solid var(--ka-border,#2c2c28);background:rgba(26,26,24,0.96);border-left:3px solid #a95826;}
[data-theme='day'] .tt-endless-row{background:#fff;border-color:#dcdcd6;border-left-color:#a95826;}
.tt-endless-row .tt-btn{min-width:170px;}
.tt-card{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:10px;border:1px solid var(--ka-border,#2c2c28);background:rgba(26,26,24,0.94);color:inherit;text-align:left;height:100%;}
.tt-card .tt-btn{margin-top:auto;}
[data-theme='day'] .tt-card{background:#fff;border-color:#dcdcd6;}
.tt-card-title{font-size:13px;font-weight:800;}
.tt-card-meta{font-size:11px;color:var(--ka-ink-muted,#b5b5ae);}
.tt-rig-preview{height:84px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(18,18,17,0.65);}
[data-theme='day'] .tt-rig-preview{background:#ecece8;}
.tt-rig-preview img{max-height:72px;max-width:140px;object-fit:contain;}
.tt-btn{padding:9px 14px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:800;cursor:pointer;}
.tt-btn-primary{background:#a95826;border-color:#a95826;color:#fff;}
.tt-btn-primary:hover{background:#8a461c;}
.tt-btn:disabled{opacity:0.45;cursor:not-allowed;}
.tt-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(12,12,11,0.72);pointer-events:auto;}
[data-theme='day'] .tt-overlay{background:rgba(245,245,242,0.78);}
.tt-modal{width:min(360px,100%);display:flex;flex-direction:column;gap:12px;padding:22px;border-radius:14px;border:1px solid var(--ka-border,#2c2c28);background:#1a1a18;color:#f4f4f1;text-align:center;}
[data-theme='day'] .tt-modal{background:#fff;color:#141413;border-color:#dcdcd6;}
.tt-modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px solid var(--ka-border,#2c2c28);border-bottom:1px solid var(--ka-border,#2c2c28);padding:10px 0;}
.tt-modal-actions{display:flex;flex-direction:column;gap:8px;}
@media (max-width:640px){.tt-dash{justify-content:flex-start;}.tt-grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));flex:0 0 auto;}}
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

export class TorqueUi {
	public readonly root: HTMLDivElement;
	private readonly cb: TorqueUiCallbacks;
	private readonly sprites: BakedTorqueSprites;
	private readonly hud: HTMLDivElement;
	private readonly timeVal: HTMLSpanElement;
	private readonly speedVal: HTMLSpanElement;
	private readonly flipsVal: HTMLSpanElement;
	private readonly distVal: HTMLSpanElement;
	private readonly progFill: HTMLDivElement;
	private readonly brakePedal: HTMLButtonElement;
	private readonly gasPedal: HTMLButtonElement;
	private readonly dash: HTMLDivElement;
	private readonly dashStars: HTMLSpanElement;
	private readonly dashBody: HTMLDivElement;
	private readonly stagesTabBtn: HTMLButtonElement;
	private readonly garageTabBtn: HTMLButtonElement;
	private readonly overlay: HTMLDivElement;
	private readonly modalTitle: HTMLHeadingElement;
	private readonly modalSub: HTMLParagraphElement;
	private readonly modalGrid: HTMLDivElement;
	private readonly modalActions: HTMLDivElement;
	private activeTab: 'stages' | 'garage' = 'stages';
	private lastKey = '';
	private lastDashKey = '';
	private lastMode: TorqueMode = 'campaign';
	private lastTimeText = '';
	private lastSpeedText = '';
	private lastFlipsText = '';
	private lastDistText = '';
	private lastProgPct = -1;
	private brakePointerId: number | null = null;
	private gasPointerId: number | null = null;

	constructor(cb: TorqueUiCallbacks, sprites: BakedTorqueSprites) {
		this.cb = cb;
		this.sprites = sprites;
		injectStyles();

		this.root = el('div', 'tt-root');
		this.hud = el('div', 'tt-hud tt-hidden');
		this.hud.dataset.testid = 'tt-hud';

		const top = el('div', 'tt-top');
		const stats = el('div', 'tt-stats');
		const mkStat = (lbl: string, id: string): HTMLSpanElement => {
			const box = el('div', 'tt-stat');
			box.appendChild(el('span', 'tt-lbl', lbl));
			const v = el('span', 'tt-val', '0');
			v.dataset.testid = id;
			box.appendChild(v);
			stats.appendChild(box);
			return v;
		};
		this.timeVal = mkStat('Time', 'tt-hud-time');
		this.speedVal = mkStat('Speed', 'tt-hud-speed');
		this.flipsVal = mkStat('Flips', 'tt-hud-flips');
		this.distVal = mkStat('Progress', 'tt-hud-progress');

		const pauseBtn = el('button', 'tt-pill', 'Pause');
		pauseBtn.type = 'button';
		pauseBtn.dataset.testid = 'tt-pause-btn';
		blurOnClick(pauseBtn, () => this.cb.onPause());
		top.append(stats, pauseBtn);

		const bottom = el('div', 'tt-bottom');
		const pedals = el('div', 'tt-pedals');
		this.brakePedal = this.makePedal('brake', 'BRAKE', 'ui_pedal_brake', 'tt-pedal-brake');
		this.gasPedal = this.makePedal('gas', 'GAS', 'ui_pedal_gas', 'tt-pedal-gas');
		pedals.append(this.brakePedal, this.gasPedal);

		const progTrack = el('div', 'tt-prog-track');
		this.progFill = el('div', 'tt-prog-fill');
		progTrack.appendChild(this.progFill);
		bottom.append(pedals, progTrack);
		this.hud.append(top, bottom);

		this.dash = el('div', 'tt-dash');
		this.dash.dataset.testid = 'tt-menu';
		const head = el('div', 'tt-dash-head');
		const titleBox = el('div');
		titleBox.append(
			el('div', 'tt-kicker', '2D Suspension Trials'),
			el('h1', 'tt-title', 'Torque Trials')
		);
		const headRight = el('div', 'tt-tabs');
		this.dashStars = el('span', 'tt-star-pill', '★ 0 / 36');
		this.dashStars.dataset.testid = 'tt-menu-stars';
		this.stagesTabBtn = el('button', 'tt-tab active', 'Stages (12)');
		this.stagesTabBtn.type = 'button';
		this.stagesTabBtn.dataset.testid = 'tt-tab-stages';
		blurOnClick(this.stagesTabBtn, () => {
			this.activeTab = 'stages';
			this.lastDashKey = '';
		});
		this.garageTabBtn = el('button', 'tt-tab', 'Garage (4)');
		this.garageTabBtn.type = 'button';
		this.garageTabBtn.dataset.testid = 'tt-tab-garage';
		blurOnClick(this.garageTabBtn, () => {
			this.activeTab = 'garage';
			this.lastDashKey = '';
		});
		headRight.append(this.dashStars, this.stagesTabBtn, this.garageTabBtn);
		head.append(titleBox, headRight);
		this.dashBody = el('div', 'tt-grid');
		this.dash.append(head, this.dashBody);

		this.overlay = el('div', 'tt-overlay tt-hidden');
		this.overlay.dataset.testid = 'tt-overlay';
		const modal = el('div', 'tt-modal');
		this.modalTitle = el('h2', 'tt-title');
		this.modalSub = el('p', 'tt-card-meta');
		this.modalGrid = el('div', 'tt-modal-grid');
		this.modalActions = el('div', 'tt-modal-actions');
		modal.append(this.modalTitle, this.modalSub, this.modalGrid, this.modalActions);
		this.overlay.appendChild(modal);

		this.root.append(this.hud, this.dash, this.overlay);
	}

	private makePedal(
		kind: 'gas' | 'brake',
		label: string,
		iconKey: TorqueSpriteKey,
		testId: string
	): HTMLButtonElement {
		const btn = el('button', 'tt-pedal');
		btn.type = 'button';
		btn.dataset.testid = testId;
		btn.dataset.pressed = 'false';
		const img = document.createElement('img');
		img.alt = label;
		const bm = this.sprites.bitmaps[iconKey];
		if (bm && bm.width > 0) img.src = bm.toDataURL();
		btn.append(img, el('span', undefined, label));

		btn.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			e.stopPropagation();
			btn.setPointerCapture?.(e.pointerId);
			if (kind === 'brake') this.brakePointerId = e.pointerId;
			else this.gasPointerId = e.pointerId;
			btn.dataset.pressed = 'true';
			this.cb.onPedalChange(kind, true);
		});
		const release = (e: PointerEvent) => {
			if (kind === 'brake' && this.brakePointerId === e.pointerId) {
				this.brakePointerId = null;
				btn.dataset.pressed = 'false';
				this.cb.onPedalChange('brake', false);
			} else if (kind === 'gas' && this.gasPointerId === e.pointerId) {
				this.gasPointerId = null;
				btn.dataset.pressed = 'false';
				this.cb.onPedalChange('gas', false);
			}
		};
		btn.addEventListener('pointerup', release);
		btn.addEventListener('pointercancel', release);
		return btn;
	}

	public clearPedalVisuals(): void {
		this.brakePointerId = null;
		this.gasPointerId = null;
		this.brakePedal.dataset.pressed = 'false';
		this.gasPedal.dataset.pressed = 'false';
	}

	public update(snap: TorqueHudSnapshot, uiState: TorqueUiState): void {
		this.lastMode = snap.mode;
		const showDash = snap.phase === 'menu';
		const showHud = snap.phase === 'playing';
		const showOverlay =
			snap.phase === 'paused' || snap.phase === 'crashed' || snap.phase === 'finished';

		this.dash.classList.toggle('tt-hidden', !showDash);
		this.hud.classList.toggle('tt-hidden', !showHud);
		this.overlay.classList.toggle('tt-hidden', !showOverlay);

		if (showDash) {
			const dk = `${this.activeTab}|${uiState.totalStars}|${uiState.bestEndlessMeters}|${uiState.selectedVehicleId}|${uiState.unlockedVehicles.join(',')}`;
			if (dk !== this.lastDashKey) {
				this.lastDashKey = dk;
				this.renderDashboard(uiState);
			}
			return;
		}

		if (showHud) {
			const timeText = formatTorqueTime(snap.elapsedSec);
			if (timeText !== this.lastTimeText) {
				this.lastTimeText = timeText;
				this.timeVal.textContent = timeText;
			}
			const speedText = `${snap.speedKmh} km/h`;
			if (speedText !== this.lastSpeedText) {
				this.lastSpeedText = speedText;
				this.speedVal.textContent = speedText;
			}
			const flipsText = `${snap.flipsLanded}`;
			if (flipsText !== this.lastFlipsText) {
				this.lastFlipsText = flipsText;
				this.flipsVal.textContent = flipsText;
			}
			const distText = snap.mode === 'endless' ? `${snap.meters}m` : `${snap.progressPct}%`;
			if (distText !== this.lastDistText) {
				this.lastDistText = distText;
				this.distVal.textContent = distText;
			}
			if (snap.progressPct !== this.lastProgPct) {
				this.lastProgPct = snap.progressPct;
				this.progFill.style.transform = `scaleX(${snap.progressPct / 100})`;
			}
		}

		if (showOverlay) {
			const ok = `${snap.phase}|${snap.stageIndex}|${snap.starsEarned}|${snap.flipsLanded}|${Math.round(snap.elapsedSec * 10)}|${uiState.shakeEnabled}`;
			if (ok !== this.lastKey) {
				this.lastKey = ok;
				this.renderOverlay(snap, uiState);
			}
		}
	}

	private renderDashboard(uiState: TorqueUiState): void {
		this.dashStars.textContent = `★ ${uiState.totalStars} / 36`;
		this.stagesTabBtn.classList.toggle('active', this.activeTab === 'stages');
		this.garageTabBtn.classList.toggle('active', this.activeTab === 'garage');
		this.dashBody.replaceChildren();

		if (this.activeTab === 'stages') {
			const endRow = el('div', 'tt-endless-row');
			const info = el('div');
			info.append(
				el('div', 'tt-kicker', 'Endless Canyon'),
				el('div', 'tt-card-title', 'Endless Suspension Trial'),
				el(
					'div',
					'tt-card-meta',
					`Best ${uiState.bestEndlessMeters}m · Bridges, seesaws, mud & ice`
				)
			);
			const endBtn = el('button', 'tt-btn tt-btn-primary', 'DRIVE ENDLESS');
			endBtn.type = 'button';
			endBtn.dataset.testid = 'tt-play-endless';
			blurOnClick(endBtn, () => this.cb.onStartEndless());
			endRow.append(info, endBtn);
			this.dashBody.appendChild(endRow);

			for (let i = 0; i < TORQUE_CAMPAIGN_STAGES.length; i += 1) {
				const st = TORQUE_CAMPAIGN_STAGES[i];
				const rec = uiState.stageRecords[st.stageId];
				const stars = rec?.stars ?? 0;
				const card = el('div', 'tt-card');
				card.append(
					el('div', 'tt-kicker', `${st.difficulty.toUpperCase()} · PAR ${st.parTimeSec}s`),
					el('div', 'tt-card-title', st.title),
					el(
						'div',
						'tt-card-meta',
						`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}${rec ? ` · Best ${formatTorqueTime(rec.bestTimeSec)}` : ''}`
					)
				);
				const btn = el('button', i === 0 ? 'tt-btn tt-btn-primary' : 'tt-btn', 'DRIVE');
				btn.type = 'button';
				btn.dataset.testid = `tt-stage-${i}`;
				blurOnClick(btn, () => this.cb.onStartCampaign(i));
				card.appendChild(btn);
				this.dashBody.appendChild(card);
			}
			return;
		}

		for (let i = 0; i < VEHICLE_ORDER.length; i += 1) {
			const id = VEHICLE_ORDER[i];
			const v = VEHICLE_PROFILES[id];
			const unlocked = uiState.unlockedVehicles.includes(id) || uiState.totalStars >= v.unlockStars;
			const selected = uiState.selectedVehicleId === id;
			const card = el('div', 'tt-card');
			const preview = el('div', 'tt-rig-preview');
			const bm = this.sprites.bitmaps[v.chassisSprite as TorqueSpriteKey];
			const img = document.createElement('img');
			img.alt = v.name;
			if (bm && bm.width > 0) img.src = bm.toDataURL();
			preview.appendChild(img);
			card.append(
				preview,
				el('div', 'tt-kicker', `${v.driveType} · ${v.unlockStars}★`),
				el('div', 'tt-card-title', v.name),
				el('div', 'tt-card-meta', v.desc)
			);
			const btn = el(
				'button',
				selected ? 'tt-btn' : unlocked ? 'tt-btn tt-btn-primary' : 'tt-btn',
				selected ? 'SELECTED' : unlocked ? 'SELECT RIG' : `LOCKED (${v.unlockStars}★)`
			);
			btn.type = 'button';
			btn.disabled = selected || !unlocked;
			btn.dataset.testid = `tt-rig-${id}`;
			blurOnClick(btn, () => this.cb.onSelectVehicle(id));
			card.appendChild(btn);
			this.dashBody.appendChild(card);
		}
	}

	private renderOverlay(snap: TorqueHudSnapshot, uiState: TorqueUiState): void {
		this.modalGrid.replaceChildren();
		this.modalActions.replaceChildren();
		const addStat = (l: string, v: string): void => {
			const box = el('div', 'tt-stat');
			box.append(el('span', 'tt-lbl', l), el('span', 'tt-val', v));
			this.modalGrid.appendChild(box);
		};
		const addBtn = (l: string, primary: boolean, id: string, fn: () => void): void => {
			const b = el('button', primary ? 'tt-btn tt-btn-primary' : 'tt-btn', l);
			b.type = 'button';
			b.dataset.testid = id;
			blurOnClick(b, fn);
			this.modalActions.appendChild(b);
		};

		if (snap.phase === 'paused') {
			this.modalTitle.textContent = 'Paused';
			this.modalSub.textContent = snap.stageTitle;
			addStat('Time', formatTorqueTime(snap.elapsedSec));
			addStat('Progress', snap.mode === 'endless' ? `${snap.meters}m` : `${snap.progressPct}%`);
			addBtn('Resume', true, 'tt-resume-btn', () => this.cb.onResume());
			addBtn(`Screen Shake: ${uiState.shakeEnabled ? 'ON' : 'OFF'}`, false, 'tt-shake-btn', () =>
				this.cb.onToggleShake()
			);
			addBtn('Restart [R]', false, 'tt-retry-btn', () => this.cb.onRetry());
			addBtn('Dashboard', false, 'tt-menu-btn', () => this.cb.onReturnMenu());
			return;
		}

		if (snap.phase === 'crashed') {
			this.modalTitle.textContent = 'Wrecked!';
			this.modalSub.textContent = 'Protect your helmet on steep landings.';
			addStat('Progress', snap.mode === 'endless' ? `${snap.meters}m` : `${snap.progressPct}%`);
			addStat('Flips', `${snap.flipsLanded}`);
			if (snap.usedCheckpoint) {
				addBtn('Checkpoint', true, 'tt-checkpoint-btn', () => this.cb.onRespawnCheckpoint());
			}
			addBtn('Instant Retry [R]', !snap.usedCheckpoint, 'tt-retry-btn', () => this.cb.onRetry());
			addBtn('Dashboard', false, 'tt-menu-btn', () => this.cb.onReturnMenu());
			return;
		}

		this.modalTitle.textContent = `${'★'.repeat(snap.starsEarned)}${'☆'.repeat(3 - snap.starsEarned)}`;
		this.modalSub.textContent =
			this.lastMode === 'endless'
				? `Endless Clear · ${snap.meters}m`
				: `Gold ${snap.goldTimeSec}s · Par ${snap.parTimeSec}s`;
		addStat('Time', formatTorqueTime(snap.elapsedSec));
		addStat('Flips', `${snap.flipsLanded}`);
		if (this.lastMode === 'campaign' && snap.stageIndex + 1 < TORQUE_CAMPAIGN_STAGES.length) {
			addBtn('Next Stage', true, 'tt-next-btn', () => this.cb.onNextStage());
		}
		addBtn('Retry [R]', false, 'tt-retry-btn', () => this.cb.onRetry());
		addBtn('Dashboard', false, 'tt-menu-btn', () => this.cb.onReturnMenu());
	}

	public destroy(): void {
		this.clearPedalVisuals();
		this.root.remove();
	}
}
