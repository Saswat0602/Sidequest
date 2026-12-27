import type { DifficultyTier, GameMode, LevelDef } from '#lib/games/space-waves/game/types.js';
import {
	createSwSpriteDataUri,
	type SwUiSpriteKey
} from '#lib/games/space-waves/renderer/svg-defs.js';
import { blurButton } from '#lib/games/space-waves/renderer/sw-theme.js';
import { SW_WORLDS } from '#lib/games/space-waves/renderer/theme-palettes.js';

export interface SwMenuViewModel {
	readonly diamonds: number;
	readonly unlockedWorlds: readonly string[];
	readonly classicBestPct: Readonly<Record<string, number>>;
	readonly classicCleanClear: Readonly<Record<string, boolean>>;
	readonly levels: readonly LevelDef[];
	readonly activeMode: GameMode;
	readonly activeLevel: LevelDef;
	readonly reducedFlash: boolean;
	readonly sfxVol: number;
	readonly endlessBestMeters: number;
	readonly progressPct?: number;
	readonly practiceFlagsLeft?: number;
}

export interface SwMenuCallbacks {
	readonly onSelectLevel: (level: LevelDef, mode: GameMode) => void;
	readonly onStartEndless: () => void;
	readonly onStartRace: (level: LevelDef) => void;
	readonly onUnlockWorld: (worldId: string) => void;
	readonly onTogglePractice: () => void;
	readonly onToggleReducedFlash: () => void;
	readonly onSetSfxVolume: (vol: number) => void;
	readonly onResume: () => void;
	readonly onRetry: () => void;
	readonly onOpenStages: () => void;
	readonly onGoHome?: () => void;
	readonly onNextStage?: () => void;
	readonly onOpenShop?: () => void;
}

function difficultyBadgeKey(diff: DifficultyTier): SwUiSpriteKey {
	switch (diff) {
		case 'green':
			return 'badge_green';
		case 'yellow':
			return 'badge_yellow';
		case 'orange':
			return 'badge_orange';
		case 'red':
			return 'badge_red';
		default:
			return 'badge_purple';
	}
}

function makeBtn(label: string, cls: string, onClick: () => void): HTMLButtonElement {
	const btn = document.createElement('button');
	btn.type = 'button';
	btn.className = cls;
	btn.textContent = label;
	btn.addEventListener('click', () => {
		blurButton(btn);
		onClick();
	});
	return btn;
}

/**
 * Flat `--ka-*` overlay manager for Stage Select, Pause, Crash, and Win screens.
 */
export class SpaceWavesMenus {
	public readonly root: HTMLDivElement;
	private readonly callbacks: SwMenuCallbacks;
	private selectedWorldId = 'world1';
	private crashShownAtMs = 0;

	constructor(callbacks: SwMenuCallbacks) {
		this.callbacks = callbacks;
		this.root = document.createElement('div');
		this.root.className = 'sw-overlay';
		this.root.style.display = 'none';
		this.root.addEventListener('click', (e) => {
			if (
				e.target === this.root &&
				this.root.dataset.testid === 'sw-crash-overlay' &&
				performance.now() - this.crashShownAtMs >= 200
			) {
				this.callbacks.onRetry();
			}
		});
	}

	public hide(): void {
		this.root.style.display = 'none';
		this.root.replaceChildren();
	}

