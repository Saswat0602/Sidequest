import { CARS, getCarById, LIVERIES } from '#lib/games/midnight-apex/game/cars.js';
import { DISTRICTS, getDistrictByIndex } from '#lib/games/midnight-apex/game/levels.js';
import {
	getRunPerkById,
	getUpgradeTierCost,
	UPGRADES
} from '#lib/games/midnight-apex/game/upgrades.js';
import type {
	CameraMode,
	CarClass,
	GameRunMode,
	LiveryId,
	MidnightApexSaveV1,
	MidnightApexSim
} from '#lib/games/midnight-apex/game/types.js';

export type DashboardTab = 'showroom' | 'garage' | 'tuning' | 'records';

export interface ApexUiCallbacks {
	onLaunch: (mode: GameRunMode, stageIndex: number) => void;
	onSelectCar: (carId: string) => void;
	onBuyCar: (carId: string) => void;
	onSelectLivery: (liveryId: LiveryId) => void;
	onBuyLivery: (liveryId: LiveryId) => void;
	onBuyUpgrade: (upgradeId: string) => void;
	onPickPerk: (perkId: string) => void;
	onResume: () => void;
	onRestart: () => void;
	onReturnShowroom: () => void;
	onCycleCamera: () => void;
	onToggleShake: () => void;
	onTouchInput: (
		key: 'steerLeft' | 'steerRight' | 'brake' | 'nitro' | 'gadget',
		down: boolean
	) => void;
	onTabChange: () => void;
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

function blurClick(btn: HTMLButtonElement, fn: () => void): void {
	btn.addEventListener('click', () => {
		btn.blur();
		fn();
	});
}

export class ApexUI {
	public readonly root: HTMLDivElement;
	public readonly canvas: HTMLCanvasElement;
	private readonly cb: ApexUiCallbacks;
	private activeTab: DashboardTab = 'showroom';
	private classFilter: CarClass | 'ALL' = 'ALL';
	private calloutTimer = 0;

	private readonly dashboard: HTMLDivElement;
	private readonly walletEl: HTMLSpanElement;
	private readonly tabBtns = new Map<DashboardTab, HTMLButtonElement>();
	private readonly showroomFooter: HTMLDivElement;
	private readonly endlessBestEl: HTMLSpanElement;
	private readonly districtGrid: HTMLDivElement;
	private readonly tray: HTMLDivElement;

	private readonly hud: HTMLDivElement;
	private readonly hullPctEl: HTMLSpanElement;
	private readonly hullFillEl: HTMLDivElement;
	private readonly heatEl: HTMLSpanElement;
	private readonly bossWrap: HTMLDivElement;
	private readonly bossTitleEl: HTMLSpanElement;
	private readonly bossFillEl: HTMLDivElement;
	private readonly scoreEl: HTMLDivElement;
	private readonly comboEl: HTMLDivElement;
	private readonly nitroPctEl: HTMLSpanElement;
	private readonly nitroFillEl: HTMLDivElement;
	private readonly distEl: HTMLSpanElement;
	private readonly takedownsEl: HTMLSpanElement;
	private readonly speedEl: HTMLDivElement;
	private readonly gearEl: HTMLSpanElement;
	private readonly gadgetBtnEl: HTMLButtonElement;
	private readonly calloutEl: HTMLDivElement;
	private readonly touchBar: HTMLDivElement;

	private readonly pauseModal: HTMLDivElement;
	private readonly perkModal: HTMLDivElement;
	private readonly perkGrid: HTMLDivElement;
	private readonly resultModal: HTMLDivElement;
	private readonly resultTitleEl: HTMLHeadingElement;
	private readonly resultGrid: HTMLDivElement;
	private readonly resultActionBtn: HTMLButtonElement;
	private readonly errorBox: HTMLDivElement;

