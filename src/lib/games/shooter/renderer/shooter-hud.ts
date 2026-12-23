import { perkDraft, updatePerkBadges } from './perk-draft.js';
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
import { createWeaponIconSvg } from '#lib/games/shooter/renderer/weapon-icons.js';
import { setTextIfChanged } from '#lib/platform/ui/dom-text.js';

export interface ShooterHudCallbacks {
	readonly choosePerk: (slot: number) => void;
	readonly onSelectArena: (arenaId: ShooterArenaId) => void;
	readonly onSelectMenuWeapon: (weaponId: WeaponId) => void;
	readonly onStartPlay: () => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onBackToMenu: () => void;
	readonly onSelectWeapon: (weaponId: WeaponId) => void;
	readonly onCycleWeapon: () => void;
	readonly onReload: () => void;
}

const WEAPON_SHORT_TAG: Readonly<Record<WeaponId, string>> = {
	pistol: '32 DMG · ∞',
	smg: '17 DMG · Rapid',
	shotgun: '6×22 Spread',
	railgun: '125 DMG · Pierce'
};

export class ShooterHudOverlay {
	readonly root: HTMLDivElement;
	readonly canvasSlot: HTMLDivElement;
	private readonly topBar: HTMLDivElement;
	private readonly waveEl: HTMLSpanElement;
	private readonly hpEl: HTMLSpanElement;
	private readonly scoreEl: HTMLSpanElement;
	private readonly ammoEl: HTMLSpanElement;
	private readonly weaponBar: HTMLDivElement;
	private readonly weaponBtns = new Map<
		WeaponId,
		{ btn: HTMLButtonElement; ammo: HTMLSpanElement; cooldown: HTMLSpanElement }
	>();
	private readonly panelHost: HTMLDivElement;
	private readonly callbacks: ShooterHudCallbacks;
	private readonly badges = document.createElement('div');
	private renderedKey = '';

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
			'pointer-events-none absolute top-2.5 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-1.5';

		const leftPill = document.createElement('div');
		leftPill.className =
			'order-1 flex items-center gap-2.5 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-2.5 py-1.5 font-mono text-xs font-semibold text-(--ka-ink) backdrop-blur-sm';
		this.waveEl = document.createElement('span');
		this.waveEl.setAttribute('data-testid', 'shooter-wave');
		this.hpEl = document.createElement('span');
		this.hpEl.setAttribute('data-testid', 'shooter-hp');
		leftPill.append(this.waveEl, this.hpEl);

		const rightPill = document.createElement('div');
		rightPill.className =
			'order-2 flex items-center gap-2.5 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-2.5 py-1.5 font-mono text-xs font-semibold text-(--ka-ink) backdrop-blur-sm xl:order-3';
		this.ammoEl = document.createElement('span');
		this.ammoEl.setAttribute('data-testid', 'shooter-ammo');
		this.scoreEl = document.createElement('span');
		this.scoreEl.setAttribute('data-testid', 'shooter-score');
		rightPill.append(this.ammoEl, this.scoreEl);

		this.weaponBar = document.createElement('div');
		this.weaponBar.setAttribute('data-testid', 'shooter-weapon-bar');
		this.weaponBar.className =
			'pointer-events-auto order-3 mx-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 p-1 backdrop-blur-sm xl:order-2';
		for (const id of WEAPON_ORDER) {
			const spec = WEAPON_SPECS[id];
			const btn = this.createInstantHudButton(`shooter-weapon-slot-${id}`, () =>
				this.callbacks.onSelectWeapon(id)
			);
			const keyBadge = document.createElement('span');
			keyBadge.className = 'opacity-70';
			keyBadge.textContent = `${spec.slot}`;
			const icon = createWeaponIconSvg(id, 'h-3 w-5 shrink-0');
			const name = document.createElement('span');
			name.textContent = spec.shortLabel;
			const ammo = document.createElement('span');
			ammo.className = 'font-mono text-[10px] opacity-80';
			const cooldown = document.createElement('span');
			cooldown.className = 'absolute inset-x-0 bottom-0 h-0.5 origin-left bg-current';
			cooldown.style.transform = 'scaleX(0)';
			btn.append(keyBadge, icon, name, ammo, cooldown);
			this.weaponBtns.set(id, { btn, ammo, cooldown });
			this.weaponBar.appendChild(btn);
		}

		const swapBtn = this.createInstantHudButton('shooter-quick-swap-btn', () =>
			this.callbacks.onCycleWeapon()
		);
		swapBtn.className =
			'cursor-pointer rounded border border-(--ka-border) px-2 py-1 font-mono text-[11px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)';
		swapBtn.textContent = 'Q Swap';
		this.weaponBar.appendChild(swapBtn);

