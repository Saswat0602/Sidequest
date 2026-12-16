import { getShooterArena, SHOOTER_ARENAS } from '#lib/games/shooter/game/arenas.js';
import { formatShooterScore } from '#lib/games/shooter/game/rules.js';
import type {
	ShooterArenaId,
	ShooterHudSummary,
	ShooterMedal,
	ShooterPhase,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import { WEAPON_ORDER, WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';

export interface ShooterHudCallbacks {
	readonly onSelectArena: (arenaId: ShooterArenaId) => void;
	readonly onStartPlay: () => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onBackToMenu: () => void;
	readonly onSelectWeapon: (weaponId: WeaponId) => void;
	readonly onReload: () => void;
}

export class ShooterHudOverlay {
	readonly root: HTMLDivElement;
	readonly canvasSlot: HTMLDivElement;
	private readonly topBar: HTMLDivElement;
	private readonly waveEl: HTMLSpanElement;
	private readonly hpEl: HTMLSpanElement;
	private readonly scoreEl: HTMLSpanElement;
	private readonly ammoEl: HTMLSpanElement;
	private readonly weaponBar: HTMLDivElement;
	private readonly weaponBtns = new Map<WeaponId, HTMLButtonElement>();
	private readonly panelHost: HTMLDivElement;
	private readonly callbacks: ShooterHudCallbacks;
	private renderedKey = '';
	private lastWeaponBarKey = '';

	constructor(container: HTMLElement, callbacks: ShooterHudCallbacks) {
		this.callbacks = callbacks;

		this.root = document.createElement('div');
		this.root.className = 'relative h-full w-full overflow-hidden select-none';
		this.root.setAttribute('data-testid', 'shooter-arena');

		this.canvasSlot = document.createElement('div');
		this.canvasSlot.className = 'h-full w-full';
		this.canvasSlot.style.touchAction = 'none';

		this.topBar = document.createElement('div');
		this.topBar.setAttribute('data-testid', 'shooter-hud-bar');
		this.topBar.className =
			'pointer-events-none absolute top-3 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2';

		const leftPill = document.createElement('div');
		leftPill.className =
			'flex items-center gap-3 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-3 py-1.5 font-mono text-xs font-semibold text-(--ka-ink) backdrop-blur-sm';
		this.waveEl = document.createElement('span');
		this.waveEl.setAttribute('data-testid', 'shooter-wave');
		this.hpEl = document.createElement('span');
		this.hpEl.setAttribute('data-testid', 'shooter-hp');
		leftPill.append(this.waveEl, this.hpEl);

		const rightPill = document.createElement('div');
		rightPill.className =
			'flex items-center gap-3 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-3 py-1.5 font-mono text-xs font-semibold text-(--ka-ink) backdrop-blur-sm';
		this.ammoEl = document.createElement('span');
		this.ammoEl.setAttribute('data-testid', 'shooter-ammo');
		this.scoreEl = document.createElement('span');
		this.scoreEl.setAttribute('data-testid', 'shooter-score');
		rightPill.append(this.ammoEl, this.scoreEl);
		this.topBar.append(leftPill, rightPill);

		this.weaponBar = document.createElement('div');
		this.weaponBar.setAttribute('data-testid', 'shooter-weapon-bar');
		this.weaponBar.className =
			'pointer-events-auto absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 p-1 backdrop-blur-sm';
		for (const id of WEAPON_ORDER) {
			const spec = WEAPON_SPECS[id];
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.setAttribute('data-testid', `shooter-weapon-slot-${id}`);
			btn.textContent = `${spec.slot} ${spec.shortLabel}`;
			btn.addEventListener('click', () => {
				btn.blur();
				this.callbacks.onSelectWeapon(id);
			});
			this.weaponBtns.set(id, btn);
			this.weaponBar.appendChild(btn);
		}
		const reloadBtn = document.createElement('button');
		reloadBtn.type = 'button';
		reloadBtn.setAttribute('data-testid', 'shooter-reload-btn');
		reloadBtn.className =
			'cursor-pointer rounded border border-(--ka-border) px-2 py-1 font-mono text-[11px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)';
		reloadBtn.textContent = 'E Reload';
		reloadBtn.addEventListener('click', () => {
			reloadBtn.blur();
			this.callbacks.onReload();
		});
		this.weaponBar.appendChild(reloadBtn);

		this.panelHost = document.createElement('div');
		this.panelHost.className =
			'pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4';

		this.root.append(this.canvasSlot, this.topBar, this.weaponBar, this.panelHost);
		container.replaceChildren(this.root);
	}

	updateStats(s: ShooterHudSummary): void {
		const arenaName = getShooterArena(s.arenaId).name;
		const waveText =
			s.phase === 'wave-clear'
				? `${arenaName} · Wave ${s.wave} Clear`
				: `${arenaName} · Wave ${s.wave} (${s.remainingEnemies})`;
		this.waveEl.textContent = waveText;
		this.hpEl.textContent = `HP ${s.hp}/${s.maxHp}`;
		this.ammoEl.textContent = s.reloading
			? `${WEAPON_SPECS[s.activeWeapon].shortLabel} Reloading…`
			: `${WEAPON_SPECS[s.activeWeapon].shortLabel} ${s.mag}/${s.infiniteReserve ? '∞' : s.reserve}`;
		this.scoreEl.textContent =
			s.comboCount > 1
				? `${formatShooterScore(s.score)} · x${(1 + s.comboCount * 0.05).toFixed(2)}`
				: formatShooterScore(s.score);

		const barKey = `${s.activeWeapon}:${WEAPON_ORDER.map((id) => s.weaponMags[id].mag + s.weaponMags[id].reserve).join(',')}:${s.phase}`;
		if (barKey !== this.lastWeaponBarKey) {
			this.lastWeaponBarKey = barKey;
			this.weaponBar.classList.toggle('hidden', s.phase === 'menu' || s.phase === 'gameover');
			for (const id of WEAPON_ORDER) {
				const btn = this.weaponBtns.get(id);
				if (!btn) continue;
				const spec = WEAPON_SPECS[id];
				const active = s.activeWeapon === id;
				btn.className = active
					? 'cursor-pointer rounded bg-[#3b4d5e] px-2.5 py-1 font-mono text-[11px] font-bold text-white'
					: 'cursor-pointer rounded px-2.5 py-1 font-mono text-[11px] font-medium text-(--ka-ink-secondary) hover:text-(--ka-ink)';
				btn.textContent = `${spec.slot} ${spec.shortLabel}`;
			}
		}
	}

	renderPhase(input: {
		readonly phase: ShooterPhase;
		readonly save: ShooterSaveData;
		readonly summary: ShooterHudSummary;
		readonly medal: ShooterMedal;
		readonly isNewBest: boolean;
	}): void {
		const rec = input.save.records[input.save.selectedArenaId];
		const key = `${input.phase}:${input.save.selectedArenaId}:${rec.bestScore}:${input.medal}:${input.isNewBest}`;
		if (this.renderedKey === key && input.phase !== 'menu') return;
		this.renderedKey = key;

		this.panelHost.replaceChildren();
		const inPlay = input.phase === 'playing' || input.phase === 'wave-clear';
		this.panelHost.classList.toggle('pointer-events-none', inPlay);

		if (inPlay) return;
		if (input.phase === 'menu') {
			this.panelHost.appendChild(this.buildMenuCard(input.save));
			return;
		}
		if (input.phase === 'paused') {
			this.panelHost.appendChild(this.buildPauseCard());
			return;
		}
		this.panelHost.appendChild(this.buildGameOverCard(input));
	}

	private makeButton(
		label: string,
		testId: string,
		primary: boolean,
		onClick: () => void
	): HTMLButtonElement {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.textContent = label;
		btn.setAttribute('data-testid', testId);
		btn.className = primary
			? 'min-h-10 cursor-pointer rounded-lg bg-(--ka-cta-bg) px-4 py-2 text-xs font-semibold tracking-wider text-(--ka-cta-ink) uppercase hover:bg-(--ka-cta-hover)'
			: 'min-h-10 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-surface) px-4 py-2 text-xs font-semibold text-(--ka-ink) hover:border-(--ka-border-strong)';
		btn.addEventListener('click', () => {
			btn.blur();
			onClick();
		});
		return btn;
	}

	private buildMenuCard(save: ShooterSaveData): HTMLDivElement {
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'shooter-menu');
		card.className =
			'pointer-events-auto w-full max-w-lg rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-(--ka-ink) shadow-xl';

		const eyebrow = document.createElement('p');
		eyebrow.className =
			'text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase';
		eyebrow.textContent = 'PixiJS Tactical Wave Arena · 4 Weapons · Explosive Barrels';

		const heading = document.createElement('h1');
		heading.className = 'mt-1 text-2xl font-bold tracking-tight';
		heading.textContent = 'Shooter';

		const grid = document.createElement('div');
		grid.className = 'mt-4 grid gap-2';
		for (const arena of SHOOTER_ARENAS) {
			const selected = save.selectedArenaId === arena.id;
			const rec = save.records[arena.id];
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.setAttribute('data-testid', `shooter-arena-${arena.id}`);
			btn.className = selected
				? 'flex cursor-pointer items-center justify-between rounded-lg border-2 border-[#3b4d5e] bg-(--ka-subtle) px-3 py-2.5 text-left'
				: 'flex cursor-pointer items-center justify-between rounded-lg border border-(--ka-border) bg-(--ka-canvas) px-3 py-2.5 text-left hover:border-(--ka-border-strong)';

			const metaWrap = document.createElement('span');
			const title = document.createElement('strong');
			title.className = 'block text-sm font-semibold';
			title.textContent = arena.name;
			const desc = document.createElement('span');
			desc.className = 'block text-xs text-(--ka-ink-secondary)';
			desc.textContent = arena.tagline;
			metaWrap.append(title, desc);

			const bestBadge = document.createElement('span');
			bestBadge.className = 'shrink-0 font-mono text-xs text-(--ka-ink-secondary)';
			bestBadge.textContent =
				rec.bestScore > 0
					? `Best ${formatShooterScore(rec.bestScore)}`
					: `Gold ${formatShooterScore(arena.parMedals.gold)}`;
			btn.append(metaWrap, bestBadge);
			btn.addEventListener('click', () => {
				btn.blur();
				this.callbacks.onSelectArena(arena.id);
			});
			grid.appendChild(btn);
		}

		const actions = document.createElement('div');
		actions.className = 'mt-4 flex flex-wrap items-center justify-between gap-2';
		const hint = document.createElement('p');
		hint.className = 'text-xs text-(--ka-ink-secondary)';
		hint.textContent = 'WASD Move · Click Shoot · E Reload · Space Dodge Roll · 1-4 Swap';
		actions.append(
			hint,
			this.makeButton('Deploy to Sector', 'shooter-start-btn', true, this.callbacks.onStartPlay)
		);
		card.append(eyebrow, heading, grid, actions);
		return card;
	}

	private buildPauseCard(): HTMLDivElement {
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'shooter-pause-modal');
		card.setAttribute('role', 'dialog');
		card.className =
			'pointer-events-auto w-full max-w-sm rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl';
		const h = document.createElement('h2');
		h.className = 'text-lg font-bold';
		h.textContent = 'Paused';
		const row = document.createElement('div');
		row.className = 'mt-4 flex flex-col gap-2';
		row.append(
			this.makeButton('Resume', 'shooter-resume-btn', true, this.callbacks.onResume),
			this.makeButton(
				'Restart Sector',
				'shooter-pause-restart-btn',
				false,
				this.callbacks.onRestart
			),
			this.makeButton('Sector Select', 'shooter-pause-menu-btn', false, this.callbacks.onBackToMenu)
		);
		card.append(h, row);
		return card;
	}

	private buildGameOverCard(input: {
		readonly summary: ShooterHudSummary;
		readonly medal: ShooterMedal;
		readonly isNewBest: boolean;
	}): HTMLDivElement {
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'shooter-gameover-modal');
		card.setAttribute('role', 'dialog');
		card.className =
			'pointer-events-auto w-full max-w-sm rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl';
		const h = document.createElement('h2');
		h.className = 'text-lg font-bold';
		h.textContent = input.isNewBest ? 'New Sector Record' : 'Operator Down';

		const score = document.createElement('p');
		score.setAttribute('data-testid', 'shooter-final-score');
		score.className = 'mt-1 font-mono text-2xl font-bold';
		score.textContent = formatShooterScore(input.summary.score);

		const acc =
			input.summary.shotsFired > 0
				? Math.min(100, Math.round((input.summary.shotsHit / input.summary.shotsFired) * 100))
				: 0;
		const stats = document.createElement('p');
		stats.className = 'mt-2 text-xs text-(--ka-ink-secondary)';
		stats.textContent = `Wave ${input.summary.wave} · ${input.summary.kills} Kills (${input.summary.critKills} Crit) · ${acc}% Acc · Medal ${input.medal.toUpperCase()}`;

		const row = document.createElement('div');
		row.className = 'mt-4 flex flex-wrap justify-center gap-2';
		row.append(
			this.makeButton('Deploy Again', 'shooter-play-again-btn', true, this.callbacks.onRestart),
			this.makeButton('Sectors', 'shooter-results-menu-btn', false, this.callbacks.onBackToMenu)
		);
		card.append(h, score, stats, row);
		return card;
	}

	destroy(): void {
		this.root.remove();
	}
}
