import {
	DIFFICULTIES,
	DIFFICULTY_ORDER,
	MODULES,
	MODULE_ORDER,
	SHIP_CLASSES,
	SHIP_ORDER,
	SHOP_UPGRADES,
	SHOP_UPGRADE_ORDER
} from '#lib/games/nebula-dash/game/catalog.js';
import { formatDailyLabel } from '#lib/games/nebula-dash/game/engine-spawn.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import { evaluateNebulaMedal } from '#lib/games/nebula-dash/game/rules.js';
import type {
	DifficultyId,
	NebulaPhase,
	PlayerState,
	ShipClassId
} from '#lib/games/nebula-dash/game/types.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import { createSpriteDataUri } from '#lib/games/nebula-dash/renderer/svg-defs.js';

export interface NebulaModalCallbacks {
	readonly onDeploy: (difficulty: DifficultyId, ship: ShipClassId, dailyMode: boolean) => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onMainMenu: () => void;
	readonly onContinueEndless: () => void;
}

function node<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	el.className = className;
	if (text !== undefined) el.textContent = text;
	return el;
}

export class NebulaModals {
	readonly menuOverlay: HTMLDivElement;
	readonly pauseOverlay: HTMLDivElement;
	readonly resultOverlay: HTMLDivElement;

	private selectedShip: ShipClassId = 'valkyrie';
	private selectedDiff: DifficultyId = 'ace';
	private dailyMode = false;
	private readonly dailyBtn: HTMLButtonElement;
	private readonly pauseMetaEl: HTMLParagraphElement;
	private readonly pauseLoadoutEl: HTMLDivElement;
	private readonly shipBtns: Map<ShipClassId, HTMLButtonElement> = new Map();
	private readonly diffBtns: Map<DifficultyId, HTMLButtonElement> = new Map();
	private readonly diffBestEls: Map<DifficultyId, HTMLSpanElement> = new Map();

	private readonly resultKicker: HTMLParagraphElement;
	private readonly resultTitle: HTMLHeadingElement;
	private readonly resultScore: HTMLSpanElement;
	private readonly resultMedal: HTMLSpanElement;
	private readonly resultStats: HTMLDivElement;
	private readonly endlessBtn: HTMLButtonElement;
	private lastResultKey = '';