		const reloadBtn = this.createInstantHudButton('shooter-reload-btn', () =>
			this.callbacks.onReload()
		);
		reloadBtn.className =
			'cursor-pointer rounded border border-(--ka-border) px-2 py-1 font-mono text-[11px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)';
		reloadBtn.textContent = 'E Reload';
		this.weaponBar.appendChild(reloadBtn);

		this.badges.className = 'order-4 flex w-full flex-wrap justify-center gap-1';
		this.topBar.append(leftPill, this.weaponBar, rightPill, this.badges);

		this.panelHost = document.createElement('div');
		this.panelHost.className =
			'pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4';

		this.root.append(this.canvasSlot, this.topBar, this.panelHost);
		container.replaceChildren(this.root);
	}

	private createInstantHudButton(testId: string, onTrigger: () => void): HTMLButtonElement {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.setAttribute('data-testid', testId);
		let pointerTriggeredAt = 0;
		btn.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			e.stopPropagation();
			pointerTriggeredAt = performance.now();
			btn.blur();
			onTrigger();
		});
		btn.addEventListener('click', (e) => {
			e.stopPropagation();
			btn.blur();
			if (performance.now() - pointerTriggeredAt < 250) return;
			onTrigger();
		});
		return btn;
	}

	updateStats(s: ShooterHudSummary): void {
		const arenaName = getShooterArena(s.arenaId).name;
		const waveText =
			s.phase === 'wave-clear'
				? `${arenaName} · Wave ${s.wave} Clear`
				: `${arenaName} · Wave ${s.wave} (${s.remainingEnemies})`;
		setTextIfChanged(this.waveEl, waveText);
		setTextIfChanged(this.hpEl, `HP ${s.hp}/${s.maxHp}`);
		const empty = !s.infiniteReserve && s.mag === 0 && s.reserve === 0;
		const weapon = WEAPON_SPECS[s.activeWeapon].shortLabel;
		const ammo = s.reloading
			? `${weapon} Reloading…`
			: empty
				? `${weapon} EMPTY [Q/1]`
				: `${weapon} ${s.mag}/${s.infiniteReserve ? '∞' : s.reserve}`;
		setTextIfChanged(this.ammoEl, ammo);
		const score =
			s.comboCount > 1
				? `${formatShooterScore(s.score)} · x${(1 + s.comboCount * 0.05).toFixed(2)}`
				: formatShooterScore(s.score);
		setTextIfChanged(this.scoreEl, score);
		this.updateWeaponBar(s);
	}

	private updateWeaponBar(s: ShooterHudSummary): void {
		const hideHud = s.phase === 'menu' || s.phase === 'gameover';
		this.topBar.classList.toggle('hidden', hideHud);
		this.weaponBar.classList.toggle('hidden', hideHud);
		for (const id of WEAPON_ORDER) {
			const slot = this.weaponBtns.get(id);
			if (!slot) continue;
			const spec = WEAPON_SPECS[id];
			const inv = s.weaponMags[id];
			const depleted = !spec.infiniteReserve && inv.mag === 0 && inv.reserve === 0;
			const active = s.activeWeapon === id;
			const classes = active
				? 'relative flex cursor-pointer items-center gap-1 rounded border border-(--ka-ink) bg-[#3b4d5e] px-2 py-1 text-[11px] font-bold text-white'
				: `relative flex cursor-pointer items-center gap-1 rounded border border-transparent px-2 py-1 text-[11px] font-medium hover:bg-(--ka-subtle) hover:text-(--ka-ink) ${depleted ? 'text-(--ka-ink-muted) opacity-55' : 'text-(--ka-ink-secondary)'}`;
			if (slot.btn.className !== classes) slot.btn.className = classes;
			if (slot.btn.getAttribute('aria-pressed') !== String(active))
				slot.btn.setAttribute('aria-pressed', String(active));
			const fraction = active
				? s.reloading
					? s.reloadProgress
					: Math.min(1, s.cooldown / spec.fireCooldownSec)
				: 0;
			const transform = 'scaleX(' + fraction + ')';
			if (slot.cooldown.style.transform !== transform) slot.cooldown.style.transform = transform;
			setTextIfChanged(slot.ammo, String(inv.mag));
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
		const key = `${input.phase}:${input.save.selectedArenaId}:${input.save.selectedWeaponId}:${rec.bestScore}:${input.medal}:${input.isNewBest}`;
		if (this.renderedKey === key && input.phase !== 'menu') return;
		this.renderedKey = key;

		this.panelHost.replaceChildren();
		updatePerkBadges(this.badges, input.summary.perks);
		const inPlay = input.phase === 'playing';
		this.panelHost.classList.toggle('pointer-events-none', inPlay);

		if (inPlay) return;
		if (input.phase === 'wave-clear') {
			this.panelHost.appendChild(
				perkDraft(input.summary.perks, input.summary.wave, this.callbacks.choosePerk)
			);
			return;
		}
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
			'pointer-events-auto max-h-full w-full max-w-xl overflow-y-auto rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4 text-(--ka-ink) shadow-xl sm:p-5';

		const eyebrow = document.createElement('p');
		eyebrow.className =
			'text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase';
		eyebrow.textContent = 'Tactical Wave Arena · Choose Sector & Starting Gun';

		const heading = document.createElement('h1');
		heading.className = 'mt-1 text-2xl font-bold tracking-tight';
		heading.textContent = 'Shooter';

		const sectorLabel = document.createElement('p');
		sectorLabel.className =
			'mt-3 text-[11px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase';
		sectorLabel.textContent = '1. Deployment Sector';

		const grid = document.createElement('div');
		grid.className = 'mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2';
		for (const arena of SHOOTER_ARENAS) {
			const selected = save.selectedArenaId === arena.id;
			const rec = save.records[arena.id];
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.setAttribute('data-testid', `shooter-arena-${arena.id}`);
			btn.className = selected
				? 'flex cursor-pointer items-center justify-between gap-2 rounded-lg border-2 border-[#3b4d5e] bg-(--ka-subtle) px-3 py-2 text-left'
				: 'flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-(--ka-border) bg-(--ka-canvas) px-3 py-2 text-left hover:border-(--ka-border-strong)';

			const metaWrap = document.createElement('span');
			const title = document.createElement('strong');
			title.className = 'block text-sm font-semibold';
			title.textContent = arena.name;
			const desc = document.createElement('span');
			desc.className = 'block text-xs text-(--ka-ink-secondary)';
			desc.textContent = arena.tagline;
			metaWrap.append(title, desc);

			const bestBadge = document.createElement('span');
			bestBadge.className = 'shrink-0 font-mono text-[11px] text-(--ka-ink-secondary)';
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

		const weaponLabel = document.createElement('p');
		weaponLabel.className =
			'mt-3 text-[11px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase';
		weaponLabel.textContent = '2. Starting Gun (Swap anytime: 1–4, Q, Wheel, Top Bar)';

		const weaponGrid = document.createElement('div');
		weaponGrid.setAttribute('data-testid', 'shooter-menu-weapons');
		weaponGrid.className = 'mt-1.5 grid grid-cols-2 gap-2';
		for (const id of WEAPON_ORDER) {
			const spec = WEAPON_SPECS[id];
			const selected = save.selectedWeaponId === id;
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.setAttribute('data-testid', `shooter-menu-weapon-${id}`);
			btn.className = selected
				? 'flex cursor-pointer items-center gap-2 rounded-lg border-2 border-[#3b4d5e] bg-(--ka-subtle) px-2.5 py-2 text-left'
				: 'flex cursor-pointer items-center gap-2 rounded-lg border border-(--ka-border) bg-(--ka-canvas) px-2.5 py-2 text-left hover:border-(--ka-border-strong)';

			const icon = createWeaponIconSvg(id, 'h-4 w-8 shrink-0 text-(--ka-ink)');
			const info = document.createElement('span');
			info.className = 'min-w-0';
			const title = document.createElement('strong');
			title.className = 'block text-xs font-semibold';
			title.textContent = `${spec.slot} · ${spec.shortLabel}`;
			const stat = document.createElement('span');
			stat.className = 'block font-mono text-[11px] text-(--ka-ink-secondary)';
			stat.textContent = WEAPON_SHORT_TAG[id];
			info.append(title, stat);
			btn.append(icon, info);
			btn.addEventListener('click', () => {
				btn.blur();
				this.callbacks.onSelectMenuWeapon(id);
			});
			weaponGrid.appendChild(btn);
		}

		const actions = document.createElement('div');
		actions.className = 'mt-4 flex flex-wrap items-center justify-between gap-2';
		const hint = document.createElement('p');
		hint.className = 'text-xs text-(--ka-ink-secondary)';
		hint.textContent = 'WASD Move · LMB Fire · E/RMB Reload · Space Dodge Roll';
		actions.append(
			hint,
			this.makeButton('Deploy to Sector', 'shooter-start-btn', true, this.callbacks.onStartPlay)
		);
		card.append(eyebrow, heading, sectorLabel, grid, weaponLabel, weaponGrid, actions);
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