	constructor(container: HTMLElement, cb: ApexUiCallbacks) {
		this.cb = cb;
		this.root = el('div', 'ma-root');
		this.canvas = el('canvas', 'ma-canvas');
		this.canvas.setAttribute('aria-label', 'Midnight Apex 3D Highway');
		this.root.appendChild(this.canvas);

		// Dashboard shell (transparent center on Showroom tab!)
		this.dashboard = el('div', 'ma-dashboard');
		const topbar = el('div', 'ma-topbar');
		const brand = el('div', 'ma-brand');
		const title = el('h2', 'ma-title', 'MIDNIGHT APEX ');
		title.appendChild(el('span', 'ma-accent', '3D'));
		brand.appendChild(title);
		const tabs = el('div', 'ma-tabs');
		const tabDefs: [DashboardTab, string][] = [
			['showroom', 'Showroom'],
			['garage', 'Garage (10)'],
			['tuning', 'Tuning (8)'],
			['records', 'Records']
		];
		for (const [id, label] of tabDefs) {
			const b = el('button', `ma-tab-btn${id === 'showroom' ? ' active' : ''}`, label);
			b.type = 'button';
			blurClick(b, () => {
				this.activeTab = id;
				this.cb.onTabChange();
			});
			this.tabBtns.set(id, b);
			tabs.appendChild(b);
		}
		this.walletEl = el('span', 'ma-wallet', '$0');
		topbar.append(brand, tabs, this.walletEl);
		this.dashboard.appendChild(topbar);

		this.tray = el('div', 'ma-panel-tray ma-hidden');
		this.dashboard.appendChild(this.tray);

		this.showroomFooter = el('div', 'ma-showroom-footer');
		const endlessBar = el('div', 'ma-endless-bar');
		const eInfo = el('div');
		eInfo.append(
			el('div', 'ma-card-title', 'ENDLESS HIGHWAY PURSUIT'),
			el('div', 'ma-card-meta', 'Escalate Heat ★1–★5 with non-stop roadblocks & chopper mines.')
		);
		this.endlessBestEl = el('span', 'ma-badge ma-badge-amber', 'BEST 0');
		const eLaunch = el('button', 'ma-btn ma-btn-primary', 'PLAY ENDLESS');
		eLaunch.type = 'button';
		blurClick(eLaunch, () => this.cb.onLaunch('endless', 0));
		const eRight = el('div', 'ma-filter-row');
		eRight.append(this.endlessBestEl, eLaunch);
		endlessBar.append(eInfo, eRight);
		this.districtGrid = el('div', 'ma-grid-districts');
		this.showroomFooter.append(endlessBar, this.districtGrid);
		this.dashboard.appendChild(this.showroomFooter);
		this.root.appendChild(this.dashboard);

		// Active HUD
		this.hud = el('div', 'ma-hud ma-hidden');
		const topRow = el('div', 'ma-hud-row');
		const leftChip = el('div', 'ma-hud-chip');
		const hullLbl = el('div', 'ma-hud-label');
		this.hullPctEl = el('span', undefined, '100%');
		hullLbl.append(el('span', undefined, 'CHASSIS'), this.hullPctEl);
		const hullBar = el('div', 'ma-hud-bar');
		this.hullFillEl = el('div', 'ma-hud-fill-hull');
		hullBar.appendChild(this.hullFillEl);
		const heatRow = el('div', 'ma-hud-label');
		heatRow.style.marginTop = '0.35rem';
		this.heatEl = el('span', undefined, '★☆☆☆☆');
		heatRow.append(el('span', undefined, 'HEAT'), this.heatEl);
		leftChip.append(hullLbl, hullBar, heatRow);

		this.bossWrap = el('div', 'ma-hud-chip ma-hud-boss ma-hidden');
		this.bossTitleEl = el('span', undefined, 'BOSS RIVAL');
		const bLbl = el('div', 'ma-hud-label');
		bLbl.appendChild(this.bossTitleEl);
		const bBar = el('div', 'ma-hud-bar');
		this.bossFillEl = el('div', 'ma-hud-fill-boss');
		bBar.appendChild(this.bossFillEl);
		this.bossWrap.append(bLbl, bBar);

		const rightChip = el('div', 'ma-hud-chip');
		rightChip.style.textAlign = 'right';
		rightChip.appendChild(el('div', 'ma-hud-label', 'SCORE'));
		this.scoreEl = el('div', 'ma-hud-val', '0');
		this.comboEl = el('div', 'ma-badge ma-badge-amber ma-hidden', '×1');
		rightChip.append(this.scoreEl, this.comboEl);
		topRow.append(leftChip, this.bossWrap, rightChip);

		this.calloutEl = el('div', 'ma-callout-slot ma-hidden');

		const botRow = el('div', 'ma-hud-row ma-hud-row-bottom');
		const nChip = el('div', 'ma-hud-chip');
		const nLbl = el('div', 'ma-hud-label');
		this.nitroPctEl = el('span', undefined, '100%');
		nLbl.append(el('span', undefined, 'NITROUS'), this.nitroPctEl);
		const nBar = el('div', 'ma-hud-bar');
		this.nitroFillEl = el('div', 'ma-hud-fill-nitro');
		nBar.appendChild(this.nitroFillEl);
		const nFoot = el('div', 'ma-hud-label');
		nFoot.style.marginTop = '0.3rem';
		this.distEl = el('span', undefined, '0.00 KM');
		this.takedownsEl = el('span', undefined, 'KO 0');
		nFoot.append(this.distEl, this.takedownsEl);
		nChip.append(nLbl, nBar, nFoot);

		const sChip = el('div', 'ma-hud-chip');
		sChip.style.textAlign = 'right';
		this.speedEl = el('div', 'ma-hud-val', '0 KM/H');
		const sFoot = el('div', 'ma-filter-row');
		sFoot.style.justifyContent = 'flex-end';
		sFoot.style.marginTop = '0.25rem';
		this.gearEl = el('span', 'ma-badge', 'G1');
		this.gadgetBtnEl = el('button', 'ma-btn', 'EMP [E]');
		this.gadgetBtnEl.type = 'button';
		this.gadgetBtnEl.style.pointerEvents = 'auto';
		this.gadgetBtnEl.style.padding = '0.16rem 0.45rem';
		blurClick(this.gadgetBtnEl, () => {
			this.cb.onTouchInput('gadget', true);
			this.cb.onTouchInput('gadget', false);
		});
		sFoot.append(this.gearEl, this.gadgetBtnEl);
		sChip.append(this.speedEl, sFoot);
		botRow.append(nChip, sChip);
		this.hud.append(topRow, this.calloutEl, botRow);
		this.root.appendChild(this.hud);

		// Touch controls
		this.touchBar = el('div', 'ma-touch-bar ma-hidden');
		const leftTouch = el('div', 'ma-touch-group');
		const rightTouch = el('div', 'ma-touch-group');
		leftTouch.append(this.makeTouchBtn('◀', 'steerLeft'), this.makeTouchBtn('▶', 'steerRight'));
		rightTouch.append(this.makeTouchBtn('BRK', 'brake'), this.makeTouchBtn('N2O', 'nitro'));
		this.touchBar.append(leftTouch, rightTouch);
		this.root.appendChild(this.touchBar);

		// Pause Modal
		this.pauseModal = el('div', 'ma-modal-backdrop ma-hidden');
		const pCard = el('div', 'ma-modal-card');
		pCard.append(el('h3', 'ma-title', 'PURSUIT PAUSED'));
		const pBtns = el('div', 'ma-filter-row');
		const resumeBtn = el('button', 'ma-btn ma-btn-primary', 'Resume');
		const restartBtn = el('button', 'ma-btn', 'Restart');
		const garageBtn = el('button', 'ma-btn', 'Showroom');
		blurClick(resumeBtn, () => this.cb.onResume());
		blurClick(restartBtn, () => this.cb.onRestart());
		blurClick(garageBtn, () => this.cb.onReturnShowroom());
		pBtns.append(resumeBtn, restartBtn, garageBtn);
		pCard.appendChild(pBtns);
		this.pauseModal.appendChild(pCard);
		this.root.appendChild(this.pauseModal);

		// Perk Draft Modal
		this.perkModal = el('div', 'ma-modal-backdrop ma-hidden');
		const pkCard = el('div', 'ma-modal-card');
		pkCard.style.maxWidth = '660px';
		pkCard.append(
			el('h3', 'ma-title', 'DISTRICT CLEARED — SELECT RUN PERK'),
			el('div', 'ma-card-meta', 'Pick 1 modification for the next highway district.')
		);
		this.perkGrid = el('div', 'ma-perk-grid');
		pkCard.appendChild(this.perkGrid);
		this.perkModal.appendChild(pkCard);
		this.root.appendChild(this.perkModal);

		// Result Modal
		this.resultModal = el('div', 'ma-modal-backdrop ma-hidden');
		const rCard = el('div', 'ma-modal-card');
		this.resultTitleEl = el('h3', 'ma-title', 'RUN TERMINATED');
		this.resultGrid = el('div', 'ma-modal-grid');
		const rBtns = el('div', 'ma-filter-row');
		this.resultActionBtn = el('button', 'ma-btn ma-btn-primary', 'Race Again');
		const rBack = el('button', 'ma-btn', 'Showroom');
		blurClick(this.resultActionBtn, () => this.cb.onRestart());
		blurClick(rBack, () => this.cb.onReturnShowroom());
		rBtns.append(this.resultActionBtn, rBack);
		rCard.append(this.resultTitleEl, this.resultGrid, rBtns);
		this.resultModal.appendChild(rCard);
		this.root.appendChild(this.resultModal);

		// WebGL Error Fallback
		this.errorBox = el('div', 'ma-error ma-hidden');
		this.errorBox.setAttribute('role', 'alert');
		this.root.appendChild(this.errorBox);

		container.appendChild(this.root);
	}