	public showStages(vm: SwMenuViewModel): void {
		this.root.style.display = 'flex';
		this.root.dataset.testid = 'sw-menu-overlay';
		const panel = document.createElement('div');
		panel.className = 'sw-panel';

		const header = document.createElement('div');
		header.className = 'sw-panel-header';
		const titleBox = document.createElement('div');
		const h2 = document.createElement('h2');
		h2.className = 'sw-title';
		h2.textContent = 'Space Waves';
		const sub = document.createElement('p');
		sub.className = 'sw-subtitle';
		sub.textContent = `${vm.diamonds} ◆ · Endless Best ${vm.endlessBestMeters} m`;
		titleBox.append(h2, sub);

		const topActions = document.createElement('div');
		topActions.className = 'sw-actions';
		topActions.append(makeBtn('Endless', 'sw-btn', () => this.callbacks.onStartEndless()));
		topActions.append(makeBtn('Race', 'sw-btn', () => this.callbacks.onStartRace(vm.activeLevel)));
		if (this.callbacks.onOpenShop) {
			const openShop = this.callbacks.onOpenShop;
			topActions.append(makeBtn('Shop', 'sw-btn', () => openShop()));
		}
		topActions.append(makeBtn('Close', 'sw-btn', () => this.hide()));
		header.append(titleBox, topActions);

		const tabs = document.createElement('div');
		tabs.className = 'sw-tabs';
		for (const world of SW_WORLDS) {
			const locked = world.unlockCostDiamonds > 0 && !vm.unlockedWorlds.includes(world.id);
			const label = locked ? `${world.name} (${world.unlockCostDiamonds} ◆)` : world.name;
			const tab = makeBtn(
				label,
				world.id === this.selectedWorldId ? 'sw-btn sw-tab-active' : 'sw-btn',
				() => {
					this.selectedWorldId = world.id;
					this.showStages(vm);
				}
			);
			tabs.appendChild(tab);
		}

		panel.append(header, tabs);

		const world = SW_WORLDS.find((w) => w.id === this.selectedWorldId) ?? SW_WORLDS[0];
		const isLocked = world.unlockCostDiamonds > 0 && !vm.unlockedWorlds.includes(world.id);

		if (isLocked) {
			const lockBox = document.createElement('div');
			lockBox.className = 'sw-panel-header';
			const info = document.createElement('div');
			const msg = document.createElement('p');
			msg.className = 'sw-title';
			msg.textContent = `${world.name} Locked`;
			const cost = document.createElement('p');
			cost.className = 'sw-subtitle';
			cost.textContent = `Requires ${world.unlockCostDiamonds} ◆ to unlock permanently.`;
			info.append(msg, cost);

			const canAfford = vm.diamonds >= world.unlockCostDiamonds;
			const unlockBtn = makeBtn(
				canAfford ? `Unlock (${world.unlockCostDiamonds} ◆)` : 'Not enough ◆',
				canAfford ? 'sw-btn sw-btn-accent' : 'sw-btn',
				() => {
					if (canAfford) this.callbacks.onUnlockWorld(world.id);
				}
			);
			unlockBtn.disabled = !canAfford;
			lockBox.append(info, unlockBtn);
			panel.appendChild(lockBox);
		} else {
			const grid = document.createElement('div');
			grid.className = 'sw-grid';
			const worldLevels = vm.levels.filter((l) => l.worldId === world.id);
			for (const level of worldLevels) {
				const card = document.createElement('button');
				card.type = 'button';
				card.className = 'sw-level-card';
				card.addEventListener('click', () => {
					blurButton(card);
					this.callbacks.onSelectLevel(level, 'classic');
				});

				const top = document.createElement('div');
				top.className = 'sw-level-top';
				const idx = document.createElement('span');
				idx.className = 'sw-level-meta';
				idx.textContent = `#${String(level.index).padStart(2, '0')} · ${level.difficulty.toUpperCase()}`;
				const img = document.createElement('img');
				img.className = 'sw-level-badge';
				img.alt = `${level.difficulty} difficulty`;
				img.src = createSwSpriteDataUri(difficultyBadgeKey(level.difficulty));
				top.append(idx, img);

				const name = document.createElement('div');
				name.className = 'sw-level-name';
				name.textContent = level.name;

				const pb = vm.classicBestPct[level.id] ?? 0;
				const clean = vm.classicCleanClear[level.id] === true;
				const meta = document.createElement('div');
				meta.className = 'sw-level-meta';
				meta.textContent = clean ? `PB 100% · Clean` : `PB ${pb}%`;

				card.append(top, name, meta);
				grid.appendChild(card);
			}
			panel.appendChild(grid);
		}

		this.root.replaceChildren(panel);
	}

