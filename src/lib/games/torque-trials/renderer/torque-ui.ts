import { TORQUE_PIXELS_PER_METER } from '#lib/games/torque-trials/game/constants.js';
import { formatTorqueTime } from '#lib/games/torque-trials/game/rules.js';
import { TORQUE_CAMPAIGN_STAGES } from '#lib/games/torque-trials/game/stages.js';
import { BIOME_PRESETS } from '#lib/games/torque-trials/game/terrain-gen.js';
import { VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';
import type { TuningPartId } from '#lib/games/torque-trials/game/tuning-parts.js';
import type {
	TorqueHudSnapshot,
	TorqueMode,
	TorquePowerupKind,
	TorqueTouchMode,
	TorqueUpgradeKey,
	TorqueVehicleUpgrades,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import type { TorquePaintId, TorqueSettings } from '#lib/games/torque-trials/progression/save.js';
import type { BakedTorqueSprites } from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';
import { renderTorqueGarage } from '#lib/games/torque-trials/renderer/torque-garage.js';
import { TorqueHudGauges } from '#lib/games/torque-trials/renderer/torque-hud-gauges.js';
import { renderTorqueSettingsPanel } from '#lib/games/torque-trials/renderer/torque-settings.js';

export interface TorqueUiCallbacks {
	readonly onStartCampaign: (stageIndex: number) => void;
	readonly onStartEndless: () => void;
	readonly onSelectVehicle: (id: VehicleId) => void;
	readonly onBuyVehicle: (id: VehicleId) => void;
	readonly onBuyUpgrade: (vehicleId: VehicleId, key: TorqueUpgradeKey) => void;
	readonly onBuyPart: (partId: TuningPartId) => void;
	readonly onTogglePart: (partId: TuningPartId) => void;
	readonly onBuyPaint: (paintId: TorquePaintId) => void;
	readonly onSelectPaint: (vehicleId: VehicleId, paintId: TorquePaintId) => void;
	readonly onPedalChange: (pedal: 'gas' | 'brake', pressed: boolean) => void;
	readonly onMusicVol: (vol: number) => void;
	readonly onSfxVol: (vol: number) => void;
	readonly onToggleShake: () => void;
	readonly onCycleTouchMode: () => void;
	readonly onToggleHaptics: () => void;
	readonly onToggleGhost: () => void;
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
	readonly coins: number;
	readonly gems: number;
	readonly totalStars: number;
	readonly bestEndlessMeters: number;
	readonly selectedVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly upgrades: Readonly<Record<VehicleId, TorqueVehicleUpgrades>>;
	readonly ownedParts: readonly TuningPartId[];
	readonly equippedParts: readonly TuningPartId[];
	readonly ownedPaints: readonly TorquePaintId[];
	readonly selectedPaints: Readonly<Partial<Record<VehicleId, TorquePaintId>>>;
	readonly stageRecords: Readonly<Record<string, TorqueStageBest>>;
	readonly settings: TorqueSettings;
	readonly shakeEnabled: boolean;
	readonly touchMode: TorqueTouchMode;
	readonly touchSeen: boolean;
	readonly purchaseStatus: string | null;
}

const STYLE_ID = 'torque-trials-styles';
const POWERUP_META: readonly [TorquePowerupKind, string, string][] = [
	['turbo', 'TURBO', '#e09b4a'],
	['magnet', 'MAGNET', '#db8c5a'],
	['shield', 'SHIELD', '#7caae0'],
	['eco_fuel', 'ECO', '#62b38a']
];

function blurClick(e: Event): void {
	if (e.currentTarget instanceof HTMLElement) e.currentTarget.blur();
}

function injectStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = `
.tt-root{position:absolute;inset:0;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;color:var(--ka-ink,#f4f4f1);user-select:none;}
.tt-hidden{display:none !important;}
.tt-hud{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(6px,1.4vw,14px);padding-bottom:max(8px,env(safe-area-inset-bottom));pointer-events:none;}
.tt-top{display:flex;flex-direction:column;gap:5px;width:100%;}
.tt-top-row{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;}
.tt-stats{display:flex;gap:clamp(8px,2vw,18px);align-items:center;justify-content:space-between;flex-wrap:nowrap;width:100%;min-width:0;}
.tt-stat{display:flex;flex-direction:column;line-height:1.05;white-space:nowrap;}
.tt-lbl{font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:var(--ka-ink-muted,#b5b5ae);}
.tt-val{font-size:clamp(13px,2.5vw,21px);font-weight:800;font-variant-numeric:tabular-nums;}
.tt-fuel-wrap{display:flex;flex-direction:column;gap:3px;min-width:clamp(74px,18vw,146px);flex:0 1 146px;}
.tt-fuel-head{display:flex;justify-content:space-between;font-size:10px;font-weight:800;letter-spacing:0.1em;}
.tt-fuel-bar{height:8px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;}
[data-theme='day'] .tt-fuel-bar{background:rgba(20,20,19,0.14);}
.tt-fuel-fill{height:100%;width:100%;background:#62b38a;transform-origin:left center;will-change:transform;}
.tt-fuel-wrap[data-tier='mid'] .tt-fuel-fill{background:#d4ab4e;}
.tt-fuel-wrap[data-low='true'] .tt-fuel-fill{background:#d44e49;}
.tt-fuel-wrap[data-low='true'] .tt-fuel-head{color:#e06863;animation:tt-pulse 0.7s infinite alternate;}
@keyframes tt-pulse{from{opacity:0.65}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.tt-fuel-wrap[data-low='true'] .tt-fuel-head{animation:none;}}
.tt-beacon{align-self:flex-end;padding:4px 10px;border-radius:999px;background:rgba(185,43,39,0.92);color:#fff;font-size:11px;font-weight:800;letter-spacing:0.06em;font-variant-numeric:tabular-nums;}
.tt-powerups{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;}
.tt-pup{display:flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:rgba(20,20,19,0.86);font-size:10px;font-weight:800;letter-spacing:0.08em;font-variant-numeric:tabular-nums;border:1px solid rgba(255,255,255,0.16);}
[data-theme='day'] .tt-pup{background:rgba(255,255,255,0.94);color:#141413;border-color:#dcdcd6;}
.tt-pill{padding:6px 12px;border-radius:999px;border:1px solid var(--ka-border,#2c2c28);background:rgba(20,20,19,0.86);color:#f4f4f1;font-size:12px;font-weight:700;cursor:pointer;pointer-events:auto;}
[data-theme='day'] .tt-pill{background:rgba(255,255,255,0.94);color:#141413;border-color:#dcdcd6;}
.tt-bottom{display:flex;flex-direction:column;gap:6px;width:100%;}
.tt-bottom-row{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;}
.tt-center-cluster{display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;}
.tt-pedals{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;width:100%;}
.tt-pedal{width:clamp(78px,21vw,112px);height:clamp(64px,13vw,90px);border-radius:12px;border:1px solid var(--ka-border,#2c2c28);background:rgba(20,20,19,0.82);color:#f4f4f1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:10px;font-weight:800;letter-spacing:0.06em;cursor:pointer;pointer-events:auto;touch-action:none;flex-shrink:0;}
@media (max-height:460px){.tt-pedal{width:88px;height:60px;}}
[data-theme='day'] .tt-pedal{background:rgba(255,255,255,0.92);color:#141413;border-color:#dcdcd6;}
.tt-pedal[data-pressed='true']{background:#a95826;border-color:#db8c5a;color:#fff;}
.tt-pedal img{width:32px;height:32px;object-fit:contain;pointer-events:none;}
.tt-key-hint{font-size:11px;color:var(--ka-ink-muted,#b5b5ae);text-align:center;letter-spacing:0.04em;}
.tt-prog-track{width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;}
[data-theme='day'] .tt-prog-track{background:rgba(20,20,19,0.14);}
.tt-prog-fill{height:100%;background:#a95826;width:100%;transform:scaleX(0);transform-origin:left center;will-change:transform;}
.tt-rpm-track{width:68px;height:4px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;margin-top:3px;}
[data-theme='day'] .tt-rpm-track{background:rgba(20,20,19,0.14);}
.tt-rpm-fill{height:100%;background:#db8c5a;width:100%;transform:scaleX(0);transform-origin:left center;will-change:transform;}
.tt-dash{position:absolute;inset:0;display:flex;flex-direction:column;padding:clamp(14px,2.5vw,26px);gap:14px;background:rgba(18,18,17,0.92);overflow-y:auto;pointer-events:auto;}
[data-theme='day'] .tt-dash{background:rgba(245,245,242,0.95);color:#141413;}
.tt-dash-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:1px solid var(--ka-border,#2c2c28);padding-bottom:12px;}
.tt-title{margin:0;font-size:clamp(24px,4vw,34px);font-weight:900;letter-spacing:-0.03em;}
.tt-kicker{font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#db8c5a;font-weight:700;}
[data-theme='day'] .tt-kicker{color:#8a4419;}
.tt-tabs{display:flex;gap:6px;flex-wrap:wrap;align-items:center;}
.tt-tab{padding:7px 12px;border-radius:8px;border:1px solid transparent;background:transparent;color:inherit;font-size:12px;font-weight:700;cursor:pointer;}
.tt-tab.active{background:#a95826;color:#fff;}
.tt-coin-pill{padding:5px 11px;border-radius:999px;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums;color:#e8cb80;border:1px solid rgba(212,171,78,0.5);}
[data-theme='day'] .tt-coin-pill{color:#8a5a10;border-color:#c89836;}
.tt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:10px;align-content:start;}
.tt-endless-row{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--ka-border,#2c2c28);border-left:3px solid #a95826;padding-left:14px;}
.tt-card{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:var(--ka-surface,#1a1a18);color:inherit;text-align:left;}
.tt-card .tt-btn{margin-top:auto;}
.tt-card-title{font-size:13px;font-weight:800;}
.tt-card-meta{font-size:11px;color:var(--ka-ink-muted,#b5b5ae);}
.tt-btn{padding:8px 14px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:800;cursor:pointer;}
.tt-btn-primary{background:#a95826;border-color:#a95826;color:#fff;}
.tt-btn:disabled{opacity:0.42;cursor:not-allowed;}
.tt-rig-strip{display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--ka-border,#2c2c28);padding-bottom:10px;}
.tt-rig-tab{display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:12px;font-weight:700;cursor:pointer;}
.tt-rig-tab.active{border-color:#a95826;background:rgba(169,88,38,0.16);}
.tt-rig-tab.locked{opacity:0.72;border-style:dashed;}
.tt-rig-tab img{height:22px;width:44px;object-fit:contain;pointer-events:none;}
.tt-garage-preview.locked img{filter:grayscale(0.7) brightness(0.8);}
.tt-unlock-box{display:flex;flex-direction:column;align-items:flex-end;gap:6px;}
.tt-card.locked{opacity:0.64;border-style:dashed;}
.tt-card.locked .tt-btn{opacity:0.55;}
.tt-active-rig{grid-column:1 / -1;font-size:12px;font-weight:700;color:var(--ka-ink-muted,#b5b5ae);padding:2px 0;}
.tt-unlock-banner{font-size:12px;font-weight:800;color:#62b38a;padding:4px 0;}
.tt-garage-head{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--ka-border,#2c2c28);}
.tt-garage-preview img{height:68px;max-width:155px;object-fit:contain;}
.tt-garage-meta{flex:1;min-width:210px;display:flex;flex-direction:column;gap:6px;}
.tt-stat-bars{display:grid;grid-template-columns:repeat(2,minmax(120px,1fr));gap:6px 16px;}
.tt-stat-row{display:grid;grid-template-columns:64px 1fr 26px;align-items:center;gap:6px;font-size:10px;font-weight:700;color:var(--ka-ink-muted,#b5b5ae);white-space:nowrap;}
.tt-stat-track{height:5px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;}
[data-theme='day'] .tt-stat-track{background:rgba(20,20,19,0.12);}
.tt-stat-fill{height:100%;width:100%;background:#62b38a;transform-origin:left center;}
.tt-upgrade-list{display:flex;flex-direction:column;}
.tt-upgrade-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 0;border-bottom:1px solid var(--ka-border,#2c2c28);}
.tt-upgrade-info{display:flex;flex-direction:column;gap:3px;}
.tt-pips{display:flex;gap:4px;margin-top:3px;}
.tt-pip{width:16px;height:4px;border-radius:2px;background:rgba(255,255,255,0.16);}
[data-theme='day'] .tt-pip{background:rgba(20,20,19,0.15);}
.tt-pip.on{background:#a95826;}
.tt-buy-btn{min-width:92px;}
.tt-purchase-status{font-size:12px;font-weight:700;color:#db8c5a;padding:6px 0;}
.tt-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(12,12,11,0.78);pointer-events:auto;}
[data-theme='day'] .tt-overlay{background:rgba(245,245,242,0.84);}
.tt-modal{width:min(390px,100%);display:flex;flex-direction:column;gap:10px;padding:20px;border-radius:12px;background:#1a1a18;color:#f4f4f1;border-top:3px solid #a95826;text-align:center;}
[data-theme='day'] .tt-modal{background:#fff;color:#141413;}
.tt-modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;border-top:1px solid var(--ka-border,#2c2c28);border-bottom:1px solid var(--ka-border,#2c2c28);padding:10px 0;}
.tt-breakdown{display:flex;flex-direction:column;gap:4px;font-size:12px;text-align:left;border-bottom:1px solid var(--ka-border,#2c2c28);padding-bottom:8px;}
.tt-breakdown-row{display:flex;justify-content:space-between;font-variant-numeric:tabular-nums;}
.tt-modal-actions{display:flex;flex-direction:column;gap:8px;}
.tt-gauges{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;}
.tt-rpm-dial{position:relative;width:50px;height:43px;flex-shrink:0;}
.tt-rpm-bg{width:50px;height:43px;display:block;}
.tt-rpm-needle{position:absolute;left:50%;top:68.3%;width:10px;height:22px;transform-origin:50% 80%;transform:translate(-50%,-80%) rotate(-90deg);pointer-events:none;will-change:transform;}
.tt-boost-wrap{display:flex;flex-direction:column;gap:2px;font-size:9px;font-weight:800;letter-spacing:0.1em;min-width:44px;}
.tt-boost-track{height:5px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;}
[data-theme='day'] .tt-boost-track{background:rgba(20,20,19,0.14);}
.tt-boost-fill{height:100%;width:100%;background:#e09b4a;transform-origin:left center;transform:scaleX(0);will-change:transform;}
.tt-gem-pill{color:#d8b4fe;border-color:rgba(192,132,252,0.45);font-variant-numeric:tabular-nums;}
[data-theme='day'] .tt-gem-pill{color:#6b21a8;border-color:#c084fc;}
.tt-subhead{font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:var(--ka-ink-muted,#b5b5ae);padding:14px 0 6px;border-bottom:1px solid var(--ka-border,#2c2c28);}
.tt-parts-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:8px;padding:10px 0;}
.tt-part-btn{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 6px;border-radius:8px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:11px;cursor:pointer;text-align:center;}
.tt-part-btn img{width:28px;height:28px;object-fit:contain;}
.tt-part-btn.owned{border-color:rgba(98,179,138,0.5);}
.tt-part-btn.equipped{border-color:#a95826;background:rgba(169,88,38,0.18);}
.tt-part-btn:disabled{opacity:0.45;cursor:not-allowed;}
.tt-paint-row{display:flex;flex-wrap:wrap;gap:8px;padding:10px 0 18px;}
.tt-paint-btn{display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;border:1px solid var(--ka-border,#2c2c28);background:transparent;color:inherit;font-size:11px;font-weight:700;cursor:pointer;}
.tt-paint-btn.active{border-color:#a95826;background:rgba(169,88,38,0.18);}
.tt-paint-btn:disabled{opacity:0.45;cursor:not-allowed;}
.tt-paint-dot{width:12px;height:12px;border-radius:50%;border:1px solid rgba(255,255,255,0.3);}
.tt-settings-list{display:flex;flex-direction:column;}
.tt-setting-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-bottom:1px solid var(--ka-border,#2c2c28);font-size:13px;font-weight:700;}
.tt-setting-row input[type='range']{width:min(180px,45%);accent-color:#a95826;}
`;
	document.head.appendChild(style);
}

export class TorqueUi {
	public readonly root: HTMLDivElement;
	private readonly cb: TorqueUiCallbacks;
	private readonly sprites: BakedTorqueSprites;
	private readonly hudEl: HTMLDivElement;
	private readonly dashEl: HTMLDivElement;
	private readonly gridEl: HTMLDivElement;
	private readonly garageEl: HTMLDivElement;
	private readonly settingsEl: HTMLDivElement;
	private readonly overlayEl: HTMLDivElement;
	private readonly tabCamp: HTMLButtonElement;
	private readonly tabGar: HTMLButtonElement;
	private readonly tabSet: HTMLButtonElement;
	private readonly gauges: TorqueHudGauges;
	private readonly coinsPill: HTMLSpanElement;
	private readonly starsPill: HTMLSpanElement;
	private readonly shakeBtn: HTMLButtonElement;
	private readonly touchBtn: HTMLButtonElement;
	private readonly fuelWrap: HTMLDivElement;
	private readonly fuelPctEl: HTMLSpanElement;
	private readonly fuelFill: HTMLDivElement;
	private readonly beaconEl: HTMLDivElement;
	private readonly powerupsEl: HTMLDivElement;
	private readonly valDist: HTMLSpanElement;
	private readonly valCoins: HTMLSpanElement;
	private readonly valTime: HTMLSpanElement;
	private readonly valSpeed: HTMLSpanElement;
	private readonly rpmFill: HTMLDivElement;
	private readonly progFill: HTMLDivElement;
	private readonly pedalsWrap: HTMLDivElement;
	private readonly keyHintEl: HTMLDivElement;
	private readonly brakeBtn: HTMLButtonElement;
	private readonly gasBtn: HTMLButtonElement;
	private readonly pedalImgs: { gas: HTMLImageElement; brake: HTMLImageElement } = {
		gas: document.createElement('img'),
		brake: document.createElement('img')
	};
	private readonly pedalUrls: {
		gas: string;
		gasPressed: string;
		brake: string;
		brakePressed: string;
	};

	private activeTab: 'stages' | 'garage' | 'settings' = 'stages';
	private previewVehicleId: VehicleId | null = null;
	private lastPhase = '';
	private lastMode: TorqueMode = 'campaign';
	private lastUiKey = '';
	private lastPupKey = '';
	private lastStageRecords: Readonly<Record<string, TorqueStageBest>> = {};

	constructor(cb: TorqueUiCallbacks, sprites: BakedTorqueSprites) {
		injectStyles();
		this.cb = cb;
		this.sprites = sprites;
		this.pedalUrls = {
			gas: sprites.bitmaps.ctrl_gas.toDataURL(),
			gasPressed: sprites.bitmaps.ctrl_gas_pressed.toDataURL(),
			brake: sprites.bitmaps.ctrl_brake.toDataURL(),
			brakePressed: sprites.bitmaps.ctrl_brake_pressed.toDataURL()
		};
		this.root = document.createElement('div');
		this.root.className = 'tt-root';

		// HUD
		this.hudEl = document.createElement('div');
		this.hudEl.className = 'tt-hud tt-hidden';
		this.hudEl.dataset.testid = 'tt-hud';
		const top = document.createElement('div');
		top.className = 'tt-top';
		const stats = document.createElement('div');
		stats.className = 'tt-stats';

		this.fuelWrap = document.createElement('div');
		this.fuelWrap.className = 'tt-fuel-wrap';
		const fuelHead = document.createElement('div');
		fuelHead.className = 'tt-fuel-head';
		const fuelLbl = document.createElement('span');
		fuelLbl.textContent = 'FUEL';
		this.fuelPctEl = document.createElement('span');
		this.fuelPctEl.dataset.testid = 'tt-fuel-pct';
		this.fuelPctEl.textContent = '100%';
		fuelHead.append(fuelLbl, this.fuelPctEl);
		const fuelBar = document.createElement('div');
		fuelBar.className = 'tt-fuel-bar';
		this.fuelFill = document.createElement('div');
		this.fuelFill.className = 'tt-fuel-fill';
		fuelBar.appendChild(this.fuelFill);
		this.fuelWrap.append(fuelHead, fuelBar);

		const makeStat = (lbl: string): HTMLSpanElement => {
			const w = document.createElement('div');
			w.className = 'tt-stat';
			const l = document.createElement('span');
			l.className = 'tt-lbl';
			l.textContent = lbl;
			const v = document.createElement('span');
			v.className = 'tt-val';
			w.append(l, v);
			stats.appendChild(w);
			return v;
		};
		stats.appendChild(this.fuelWrap);
		this.valCoins = makeStat('Coins');
		this.valCoins.dataset.testid = 'tt-coins';
		this.valDist = makeStat('Dist');
		this.valDist.dataset.testid = 'tt-dist';
		this.valTime = makeStat('Time');
		const speedWrap = document.createElement('div');
		speedWrap.className = 'tt-stat';
		const speedLbl = document.createElement('span');
		speedLbl.className = 'tt-lbl';
		speedLbl.textContent = 'km/h';
		this.valSpeed = document.createElement('span');
		this.valSpeed.className = 'tt-val';
		this.valSpeed.dataset.testid = 'tt-speed';
		const rpmTrack = document.createElement('div');
		rpmTrack.className = 'tt-rpm-track';
		this.rpmFill = document.createElement('div');
		this.rpmFill.className = 'tt-rpm-fill';
		rpmTrack.appendChild(this.rpmFill);
		speedWrap.append(speedLbl, this.valSpeed, rpmTrack);
		stats.appendChild(speedWrap);

		this.powerupsEl = document.createElement('div');
		this.powerupsEl.className = 'tt-powerups';
		const topRow = document.createElement('div');
		topRow.className = 'tt-top-row';
		this.beaconEl = document.createElement('div');
		this.beaconEl.className = 'tt-beacon tt-hidden';
		this.beaconEl.style.marginLeft = 'auto';
		const subRow = document.createElement('div');
		subRow.style.cssText = 'display:flex;align-items:center;gap:8px;width:100%;';
		subRow.append(this.powerupsEl, this.beaconEl);
		topRow.append(stats);
		top.append(topRow, subRow);

		const bottom = document.createElement('div');
		bottom.className = 'tt-bottom';
		const bottomRow = document.createElement('div');
		bottomRow.className = 'tt-bottom-row';
		this.pedalsWrap = document.createElement('div');
		this.pedalsWrap.className = 'tt-pedals';
		this.brakeBtn = this.makePedal('brake', 'BRAKE');
		this.gasBtn = this.makePedal('gas', 'GAS');
		this.gauges = new TorqueHudGauges(sprites);
		const centerCluster = document.createElement('div');
		centerCluster.className = 'tt-center-cluster';
		centerCluster.append(this.gauges.root);
		this.pedalsWrap.append(this.brakeBtn, centerCluster, this.gasBtn);
		bottomRow.appendChild(this.pedalsWrap);
		this.keyHintEl = document.createElement('div');
		this.keyHintEl.className = 'tt-key-hint';
		this.keyHintEl.textContent =
			'[A / ←] Brake & Lean Back  ·  [D / →] Gas & Lean  ·  [P] Pause  ·  [R] Restart';
		const progTrack = document.createElement('div');
		progTrack.className = 'tt-prog-track';
		this.progFill = document.createElement('div');
		this.progFill.className = 'tt-prog-fill';
		progTrack.appendChild(this.progFill);
		bottom.append(bottomRow, this.keyHintEl, progTrack);
		this.hudEl.append(top, bottom);

		// Dashboard
		this.dashEl = document.createElement('div');
		this.dashEl.className = 'tt-dash';
		this.dashEl.dataset.testid = 'tt-menu';
		const head = document.createElement('div');
		head.className = 'tt-dash-head';
		const titleWrap = document.createElement('div');
		titleWrap.innerHTML =
			'<div class="tt-kicker">Hill Climb Suspension Trials</div><h1 class="tt-title">Torque Trials</h1>';
		const tabs = document.createElement('div');
		tabs.className = 'tt-tabs';
		this.coinsPill = document.createElement('span');
		this.coinsPill.className = 'tt-coin-pill';
		this.starsPill = document.createElement('span');
		this.starsPill.className = 'tt-coin-pill';
		this.tabCamp = document.createElement('button');
		this.tabCamp.type = 'button';
		this.tabCamp.className = 'tt-tab active';
		this.tabCamp.dataset.testid = 'tt-tab-stages';
		this.tabCamp.textContent = 'Stages';
		this.tabCamp.addEventListener('click', (e) => {
			blurClick(e);
			this.activeTab = 'stages';
			this.lastUiKey = '';
			this.syncTabs();
		});
		this.tabGar = document.createElement('button');
		this.tabGar.type = 'button';
		this.tabGar.className = 'tt-tab';
		this.tabGar.dataset.testid = 'tt-tab-garage';
		this.tabGar.textContent = 'Garage & Upgrades';
		this.tabGar.addEventListener('click', (e) => {
			blurClick(e);
			this.activeTab = 'garage';
			this.lastUiKey = '';
			this.syncTabs();
		});
		this.tabSet = document.createElement('button');
		this.tabSet.type = 'button';
		this.tabSet.className = 'tt-tab';
		this.tabSet.dataset.testid = 'tt-tab-settings';
		this.tabSet.textContent = 'Settings';
		this.tabSet.addEventListener('click', (e) => {
			blurClick(e);
			this.activeTab = 'settings';
			this.lastUiKey = '';
			this.syncTabs();
		});
		this.touchBtn = document.createElement('button');
		this.touchBtn.type = 'button';
		this.touchBtn.className = 'tt-pill';
		this.touchBtn.dataset.testid = 'tt-touch-btn';
		this.touchBtn.addEventListener('click', (e) => {
			blurClick(e);
			cb.onCycleTouchMode();
		});
		this.shakeBtn = document.createElement('button');
		this.shakeBtn.type = 'button';
		this.shakeBtn.className = 'tt-pill';
		this.shakeBtn.addEventListener('click', (e) => {
			blurClick(e);
			cb.onToggleShake();
		});
		tabs.append(
			this.coinsPill,
			this.starsPill,
			this.tabCamp,
			this.tabGar,
			this.tabSet,
			this.touchBtn,
			this.shakeBtn
		);
		head.append(titleWrap, tabs);

		this.gridEl = document.createElement('div');
		this.gridEl.className = 'tt-grid';
		this.garageEl = document.createElement('div');
		this.garageEl.className = 'tt-hidden';
		this.settingsEl = document.createElement('div');
		this.settingsEl.className = 'tt-hidden';
		this.dashEl.append(head, this.gridEl, this.garageEl, this.settingsEl);

		this.overlayEl = document.createElement('div');
		this.overlayEl.className = 'tt-overlay tt-hidden';
		this.overlayEl.dataset.testid = 'tt-overlay';
		this.root.append(this.hudEl, this.dashEl, this.overlayEl);
	}

	private makePedal(pedal: 'gas' | 'brake', label: string): HTMLButtonElement {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'tt-pedal';
		btn.dataset.testid = `tt-pedal-${pedal}`;
		btn.setAttribute('aria-label', label);
		const img = this.pedalImgs[pedal];
		img.src = pedal === 'gas' ? this.pedalUrls.gas : this.pedalUrls.brake;
		img.alt = '';
		const txt = document.createElement('span');
		txt.textContent = label;
		btn.append(img, txt);
		const down = (e: Event) => {
			e.preventDefault();
			btn.dataset.pressed = 'true';
			img.src = pedal === 'gas' ? this.pedalUrls.gasPressed : this.pedalUrls.brakePressed;
			this.cb.onPedalChange(pedal, true);
		};
		const up = (e: Event) => {
			e.preventDefault();
			btn.dataset.pressed = 'false';
			img.src = pedal === 'gas' ? this.pedalUrls.gas : this.pedalUrls.brake;
			this.cb.onPedalChange(pedal, false);
		};
		btn.addEventListener('pointerdown', down);
		btn.addEventListener('pointerup', up);
		btn.addEventListener('pointercancel', up);
		btn.addEventListener('pointerleave', up);
		return btn;
	}

	public syncPedalPressed(gas: boolean, brake: boolean): void {
		const gStr = gas ? 'true' : 'false';
		if (this.gasBtn.dataset.pressed !== gStr) {
			this.gasBtn.dataset.pressed = gStr;
			this.pedalImgs.gas.src = gas ? this.pedalUrls.gasPressed : this.pedalUrls.gas;
		}
		const bStr = brake ? 'true' : 'false';
		if (this.brakeBtn.dataset.pressed !== bStr) {
			this.brakeBtn.dataset.pressed = bStr;
			this.pedalImgs.brake.src = brake ? this.pedalUrls.brakePressed : this.pedalUrls.brake;
		}
	}

	private syncTabs(): void {
		this.tabCamp.classList.toggle('active', this.activeTab === 'stages');
		this.tabGar.classList.toggle('active', this.activeTab === 'garage');
		this.tabSet.classList.toggle('active', this.activeTab === 'settings');
		this.gridEl.classList.toggle('tt-hidden', this.activeTab !== 'stages');
		this.garageEl.classList.toggle('tt-hidden', this.activeTab !== 'garage');
		this.settingsEl.classList.toggle('tt-hidden', this.activeTab !== 'settings');
	}

	public clearPedalVisuals(): void {
		this.syncPedalPressed(false, false);
	}

	public update(snap: TorqueHudSnapshot, state: TorqueUiState): void {
		const inMenu = snap.phase === 'menu';
		this.dashEl.classList.toggle('tt-hidden', !inMenu);
		this.hudEl.classList.toggle('tt-hidden', inMenu);

		const narrowOrCoarse =
			typeof window !== 'undefined' &&
			(window.innerWidth <= 768 ||
				(typeof window.matchMedia === 'function' &&
					window.matchMedia('(pointer: coarse)').matches));
		const showPedals =
			state.touchMode === 'always' ||
			(state.touchMode === 'auto' && (state.touchSeen || narrowOrCoarse));
		this.brakeBtn.classList.toggle('tt-hidden', !showPedals);
		this.gasBtn.classList.toggle('tt-hidden', !showPedals);
		this.pedalsWrap.style.justifyContent = showPedals ? 'space-between' : 'center';
		this.keyHintEl.classList.toggle('tt-hidden', showPedals);

		if (inMenu) {
			this.lastStageRecords = state.stageRecords;
			const previewId = this.previewVehicleId ?? state.selectedVehicleId;
			const recKey = Object.entries(state.stageRecords)
				.map(([k, v]) => `${k}:${v.stars}:${v.bestTimeSec}`)
				.join('|');
			const uiKey = `${this.activeTab}:${state.coins}:${state.gems}:${state.totalStars}:${state.bestEndlessMeters}:${state.selectedVehicleId}:${previewId}:${state.unlockedVehicles.join(',')}:${JSON.stringify(state.upgrades)}:${state.ownedParts.join(',')}:${state.equippedParts.join(',')}:${state.ownedPaints.join(',')}:${JSON.stringify(state.selectedPaints)}:${recKey}:${state.settings.musicVol}:${state.settings.sfxVol}:${state.settings.haptics}:${state.settings.showGhost}:${state.shakeEnabled}:${state.touchMode}:${state.purchaseStatus ?? ''}`;
			if (uiKey !== this.lastUiKey) {
				this.lastUiKey = uiKey;
				this.coinsPill.textContent = `${state.coins.toLocaleString()} ¢ · ${state.gems} ◆`;
				this.starsPill.textContent = `${state.totalStars} / 42 ★`;
				this.shakeBtn.textContent = `Shake: ${state.shakeEnabled ? 'On' : 'Off'}`;
				this.touchBtn.textContent = `Touch: ${state.touchMode}`;
				this.syncTabs();
				if (this.activeTab === 'stages') this.renderStages(state);
				else if (this.activeTab === 'settings') {
					renderTorqueSettingsPanel(this.settingsEl, state.settings, {
						onMusicVol: this.cb.onMusicVol,
						onSfxVol: this.cb.onSfxVol,
						onToggleShake: this.cb.onToggleShake,
						onCycleTouchMode: this.cb.onCycleTouchMode,
						onToggleHaptics: this.cb.onToggleHaptics,
						onToggleGhost: this.cb.onToggleGhost
					});
				} else {
					renderTorqueGarage(
						this.garageEl,
						{ ...state, previewVehicleId: previewId },
						this.sprites,
						{
							onPreviewVehicle: (id) => {
								this.previewVehicleId = id;
								this.lastUiKey = '';
								this.update(snap, state);
							},
							onSelectVehicle: (id) => {
								this.previewVehicleId = id;
								this.cb.onSelectVehicle(id);
							},
							onBuyVehicle: (id) => this.cb.onBuyVehicle(id),
							onBuyUpgrade: this.cb.onBuyUpgrade,
							onBuyPart: this.cb.onBuyPart,
							onTogglePart: this.cb.onTogglePart,
							onBuyPaint: this.cb.onBuyPaint,
							onSelectPaint: this.cb.onSelectPaint
						}
					);
				}
			}
		} else {
			this.fuelWrap.dataset.low = snap.lowFuel ? 'true' : 'false';
			this.fuelWrap.dataset.tier = snap.fuelPct <= 25 ? 'low' : snap.fuelPct <= 50 ? 'mid' : 'ok';
			this.fuelPctEl.textContent = `${snap.fuelPct}%`;
			this.fuelFill.style.transform = `scaleX(${Math.max(0, Math.min(1, snap.fuelPct / 100)).toFixed(3)})`;
			this.valCoins.textContent = `${snap.coins.toLocaleString()} ¢`;
			this.valDist.textContent =
				snap.mode === 'endless' ? `${snap.meters}m` : `${snap.meters}/${snap.finishMeters}m`;
			this.valTime.textContent = formatTorqueTime(snap.elapsedSec);
			this.valSpeed.textContent = `${snap.speedKmh}`;
			this.rpmFill.style.transform = `scaleX(${snap.rpmRatio.toFixed(3)})`;
			this.progFill.style.transform = `scaleX(${(snap.progressPct / 100).toFixed(3)})`;
			this.gauges.update(
				snap.rpmRatio,
				snap.activePowerups.turbo > 0 ? Math.min(1, snap.activePowerups.turbo / 4.5) : 0,
				snap.gems
			);

			const showBeacon =
				snap.nextFuelDistMeters !== null && (snap.fuelPct <= 60 || snap.nextFuelDistMeters <= 55);
			this.beaconEl.classList.toggle('tt-hidden', !showBeacon);
			if (showBeacon) this.beaconEl.textContent = `FUEL ${snap.nextFuelDistMeters}m →`;

			const pupKey = `${snap.activePowerups.turbo.toFixed(1)}|${snap.activePowerups.magnet.toFixed(1)}|${snap.activePowerups.shield.toFixed(1)}|${snap.activePowerups.eco_fuel.toFixed(1)}`;
			if (pupKey !== this.lastPupKey) {
				this.lastPupKey = pupKey;
				this.powerupsEl.textContent = '';
				for (let i = 0; i < POWERUP_META.length; i += 1) {
					const [k, label, color] = POWERUP_META[i];
					const rem = snap.activePowerups[k];
					if (rem <= 0) continue;
					const pill = document.createElement('span');
					pill.className = 'tt-pup';
					pill.style.borderColor = color;
					pill.style.color = color;
					pill.textContent = `${label} ${rem.toFixed(1)}s`;
					this.powerupsEl.appendChild(pill);
				}
			}
		}

		if (snap.phase !== this.lastPhase || snap.mode !== this.lastMode) {
			this.lastPhase = snap.phase;
			this.lastMode = snap.mode;
			this.renderOverlay(snap);
		}
	}

	private renderStages(state: TorqueUiState): void {
		this.gridEl.textContent = '';
		const endless = document.createElement('div');
		endless.className = 'tt-endless-row';
		endless.innerHTML = `<div><div class="tt-kicker">Streaming Endless Adventure · 12 Biomes</div><div class="tt-card-title">Endless Hills &amp; Fuel Run · Best ${state.bestEndlessMeters}m</div></div>`;
		const endBtn = document.createElement('button');
		endBtn.type = 'button';
		endBtn.className = 'tt-btn tt-btn-primary';
		endBtn.textContent = 'Start Endless →';
		endBtn.addEventListener('click', (e) => {
			blurClick(e);
			this.cb.onStartEndless();
		});
		endless.appendChild(endBtn);
		this.gridEl.appendChild(endless);

		const equipped = VEHICLE_PROFILES[state.selectedVehicleId];
		const eqUp = state.upgrades[state.selectedVehicleId];
		const rigBar = document.createElement('div');
		rigBar.className = 'tt-active-rig';
		rigBar.textContent = `Active Rig: ${equipped.name} · ENG ${eqUp.engine} · SUS ${eqUp.suspension} · GRP ${eqUp.tyres} · FUL ${eqUp.fuel}`;
		this.gridEl.appendChild(rigBar);

		for (let i = 0; i < TORQUE_CAMPAIGN_STAGES.length; i += 1) {
			const st = TORQUE_CAMPAIGN_STAGES[i];
			const prevSt = i > 0 ? TORQUE_CAMPAIGN_STAGES[i - 1] : null;
			const unlocked =
				i === 0 || Boolean(prevSt && (state.stageRecords[prevSt.stageId]?.stars ?? 0) >= 1);
			const rec = state.stageRecords[st.stageId];
			const lenM = Math.round((st.finishX - st.spawn[0]) / TORQUE_PIXELS_PER_METER);
			const biomeLbl = BIOME_PRESETS[st.biome ?? 'countryside'].label;
			const card = document.createElement('div');
			card.className = `tt-card${unlocked ? '' : ' locked'}`;
			card.dataset.locked = unlocked ? 'false' : 'true';
			card.innerHTML = `<div class="tt-kicker">${unlocked ? `${biomeLbl} · ${lenM}m` : `🔒 Locked · ${biomeLbl}`}</div><div class="tt-card-title">${st.title}</div><div class="tt-card-meta">${unlocked ? (rec ? `${rec.stars}★ · Best ${formatTorqueTime(rec.bestTimeSec)}` : `Par ${st.parTimeSec}s · Gold ${st.goldTimeSec}s`) : `Clear Stage ${i} to unlock`}</div>`;
			const play = document.createElement('button');
			play.type = 'button';
			play.className = `tt-btn${unlocked ? ' tt-btn-primary' : ''}`;
			play.dataset.testid = `tt-stage-${i}`;
			play.disabled = !unlocked;
			play.textContent = unlocked ? (rec ? 'Replay' : 'Drive →') : 'Locked';
			play.addEventListener('click', (e) => {
				blurClick(e);
				if (unlocked) this.cb.onStartCampaign(i);
			});
			card.appendChild(play);
			this.gridEl.appendChild(card);
		}
	}

	private renderOverlay(snap: TorqueHudSnapshot): void {
		const show =
			snap.phase === 'paused' ||
			snap.phase === 'crashed' ||
			snap.phase === 'out_of_fuel' ||
			snap.phase === 'finished';
		this.overlayEl.classList.toggle('tt-hidden', !show);
		this.overlayEl.textContent = '';
		if (!show) return;

		const modal = document.createElement('div');
		modal.className = 'tt-modal';
		modal.setAttribute('role', 'dialog');
		modal.setAttribute('aria-modal', 'true');
		const heading =
			snap.phase === 'paused'
				? 'Paused'
				: snap.phase === 'out_of_fuel'
					? 'Out of Fuel'
					: snap.phase === 'crashed'
						? 'Rig Wrecked'
						: 'Stage Clear';
		modal.innerHTML = `<div class="tt-kicker">${snap.stageTitle}</div><h2 style="margin:0;font-size:24px;font-weight:900;">${heading}</h2>`;

		const grid = document.createElement('div');
		grid.className = 'tt-modal-grid';
		grid.innerHTML = `<div><div class="tt-lbl">Distance</div><div class="tt-val">${snap.meters}m</div></div><div><div class="tt-lbl">${snap.phase === 'finished' ? 'Stars' : 'Time'}</div><div class="tt-val">${snap.phase === 'finished' ? `${snap.starsEarned}★` : formatTorqueTime(snap.elapsedSec)}</div></div>`;
		modal.appendChild(grid);

		if (snap.phase !== 'paused') {
			const bd = snap.coinBreakdown;
			const br = document.createElement('div');
			br.className = 'tt-breakdown';
			const rows: readonly [string, number][] = [
				['Coins Picked Up', bd.pickupCoins],
				['Air Time Bonus', bd.airCoins],
				['Flip Combos', bd.flipCoins],
				['Wheelie Bonus', bd.wheelieCoins],
				['Milestones', bd.milestoneCoins],
				['Stage Clear Bonus', bd.stageBonusCoins]
			];
			for (let i = 0; i < rows.length; i += 1) {
				if (rows[i][1] <= 0) continue;
				const r = document.createElement('div');
				r.className = 'tt-breakdown-row';
				r.innerHTML = `<span>${rows[i][0]}</span><span>+${rows[i][1].toLocaleString()} ¢</span>`;
				br.appendChild(r);
			}
			const tot = document.createElement('div');
			tot.className = 'tt-breakdown-row';
			tot.style.fontWeight = '900';
			tot.innerHTML = `<span>Total Earned</span><span>+${bd.totalCoins.toLocaleString()} ¢</span>`;
			br.appendChild(tot);
			modal.appendChild(br);
		}

		if (snap.phase === 'finished' && snap.stageIndex < TORQUE_CAMPAIGN_STAGES.length - 1) {
			const curSt = TORQUE_CAMPAIGN_STAGES[snap.stageIndex];
			const nextSt = TORQUE_CAMPAIGN_STAGES[snap.stageIndex + 1];
			if ((this.lastStageRecords[curSt.stageId]?.stars ?? 0) === 0) {
				const ub = document.createElement('div');
				ub.className = 'tt-unlock-banner';
				ub.textContent = `🔓 Unlocked ${nextSt.title}!`;
				modal.appendChild(ub);
			}
		}

		const actions = document.createElement('div');
		actions.className = 'tt-modal-actions';
		const addBtn = (label: string, primary: boolean, onClick: () => void, testId?: string) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = `tt-btn${primary ? ' tt-btn-primary' : ''}`;
			if (testId) b.dataset.testid = testId;
			b.textContent = label;
			b.addEventListener('click', (e) => {
				blurClick(e);
				onClick();
			});
			actions.appendChild(b);
		};
		if (snap.phase === 'paused') addBtn('Resume (P)', true, this.cb.onResume, 'tt-resume-btn');
		else if (snap.phase === 'finished' && snap.stageIndex < TORQUE_CAMPAIGN_STAGES.length - 1) {
			addBtn('Next Stage →', true, this.cb.onNextStage);
		}
		if ((snap.phase === 'crashed' || snap.phase === 'out_of_fuel') && snap.usedCheckpoint) {
			addBtn('Respawn at Checkpoint', true, this.cb.onRespawnCheckpoint);
		}
		addBtn('Retry (R)', snap.phase === 'crashed' || snap.phase === 'out_of_fuel', this.cb.onRetry);
		addBtn('Garage & Upgrades', false, () => {
			this.activeTab = 'garage';
			this.lastUiKey = '';
			this.cb.onReturnMenu();
		});
		addBtn('Stages Menu', false, () => {
			this.activeTab = 'stages';
			this.lastUiKey = '';
			this.cb.onReturnMenu();
		});
		modal.appendChild(actions);
		this.overlayEl.appendChild(modal);
	}

	public destroy(): void {
		this.root.remove();
	}
}