	private makeTouchBtn(
		label: string,
		key: 'steerLeft' | 'steerRight' | 'brake' | 'nitro'
	): HTMLButtonElement {
		const b = el('button', 'ma-touch-btn', label);
		b.type = 'button';
		const down = (e: PointerEvent): void => {
			e.preventDefault();
			this.cb.onTouchInput(key, true);
		};
		const up = (e: PointerEvent): void => {
			e.preventDefault();
			this.cb.onTouchInput(key, false);
		};
		b.addEventListener('pointerdown', down);
		b.addEventListener('pointerup', up);
		b.addEventListener('pointercancel', up);
		b.addEventListener('pointerleave', up);
		return b;
	}

	public showError(message: string): void {
		this.errorBox.textContent = message;
		this.errorBox.classList.remove('ma-hidden');
		this.dashboard.classList.add('ma-hidden');
		this.hud.classList.add('ma-hidden');
	}

	public renderDashboard(save: MidnightApexSaveV1): void {
		this.walletEl.textContent = `$${save.cash.toLocaleString('en-US')}`;
		for (const [id, btn] of this.tabBtns.entries()) {
			btn.classList.toggle('active', id === this.activeTab);
		}
		this.endlessBestEl.textContent = `BEST ${save.endlessBestScore.toLocaleString('en-US')}`;
		this.showroomFooter.classList.toggle('ma-hidden', this.activeTab !== 'showroom');
		this.tray.classList.toggle('ma-hidden', this.activeTab === 'showroom');

		if (this.activeTab === 'showroom') this.renderDistrictGrid(save);
		else if (this.activeTab === 'garage') this.renderGarage(save);
		else if (this.activeTab === 'tuning') this.renderTuning(save);
		else this.renderRecords(save);
	}