	public showPause(vm: SwMenuViewModel): void {
		this.root.style.display = 'flex';
		this.root.dataset.testid = 'sw-pause-overlay';
		const panel = document.createElement('div');
		panel.className = 'sw-panel sw-panel-narrow';
		panel.style.alignItems = 'center';

		const title = document.createElement('h2');
		title.className = 'sw-pause-title';
		title.textContent =
			vm.activeMode === 'endless'
				? 'ENDLESS'
				: `LEVEL ${vm.activeLevel.index} · ${vm.activeLevel.name.toUpperCase()}`;

		const pct = Math.max(0, Math.min(100, Math.round(vm.progressPct ?? 0)));
		const bar = document.createElement('div');
		bar.className = 'sw-pause-bar';
		const fill = document.createElement('div');
		fill.className = 'sw-pause-bar-fill';
		fill.style.width = `${pct}%`;
		const pctLbl = document.createElement('span');
		pctLbl.className = 'sw-pause-bar-label';
		pctLbl.textContent = `${pct}%`;
		bar.append(fill, pctLbl);

		const resumeBtn = makeBtn('Resume', 'sw-btn sw-btn-accent sw-pause-resume', () =>
			this.callbacks.onResume()
		);

		const bottomRow = document.createElement('div');
		bottomRow.className = 'sw-pause-grid';
		bottomRow.append(
			makeBtn('HOME', 'sw-btn', () => {
				if (this.callbacks.onGoHome) this.callbacks.onGoHome();
				else this.callbacks.onOpenStages();
			}),
			makeBtn(
				vm.activeMode === 'practice' ? `PRACTICE: ON` : `PRACTICE (${vm.practiceFlagsLeft ?? 5})`,
				vm.activeMode === 'practice' ? 'sw-btn sw-btn-flag-add' : 'sw-btn',
				() => this.callbacks.onTogglePractice()
			),
			makeBtn('Restart', 'sw-btn', () => this.callbacks.onRetry())
		);

		const volRow = document.createElement('label');
		volRow.className = 'sw-stat-row';
		volRow.style.width = '100%';
		volRow.style.alignItems = 'center';
		const volLabel = document.createElement('span');
		volLabel.textContent = `SFX Volume (${Math.round(vm.sfxVol * 100)}%)`;
		const volInput = document.createElement('input');
		volInput.type = 'range';
		volInput.min = '0';
		volInput.max = '100';
		volInput.value = String(Math.round(vm.sfxVol * 100));
		volInput.ariaLabel = 'SFX Volume';
		volInput.addEventListener('input', () => {
			const v = Number(volInput.value) / 100;
			volLabel.textContent = `SFX Volume (${Math.round(v * 100)}%)`;
			this.callbacks.onSetSfxVolume(v);
		});
		volRow.append(volLabel, volInput);

		panel.append(title, bar, resumeBtn, bottomRow, volRow);
		this.root.replaceChildren(panel);
	}