	constructor(host: HTMLElement, callbacks: NebulaModalCallbacks) {
		// START MENU
		this.menuOverlay = node(
			'div',
			'absolute inset-0 z-30 flex items-center justify-center bg-black/62 p-4 backdrop-blur-xs'
		);
		this.menuOverlay.dataset.testid = 'nebula-menu-overlay';
		const menuCard = node(
			'div',
			'flex max-h-[92vh] w-full max-w-3xl flex-col gap-5 overflow-y-auto border border-(--ka-border) bg-(--ka-surface)/96 p-5 text-(--ka-ink) sm:p-7'
		);

		const titleWrap = node('div', 'space-y-1.5 border-b border-(--ka-border) pb-4');
		titleWrap.append(
			node(
				'p',
				'text-[11px] font-semibold tracking-[0.16em] text-[#68c3c9] uppercase',
				'Side Quest · Tactical Bullet-Hell'
			),
			node('h1', 'text-2xl font-semibold tracking-tight sm:text-3xl', 'Nebula Dash'),
			node(
				'p',
				'max-w-xl text-sm text-(--ka-ink-secondary)',
				'Pilot three hot-swappable starfighters through six escalating sectors and three capital bosses.'
			)
		);

		const shipSection = node('section', 'space-y-2');
		shipSection.append(
			node(
				'h2',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Starting Fighter'
			)
		);
		const shipGrid = node('div', 'grid grid-cols-1 gap-2.5 sm:grid-cols-3');
		for (const id of SHIP_ORDER) {
			const spec = SHIP_CLASSES[id];
			const btn = node(
				'button',
				'flex flex-col items-start gap-2 border border-(--ka-border) bg-(--ka-subtle) p-3.5 text-left transition hover:border-(--ka-border-strong)'
			);
			btn.dataset.testid = `nebula-ship-${id}`;
			const head = node('div', 'flex w-full items-center gap-2.5');
			const img = document.createElement('img');
			img.src = createSpriteDataUri(spec.sprite);
			img.alt = spec.name;
			img.className = 'h-9 w-9 shrink-0 object-contain';
			const meta = node('div', 'min-w-0');
			meta.append(
				node('div', 'truncate text-sm font-semibold', spec.shortName),
				node('div', 'truncate text-[11px] text-(--ka-ink-muted)', `${spec.key} · ${spec.role}`)
			);
			head.append(img, meta);
			btn.append(
				head,
				node('p', 'text-[11px] leading-relaxed text-(--ka-ink-secondary)', spec.desc)
			);
			btn.addEventListener('click', () => {
				this.selectedShip = id;
				this.refreshSelectionStyles();
				btn.blur();
			});
			this.shipBtns.set(id, btn);
			shipGrid.append(btn);
		}
		shipSection.append(shipGrid);

		const diffSection = node('section', 'space-y-2');
		diffSection.append(
			node(
				'h2',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Difficulty'
			)
		);
		const diffGrid = node('div', 'grid grid-cols-1 gap-2.5 sm:grid-cols-3');
		for (const id of DIFFICULTY_ORDER) {
			const spec = DIFFICULTIES[id];
			const btn = node(
				'button',
				'flex flex-col items-start gap-1 border border-(--ka-border) bg-(--ka-subtle) p-3 text-left transition hover:border-(--ka-border-strong)'
			);
			btn.dataset.testid = `nebula-diff-${id}`;
			const top = node('div', 'flex w-full items-center justify-between gap-2');
			top.append(node('span', 'text-sm font-semibold', spec.label));
			const bestEl = node('span', 'font-mono text-[11px] text-(--ka-ink-muted)', 'Best 0');
			top.append(bestEl);
			btn.append(top, node('p', 'text-[11px] leading-snug text-(--ka-ink-secondary)', spec.desc));
			btn.addEventListener('click', () => {
				this.selectedDiff = id;
				this.refreshSelectionStyles();
				btn.blur();
			});
			this.diffBtns.set(id, btn);
			this.diffBestEls.set(id, bestEl);
			diffGrid.append(btn);
		}
		diffSection.append(diffGrid);

		const footer = node(
			'div',
			'flex flex-wrap items-center justify-between gap-3 border-t border-(--ka-border) pt-4'
		);
		footer.append(
			node(
				'p',
				'text-[11px] text-(--ka-ink-muted)',
				'WASD / Drag · Space Dash · E EMP · 1-3 / Q Swap · T Auto-Fire'
			)
		);
		const actionWrap = node('div', 'flex items-center gap-2');
		this.dailyBtn = node(
			'button',
			'border border-(--ka-border) bg-(--ka-subtle) px-3 py-2.5 text-xs font-semibold text-(--ka-ink-secondary) transition hover:border-(--ka-border-strong)',
			`Daily Op · ${formatDailyLabel()}`
		);
		this.dailyBtn.dataset.testid = 'nebula-daily-toggle';
		this.dailyBtn.dataset.active = 'false';
		this.dailyBtn.addEventListener('click', () => {
			this.dailyMode = !this.dailyMode;
			this.dailyBtn.dataset.active = this.dailyMode ? 'true' : 'false';
			this.dailyBtn.style.borderColor = this.dailyMode ? '#68c3c9' : '';
			this.dailyBtn.style.color = this.dailyMode ? '#68c3c9' : '';
			this.dailyBtn.blur();
		});
		const deployBtn = node(
			'button',
			'border border-[#136f75] bg-[#136f75] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0f595e]',
			'Deploy'
		);
		deployBtn.dataset.testid = 'nebula-deploy-btn';
		deployBtn.addEventListener('click', () => {
			callbacks.onDeploy(this.selectedDiff, this.selectedShip, this.dailyMode);
			deployBtn.blur();
		});
		actionWrap.append(this.dailyBtn, deployBtn);
		footer.append(actionWrap);
		menuCard.append(titleWrap, shipSection, diffSection, footer);
		this.menuOverlay.append(menuCard);

		// PAUSE OVERLAY
		this.pauseOverlay = node(
			'div',
			'absolute inset-0 z-30 hidden items-center justify-center bg-black/58 p-4 backdrop-blur-xs'
		);
		this.pauseOverlay.dataset.testid = 'nebula-pause-overlay';
		const pauseCard = node(
			'div',
			'flex w-full max-w-sm flex-col gap-3 border border-(--ka-border) bg-(--ka-surface) p-6 text-center text-(--ka-ink)'
		);
		pauseCard.append(
			node(
				'p',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Suspended'
			),
			node('h2', 'text-xl font-semibold', 'Flight Paused')
		);
		this.pauseMetaEl = node('p', 'font-mono text-[11px] text-(--ka-ink-secondary)', '');
		this.pauseLoadoutEl = node(
			'div',
			'flex flex-wrap justify-center gap-1 border-y border-(--ka-border) py-2.5 empty:hidden'
		);
		this.pauseLoadoutEl.dataset.testid = 'nebula-pause-loadout';
		pauseCard.append(this.pauseMetaEl, this.pauseLoadoutEl);
		const resumeBtn = node(
			'button',
			'mt-2 border border-[#136f75] bg-[#136f75] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0f595e]',
			'Resume'
		);
		resumeBtn.dataset.testid = 'nebula-resume-btn';
		resumeBtn.addEventListener('click', () => {
			callbacks.onResume();
			resumeBtn.blur();
		});
		const pRestartBtn = node(
			'button',
			'border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-sm font-medium hover:border-(--ka-border-strong)',
			'Restart Sortie'
		);
		pRestartBtn.addEventListener('click', () => {
			callbacks.onRestart();
			pRestartBtn.blur();
		});
		const pMenuBtn = node(
			'button',
			'border border-(--ka-border) bg-(--ka-canvas) px-4 py-2 text-sm font-medium text-(--ka-ink-secondary) hover:text-(--ka-ink)',
			'Main Menu'
		);
		pMenuBtn.addEventListener('click', () => {
			callbacks.onMainMenu();
			pMenuBtn.blur();
		});
		pauseCard.append(resumeBtn, pRestartBtn, pMenuBtn);
		this.pauseOverlay.append(pauseCard);

		// GAME OVER / VICTORY
		this.resultOverlay = node(
			'div',
			'absolute inset-0 z-30 hidden items-center justify-center bg-black/68 p-4 backdrop-blur-xs'
		);
		this.resultOverlay.dataset.testid = 'nebula-result-overlay';
		const resCard = node(
			'div',
			'flex w-full max-w-md flex-col gap-4 border border-(--ka-border) bg-(--ka-surface) p-6 text-(--ka-ink)'
		);
		const resHead = node('div', 'space-y-1 border-b border-(--ka-border) pb-3');
		this.resultKicker = node(
			'p',
			'text-[11px] font-semibold tracking-[0.14em] text-[#68c3c9] uppercase',
			''
		);
		this.resultTitle = node('h2', 'text-2xl font-semibold tracking-tight', '');
		resHead.append(this.resultKicker, this.resultTitle);

		const scoreRow = node('div', 'flex items-baseline justify-between gap-3');
		this.resultScore = node('span', 'font-mono text-3xl font-semibold tracking-tight', '0');
		this.resultMedal = node(
			'span',
			'border border-(--ka-border) bg-(--ka-subtle) px-2.5 py-1 text-[11px] font-semibold tracking-wider uppercase',
			'NONE'
		);
		scoreRow.append(this.resultScore, this.resultMedal);

		this.resultStats = node(
			'div',
			'grid grid-cols-2 gap-2 border-y border-(--ka-border) py-3 text-xs'
		);

		const resActions = node('div', 'flex flex-wrap gap-2.5');
		this.endlessBtn = node(
			'button',
			'hidden flex-1 border border-[#136f75] bg-[#136f75] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0f595e]',
			'Continue Endless'
		);
		this.endlessBtn.dataset.testid = 'nebula-endless-btn';
		this.endlessBtn.addEventListener('click', () => {
			callbacks.onContinueEndless();
			this.endlessBtn.blur();
		});
		const retryBtn = node(
			'button',
			'flex-1 border border-(--ka-border-strong) bg-(--ka-cta-bg) px-4 py-2 text-sm font-semibold text-(--ka-cta-ink) hover:bg-(--ka-cta-hover)',
			'Deploy Again'
		);
		retryBtn.dataset.testid = 'nebula-retry-btn';
		retryBtn.addEventListener('click', () => {
			callbacks.onRestart();
			retryBtn.blur();
		});
		const menuBtn = node(
			'button',
			'border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-sm font-medium hover:border-(--ka-border-strong)',
			'Menu'
		);
		menuBtn.addEventListener('click', () => {
			callbacks.onMainMenu();
			menuBtn.blur();
		});
		resActions.append(this.endlessBtn, retryBtn, menuBtn);

		resCard.append(resHead, scoreRow, this.resultStats, resActions);
		this.resultOverlay.append(resCard);

		host.append(this.menuOverlay, this.pauseOverlay, this.resultOverlay);
		this.refreshSelectionStyles();
	}