	private renderDistrictGrid(save: MidnightApexSaveV1): void {
		this.districtGrid.textContent = '';
		for (let i = 0; i < DISTRICTS.length; i += 1) {
			const d = DISTRICTS[i];
			const locked = i > save.highestStageCleared;
			const rank = save.stageBestRanks[d.id];
			const card = el('div', `ma-card${locked ? ' locked' : ''}`);
			const head = el('div', 'ma-card-head');
			head.append(
				el('h3', 'ma-card-title', `${d.stage}. ${d.shortName}`),
				el(
					'span',
					`ma-badge${rank === 'S' ? ' ma-badge-amber' : ''}`,
					rank ? `RANK ${rank}` : d.weatherLabel
				)
			);
			const meta = el(
				'div',
				'ma-card-meta',
				`${d.targetKm.toFixed(1)} KM · ${d.boss ? d.boss.name : 'Sprint'} · $${d.rewardCash.toLocaleString()}`
			);
			const btn = el(
				'button',
				`ma-btn${!locked ? ' ma-btn-primary' : ''}`,
				locked ? `Clear Stage ${i}` : 'Launch Run'
			);
			btn.type = 'button';
			btn.disabled = locked;
			blurClick(btn, () => this.cb.onLaunch('campaign', i));
			card.append(head, meta, btn);
			this.districtGrid.appendChild(card);
		}
	}