	public showCrash(
		levelName: string,
		crashPct: number,
		meters: number,
		mode: GameMode,
		diamondsEarned: number,
		attempt: number,
		endlessBest = 0
	): void {
		this.root.style.display = 'flex';
		this.root.dataset.testid = 'sw-crash-overlay';
		this.crashShownAtMs = performance.now();
		const panel = document.createElement('div');
		panel.className = 'sw-panel sw-panel-narrow';

		const header = document.createElement('div');
		header.className = 'sw-panel-header';
		const h2 = document.createElement('h2');
		h2.className = 'sw-title';
		h2.textContent = mode === 'endless' ? `${meters} m` : `Crashed at ${crashPct}%`;
		const sub = document.createElement('span');
		sub.className = 'sw-subtitle';
		sub.textContent =
			mode === 'endless'
				? `Best ${endlessBest} m · Attempt ${attempt}`
				: `${levelName} · Attempt ${attempt}`;
		header.append(h2, sub);

		const stat = document.createElement('div');
		stat.className = 'sw-stat-row';
		const l = document.createElement('span');
		l.textContent = 'Run Diamonds';
		const r = document.createElement('span');
		r.textContent = `+${diamondsEarned} ◆`;
		stat.append(l, r);

		const actions = document.createElement('div');
		actions.className = 'sw-actions';
		actions.append(
			makeBtn('Retry [Space / R]', 'sw-btn sw-btn-accent', () => this.callbacks.onRetry()),
			makeBtn('Stages', 'sw-btn', () => this.callbacks.onOpenStages())
		);

		panel.append(header, stat, actions);
		this.root.replaceChildren(panel);
	}

	public showWin(
		levelName: string,
		mode: GameMode,
		diamondsEarned: number,
		attempt: number,
		isClean: boolean,
		racePlace?: number,
		xpInfo?: {
			readonly xpGained: number;
			readonly level: number;
			readonly progress01: number;
			readonly unlockedLabels: readonly string[];
		}
	): void {
		this.root.style.display = 'flex';
		this.root.dataset.testid = 'sw-win-overlay';
		const panel = document.createElement('div');
		panel.className = 'sw-panel sw-panel-narrow';

		const header = document.createElement('div');
		header.className = 'sw-panel-header';
		const h2 = document.createElement('h2');
		h2.className = 'sw-title';
		h2.textContent =
			mode === 'race' && racePlace
				? `Finished #${racePlace} / 6`
				: isClean
					? '100% Clean Clear'
					: 'Stage Complete';
		const sub = document.createElement('span');
		sub.className = 'sw-subtitle';
		sub.textContent = `${levelName} · ${mode.toUpperCase()} · ATT ${attempt}`;
		header.append(h2, sub);

		const stat = document.createElement('div');
		stat.className = 'sw-stat-row';
		const l = document.createElement('span');
		l.textContent = 'Diamonds Earned';
		const r = document.createElement('span');
		r.textContent = `+${diamondsEarned} ◆`;
		stat.append(l, r);

		panel.append(header, stat);
		if (xpInfo && xpInfo.xpGained > 0) {
			const xpRow = document.createElement('div');
			xpRow.className = 'sw-stat-row';
			const xl = document.createElement('span');
			xl.textContent = `Pilot LV.${xpInfo.level}`;
			const xr = document.createElement('span');
			xr.textContent = `+${xpInfo.xpGained} XP`;
			xpRow.append(xl, xr);
			panel.appendChild(xpRow);
			if (xpInfo.unlockedLabels.length > 0) {
				const banner = document.createElement('div');
				banner.className = 'sw-ready-hint';
				banner.style.fontSize = '11px';
				banner.textContent = `UNLOCKED: ${xpInfo.unlockedLabels.join(', ')}`;
				panel.appendChild(banner);
			}
		}

		const actions = document.createElement('div');
		actions.className = 'sw-actions';
		if (mode === 'classic' && this.callbacks.onNextStage) {
			actions.appendChild(
				makeBtn('NEXT STAGE ▶', 'sw-btn sw-btn-accent', () => this.callbacks.onNextStage?.())
			);
		}
		actions.append(
			makeBtn('Play Again', 'sw-btn', () => this.callbacks.onRetry()),
			makeBtn('Stages', 'sw-btn', () => this.callbacks.onOpenStages()),
			makeBtn('Home', 'sw-btn', () => {
				if (this.callbacks.onGoHome) this.callbacks.onGoHome();
				else this.callbacks.onOpenStages();
			})
		);

		panel.appendChild(actions);
		this.root.replaceChildren(panel);
	}

	public destroy(): void {
		this.root.remove();
	}
}