	getSelection(): { difficulty: DifficultyId; ship: ShipClassId; dailyMode: boolean } {
		return { difficulty: this.selectedDiff, ship: this.selectedShip, dailyMode: this.dailyMode };
	}

	setSelection(difficulty: DifficultyId, ship: ShipClassId): void {
		this.selectedDiff = difficulty;
		this.selectedShip = ship;
		this.refreshSelectionStyles();
	}

	private refreshSelectionStyles(): void {
		for (const [id, btn] of this.shipBtns.entries()) {
			const active = id === this.selectedShip;
			btn.style.borderColor = active ? '#68c3c9' : '';
			btn.dataset.selected = active ? 'true' : 'false';
		}
		for (const [id, btn] of this.diffBtns.entries()) {
			const active = id === this.selectedDiff;
			btn.style.borderColor = active ? '#68c3c9' : '';
			btn.dataset.selected = active ? 'true' : 'false';
		}
	}

	sync(
		phase: NebulaPhase,
		summary: NebulaRunSummary,
		player: PlayerState,
		save: NebulaSaveData
	): void {
		const isMenu = phase === 'menu';
		const isPaused = phase === 'paused';
		const isResult = phase === 'gameover' || phase === 'victory';

		this.menuOverlay.classList.toggle('hidden', !isMenu);
		this.menuOverlay.classList.toggle('flex', isMenu);
		this.pauseOverlay.classList.toggle('hidden', !isPaused);
		this.pauseOverlay.classList.toggle('flex', isPaused);
		this.resultOverlay.classList.toggle('hidden', !isResult);
		this.resultOverlay.classList.toggle('flex', isResult);

		if (isPaused) {
			const modeTag = summary.dailyMode ? 'Daily Op' : DIFFICULTIES[summary.difficulty].label;
			this.pauseMetaEl.textContent = `${modeTag} · Sector ${summary.sectorNum} · W${summary.waveNum}/${summary.waveTotal}`;
			this.pauseLoadoutEl.replaceChildren();
			for (let i = 0; i < MODULE_ORDER.length; i += 1) {
				const id = MODULE_ORDER[i];
				const r = player.modules[id];
				if (r <= 0) continue;
				this.pauseLoadoutEl.append(
					node(
						'span',
						'border border-[#68c3c9]/45 bg-(--ka-subtle) px-2 py-0.5 text-[10px] font-medium text-[#68c3c9]',
						`${MODULES[id].name} R${r}`
					)
				);
			}
			for (let i = 0; i < SHOP_UPGRADE_ORDER.length; i += 1) {
				const id = SHOP_UPGRADE_ORDER[i];
				const lvl = player.shopLevels[id];
				if (lvl <= 0 || id === 'repair') continue;
				this.pauseLoadoutEl.append(
					node(
						'span',
						'border border-(--ka-border) bg-(--ka-canvas) px-2 py-0.5 text-[10px] font-medium text-(--ka-ink-secondary)',
						`${SHOP_UPGRADES[id].name} L${lvl}`
					)
				);
			}
			return;
		}

		if (isMenu) {
			for (const id of DIFFICULTY_ORDER) {
				const el = this.diffBestEls.get(id);
				if (el) el.textContent = `Best ${save.records[id].bestScore.toLocaleString()}`;
			}
			return;
		}
		if (!isResult) {
			this.lastResultKey = '';
			return;
		}

		const key = `${phase}|${summary.score}|${summary.kills}|${summary.bossesDefeated}`;
		if (key === this.lastResultKey) return;
		this.lastResultKey = key;

		const isWin = phase === 'victory';
		this.resultKicker.textContent = isWin
			? `${DIFFICULTIES[summary.difficulty].label} · Campaign Cleared`
			: `${DIFFICULTIES[summary.difficulty].label} · Sector ${summary.sectorNum}`;
		this.resultTitle.textContent = isWin ? 'Singularity Neutralized' : 'Signal Lost';
		this.resultScore.textContent = summary.score.toLocaleString();
		this.resultMedal.textContent = evaluateNebulaMedal(
			summary.score,
			summary.difficulty
		).toUpperCase();
		this.endlessBtn.classList.toggle('hidden', !isWin);

		this.resultStats.replaceChildren();
		const rows: [string, string][] = [
			['Kills', String(summary.kills)],
			['Bosses', String(summary.bossesDefeated)],
			['Max Combo', `×${summary.maxCombo.toFixed(1)}`],
			['Graze Bonus', String(summary.grazeCount)]
		];
		for (const [label, val] of rows) {
			const cell = node('div', 'flex items-center justify-between gap-2');
			cell.append(
				node('span', 'text-(--ka-ink-muted)', label),
				node('span', 'font-mono font-semibold', val)
			);
			this.resultStats.append(cell);
		}
	}

	destroy(): void {
		this.menuOverlay.remove();
		this.pauseOverlay.remove();
		this.resultOverlay.remove();
	}
}