	private renderGarage(save: MidnightApexSaveV1): void {
		this.tray.textContent = '';
		const head = el('div', 'ma-tray-head');
		const filters = el('div', 'ma-filter-row');
		const classes: (CarClass | 'ALL')[] = ['ALL', 'C', 'B', 'A', 'S', 'X'];
		for (const cls of classes) {
			const b = el('button', `ma-tab-btn${this.classFilter === cls ? ' active' : ''}`, cls);
			b.type = 'button';
			blurClick(b, () => {
				this.classFilter = cls;
				this.renderGarage(save);
			});
			filters.appendChild(b);
		}
		const livRow = el('div', 'ma-filter-row');
		for (const liv of LIVERIES) {
			const owned = save.unlockedLiveries.includes(liv.id);
			const active = save.selectedLivery === liv.id;
			const b = el(
				'button',
				`ma-btn${active ? ' ma-btn-primary' : ''}`,
				owned ? liv.label : `${liv.label} $${liv.cost}`
			);
			b.type = 'button';
			b.disabled = !owned && save.cash < liv.cost;
			blurClick(b, () => {
				if (owned) this.cb.onSelectLivery(liv.id);
				else this.cb.onBuyLivery(liv.id);
			});
			livRow.appendChild(b);
		}
		head.append(filters, livRow);
		this.tray.appendChild(head);

		const grid = el('div', 'ma-grid-cars');
		for (const car of CARS) {
			if (this.classFilter !== 'ALL' && car.carClass !== this.classFilter) continue;
			const owned = save.unlockedCarIds.includes(car.id);
			const selected = save.selectedCarId === car.id;
			const stageOk = save.highestStageCleared >= car.unlockStage;
			const card = el('div', `ma-card${selected ? ' selected' : !owned ? ' locked' : ''}`);
			const cHead = el('div', 'ma-card-head');
			cHead.append(
				el('h3', 'ma-card-title', car.shortName),
				el('span', 'ma-badge', `CLASS ${car.carClass}`)
			);
			const stats = el(
				'div',
				'ma-card-meta',
				`SPD ${car.topSpeed}/${car.boostSpeed} · HND ${car.handling} · HP ${car.hull}`
			);
			const perk = el('div', 'ma-card-meta', car.perk);
			const bar = el('div', 'ma-stat-bar');
			const fill = el('div', 'ma-stat-fill');
			fill.style.width = `${Math.min(100, Math.round((car.boostSpeed / 545) * 100))}%`;
			bar.appendChild(fill);

			let btnText = 'Equip';
			let disabled = false;
			if (selected) {
				btnText = 'Equipped';
				disabled = true;
			} else if (!owned) {
				if (car.bossUnlockOnly) {
					btnText = 'Beat Stage 6';
					disabled = true;
				} else if (!stageOk) {
					btnText = `Clear Stage ${car.unlockStage}`;
					disabled = true;
				} else {
					btnText = `Buy $${car.unlockCost.toLocaleString()}`;
					disabled = save.cash < car.unlockCost;
				}
			}
			const btn = el('button', `ma-btn${selected || owned ? ' ma-btn-primary' : ''}`, btnText);
			btn.type = 'button';
			btn.disabled = disabled;
			blurClick(btn, () => {
				if (owned) this.cb.onSelectCar(car.id);
				else this.cb.onBuyCar(car.id);
			});
			card.append(cHead, bar, stats, perk, btn);
			grid.appendChild(card);
		}
		this.tray.appendChild(grid);
	}

	private renderTuning(save: MidnightApexSaveV1): void {
		this.tray.textContent = '';
		const head = el('div', 'ma-tray-head');
		head.append(
			el('h3', 'ma-title', 'GARAGE UPGRADE CARDS'),
			el('span', 'ma-card-meta', `Equipped: ${getCarById(save.selectedCarId).name}`)
		);
		this.tray.appendChild(head);

		const grid = el('div', 'ma-grid-upgrades');
		for (const u of UPGRADES) {
			const tier = save.upgradeTiers[u.id] ?? 0;
			const cost = getUpgradeTierCost(u.id, tier);
			const maxed = cost === null;
			const card = el('div', `ma-card${maxed ? ' selected' : ''}`);
			const cHead = el('div', 'ma-card-head');
			cHead.append(
				el('h3', 'ma-card-title', u.name),
				el('span', 'ma-badge ma-badge-amber', `LV ${tier}/${u.maxTier}`)
			);
			const bar = el('div', 'ma-stat-bar');
			const fill = el('div', 'ma-stat-fill');
			fill.style.width = `${Math.round((tier / u.maxTier) * 100)}%`;
			bar.appendChild(fill);
			const meta = el('div', 'ma-card-meta', u.description);
			const btn = el(
				'button',
				`ma-btn${!maxed && save.cash >= cost ? ' ma-btn-primary' : ''}`,
				maxed ? 'MAXED' : `Upgrade $${cost.toLocaleString()}`
			);
			btn.type = 'button';
			btn.disabled = maxed || save.cash < cost;
			blurClick(btn, () => this.cb.onBuyUpgrade(u.id));
			card.append(cHead, bar, meta, btn);
			grid.appendChild(card);
		}
		this.tray.appendChild(grid);
	}

	private renderRecords(save: MidnightApexSaveV1): void {
		this.tray.textContent = '';
		const head = el('div', 'ma-tray-head');
		head.append(el('h3', 'ma-title', 'RECORDS & SETTINGS'));
		this.tray.appendChild(head);

		const camNames: Readonly<Record<CameraMode, string>> = {
			0: 'Chase',
			1: 'Hood',
			2: 'Low Pro'
		};
		const r1 = el('div', 'ma-settings-row');
		r1.append(el('span', 'ma-card-title', 'Default Camera'));
		const camBtn = el('button', 'ma-btn', camNames[save.settings.defaultCamera]);
		blurClick(camBtn, () => this.cb.onCycleCamera());
		r1.appendChild(camBtn);

		const r2 = el('div', 'ma-settings-row');
		r2.append(el('span', 'ma-card-title', 'Screen Shake'));
		const shakeBtn = el('button', 'ma-btn', save.settings.screenShake ? 'On' : 'Off');
		blurClick(shakeBtn, () => this.cb.onToggleShake());
		r2.appendChild(shakeBtn);

		const r3 = el('div', 'ma-settings-row');
		r3.append(
			el('span', 'ma-card-title', 'Campaign Best / Endless Best'),
			el(
				'span',
				'ma-wallet',
				`${save.campaignBestScore.toLocaleString()} / ${save.endlessBestScore.toLocaleString()}`
			)
		);
		const r4 = el('div', 'ma-settings-row');
		r4.append(
			el('span', 'ma-card-title', 'Total Takedowns / Cars Owned'),
			el('span', 'ma-badge', `${save.totalTakedowns} KO · ${save.unlockedCarIds.length}/10 CARS`)
		);
		this.tray.append(r1, r2, r3, r4);
	}

	public syncScreen(sim: MidnightApexSim, save: MidnightApexSaveV1, dt: number): void {
		const isShowroom = sim.screen === 'showroom';
		const isHud = sim.screen === 'racing' || sim.screen === 'paused';
		this.dashboard.classList.toggle('ma-hidden', !isShowroom);
		this.hud.classList.toggle('ma-hidden', !isHud);
		this.touchBar.classList.toggle('ma-hidden', sim.screen !== 'racing');
		this.pauseModal.classList.toggle('ma-hidden', sim.screen !== 'paused');
		this.perkModal.classList.toggle('ma-hidden', sim.screen !== 'perk-draft');
		this.resultModal.classList.toggle(
			'ma-hidden',
			sim.screen !== 'gameover' && sim.screen !== 'victory'
		);

		if (sim.screen === 'perk-draft' && this.perkGrid.childElementCount !== sim.perkChoices.length) {
			this.perkGrid.textContent = '';
			for (const id of sim.perkChoices) {
				const pk = getRunPerkById(id);
				if (!pk) continue;
				const card = el('div', 'ma-card');
				card.append(
					el('span', 'ma-badge ma-badge-amber', pk.tag),
					el('h4', 'ma-card-title', pk.name),
					el('div', 'ma-card-meta', pk.description)
				);
				const btn = el('button', 'ma-btn ma-btn-primary', pk.statTag);
				blurClick(btn, () => this.cb.onPickPerk(pk.id));
				card.appendChild(btn);
				this.perkGrid.appendChild(card);
			}
		}

		if (sim.screen === 'gameover' || sim.screen === 'victory') {
			this.resultTitleEl.textContent =
				sim.screen === 'victory' ? 'CAMPAIGN COMPLETE' : 'RUN TERMINATED';
			this.resultActionBtn.textContent =
				sim.screen === 'victory' ? 'Replay District' : 'Race Again';
			this.resultGrid.textContent = '';
			const items: [string, string][] = [
				['SCORE', Math.floor(sim.score).toLocaleString()],
				['RANK GRADE', sim.lastRank],
				['TOP SPEED', `${Math.round(sim.topSpeedKmh)} KM/H`],
				['CASH EARNED', `+$${Math.floor(sim.runCash).toLocaleString()}`],
				['NEAR MISS / KO', `${sim.nearMissCount} / ${sim.takedowns}`],
				['DISTRICT', getDistrictByIndex(sim.stageIndex).shortName]
			];
			for (const [k, v] of items) {
				const box = el('div', 'ma-card');
				box.append(el('div', 'ma-hud-label', k), el('div', 'ma-card-title', v));
				this.resultGrid.appendChild(box);
			}
			void save;
		}

		if (!isHud) return;
		const hullPct = Math.max(0, Math.round((sim.hull / sim.maxHull) * 100));
		this.hullPctEl.textContent = `${hullPct}%`;
		this.hullFillEl.style.width = `${hullPct}%`;
		this.hullFillEl.style.background = hullPct < 30 ? 'var(--ma-crimson)' : 'var(--ma-emerald)';
		this.heatEl.textContent = '★'.repeat(sim.heat) + '☆'.repeat(5 - sim.heat);

		this.bossWrap.classList.toggle('ma-hidden', !sim.boss.active);
		if (sim.boss.active) {
			this.bossTitleEl.textContent = `${sim.boss.name} · P${sim.boss.phase}`;
			this.bossFillEl.style.width = `${Math.max(0, Math.round((sim.boss.hp / sim.boss.maxHp) * 100))}%`;
		}

		this.scoreEl.textContent = Math.floor(sim.score).toLocaleString();
		this.comboEl.classList.toggle('ma-hidden', sim.combo <= 0);
		if (sim.combo > 0) this.comboEl.textContent = `NEAR MISS ×${sim.combo}`;

		const nPct = Math.max(0, Math.round((sim.nitro / sim.stats.maxNitro) * 100));
		this.nitroPctEl.textContent = `${nPct}%`;
		this.nitroFillEl.style.width = `${nPct}%`;
		this.distEl.textContent = `${sim.distanceKm.toFixed(2)} KM`;
		this.takedownsEl.textContent = `KO ${sim.takedowns}`;
		this.speedEl.textContent = `${Math.round(sim.speedKmh)} KM/H`;
		this.gearEl.textContent = `G${sim.gear}`;
		this.gadgetBtnEl.textContent =
			sim.empCooldown > 0 ? `EMP ${Math.ceil(sim.empCooldown)}S` : 'EMP [E]';

		if (sim.events.calloutCount > 0) {
			const c = sim.callouts[0];
			this.calloutEl.textContent = c.text;
			this.calloutEl.classList.remove('ma-hidden');
			this.calloutTimer = 1.1;
		} else if (this.calloutTimer > 0) {
			this.calloutTimer -= dt;
			if (this.calloutTimer <= 0) this.calloutEl.classList.add('ma-hidden');
		}
	}

	public dispose(): void {
		this.root.remove();
	}
}
