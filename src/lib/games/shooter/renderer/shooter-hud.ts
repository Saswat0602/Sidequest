import { perkDraft, updatePerkBadges } from './perk-draft.js';
import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import { formatShooterScore } from '#lib/games/shooter/game/rules.js';
import type {
	ShooterArenaId,
	ShooterFireMode,
	ShooterHudSummary,
	ShooterMedal,
	ShooterPhase,
	ShooterRank,
	ShooterUpgradeId,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import {
	GRENADE_COOLDOWN_SEC,
	STARTER_WEAPON_ORDER,
	WEAPON_SPECS
} from '#lib/games/shooter/game/weapons.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import { ShooterArmoryModal } from '#lib/games/shooter/renderer/shooter-armory-modal.js';
import { ShooterArsenalModal } from '#lib/games/shooter/renderer/shooter-arsenal-modal.js';
import { buildShooterDashboard } from '#lib/games/shooter/renderer/shooter-dashboard.js';
import { mountShooterTheme } from '#lib/games/shooter/renderer/shooter-theme.js';
import { createWeaponIconSvg } from '#lib/games/shooter/renderer/weapon-icons.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';
import type { RunRewardSummary } from '#lib/platform/progression/economy.js';
import { setTextIfChanged } from '#lib/platform/ui/dom-text.js';

export interface ShooterHudCallbacks {
	readonly choosePerk: (slot: number) => void;
	readonly onSelectArena: (arenaId: ShooterArenaId) => void;
	readonly onSelectMenuWeapon: (weaponId: WeaponId) => void;
	readonly onToggleLoadout: (weaponId: WeaponId) => void;
	readonly onBuyWeapon: (weaponId: WeaponId) => void;
	readonly onBuyUpgrade: (upgradeId: ShooterUpgradeId) => void;
	readonly onSetFireMode: (mode: ShooterFireMode) => void;
	readonly onToggleFireMode: () => void;
	readonly onStartPlay: () => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onBackToMenu: () => void;
	readonly onSelectWeapon: (weaponId: WeaponId) => void;
	readonly onCycleWeapon: () => void;
	readonly onReload: () => void;
	readonly onThrowGrenade: () => void;
}

const RANK_TONE: Readonly<Record<ShooterRank, string>> = {
	S: 'text-[#d4a442]',
	A: 'text-[#4ea87b]',
	B: 'text-[#6ba2d1]',
	C: 'text-(--ka-ink-secondary)',
	none: 'text-(--ka-ink-muted)'
};

function makeBar(className: string): HTMLDivElement {
	const el = document.createElement('div');
	el.className = className;
	return el;
}

export class ShooterHudOverlay {
	readonly root: HTMLDivElement;
	readonly canvasSlot: HTMLDivElement;
	private readonly topBar: HTMLDivElement;
	private readonly waveEl: HTMLSpanElement;
	private readonly hpEl: HTMLSpanElement;
	private readonly hpFill: HTMLDivElement;
	private readonly dashFill: HTMLDivElement;
	private readonly scoreEl: HTMLSpanElement;
	private readonly ammoEl: HTMLSpanElement;
	private readonly weaponBar: HTMLDivElement;
	private readonly weaponSlotsHost: HTMLDivElement;
	private readonly grenadeBtn: HTMLButtonElement;
	private readonly grenadeFill: HTMLSpanElement;
	private readonly grenadeLabel: HTMLSpanElement;
	private readonly fireModeBtn: HTMLButtonElement;
	private readonly bossWrap: HTMLDivElement;
	private readonly bossTitle: HTMLSpanElement;
	private readonly bossFill: HTMLDivElement;
	private readonly streakBanner: HTMLDivElement;
	private readonly lowHpVignette: HTMLDivElement;
	private readonly weaponBtns = new Map<
		WeaponId,
		{ btn: HTMLButtonElement; ammo: HTMLSpanElement; cooldown: HTMLSpanElement }
	>();
	private readonly panelHost: HTMLDivElement;
	private readonly arsenalModal: ShooterArsenalModal;
	private readonly armoryModal: ShooterArmoryModal;
	private readonly unmountTheme: () => void;
	private readonly callbacks: ShooterHudCallbacks;
	private readonly badges = document.createElement('div');
	private renderedKey = '';
	private activeLoadoutKey = '';
	private subModal: 'none' | 'arsenal' | 'armory' = 'none';
	private lastStreakId = 0;
	private streakHideTimer: ReturnType<typeof setTimeout> | null = null;
	private lastSaveSnapshot: ShooterSaveData | null = null;
	private lastPurchasePending = false;
	private lastEconomyError: string | null = null;

	constructor(container: HTMLElement, callbacks: ShooterHudCallbacks) {
		this.callbacks = callbacks;
		this.unmountTheme = mountShooterTheme();

		this.root = document.createElement('div');
		this.root.className = 'sh-scope relative h-full w-full overflow-hidden select-none';
		this.root.setAttribute('data-testid', 'shooter-arena');

		this.canvasSlot = document.createElement('div');
		this.canvasSlot.className = 'h-full w-full';
		this.canvasSlot.style.touchAction = 'none';

		this.lowHpVignette = document.createElement('div');
		this.lowHpVignette.setAttribute('data-testid', 'shooter-low-hp-vignette');
		this.lowHpVignette.className = 'pointer-events-none absolute inset-0 z-5 hidden animate-pulse';
		this.lowHpVignette.style.boxShadow = 'inset 0 0 88px 18px rgba(185, 43, 39, 0.42)';

		this.topBar = document.createElement('div');
		this.topBar.setAttribute('data-testid', 'shooter-hud-bar');
		this.topBar.className =
			'pointer-events-none absolute top-2.5 right-3 left-3 z-10 flex flex-wrap items-start justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr]';

		const leftPill = document.createElement('div');
		leftPill.className =
			'flex flex-col gap-1 rounded-lg border border-(--ka-border) bg-(--ka-surface)/94 px-2.5 py-1.5 font-mono text-xs font-semibold text-(--ka-ink)';
		const topMeta = document.createElement('div');
		topMeta.className = 'flex items-center gap-2.5';
		this.waveEl = document.createElement('span');
		this.waveEl.setAttribute('data-testid', 'shooter-wave');
		this.hpEl = document.createElement('span');
		this.hpEl.setAttribute('data-testid', 'shooter-hp');
		topMeta.append(this.waveEl, this.hpEl);

		const meters = document.createElement('div');
		meters.className = 'flex items-center gap-2';
		const hpTrack = makeBar('h-1.5 w-28 overflow-hidden rounded-full bg-(--ka-subtle)');
		this.hpFill = makeBar('h-full w-full origin-left bg-[#4ea87b] transition-transform');
		hpTrack.appendChild(this.hpFill);
		const dashTrack = makeBar('h-1.5 w-10 overflow-hidden rounded-full bg-(--ka-subtle)');
		dashTrack.title = 'Dodge Roll';
		this.dashFill = makeBar('h-full w-full origin-left bg-[#6ba2d1]');
		dashTrack.appendChild(this.dashFill);
		meters.append(hpTrack, dashTrack);
		leftPill.append(topMeta, meters);

		const rightPill = document.createElement('div');
		rightPill.className =
			'flex items-center gap-2.5 rounded-lg border border-(--ka-border) bg-(--ka-surface)/94 px-2.5 py-1.5 font-mono text-xs font-semibold text-(--ka-ink)';
		this.ammoEl = document.createElement('span');
		this.ammoEl.setAttribute('data-testid', 'shooter-ammo');
		this.scoreEl = document.createElement('span');
		this.scoreEl.setAttribute('data-testid', 'shooter-score');
		rightPill.append(this.ammoEl, this.scoreEl);

		this.badges.className = 'flex flex-wrap items-center justify-center gap-1';

		this.bossWrap = document.createElement('div');
		this.bossWrap.setAttribute('data-testid', 'shooter-boss-bar');
		this.bossWrap.className =
			'pointer-events-none hidden w-[min(360px,calc(100vw-24px))] max-w-full rounded-lg border border-(--ka-border) bg-(--ka-surface)/96 px-3 py-1.5 lg:w-[340px]';
		this.bossTitle = document.createElement('span');
		this.bossTitle.className =
			'mb-1 block text-center font-mono text-[10px] font-bold tracking-[0.16em] text-[#c9534c] uppercase';
		this.bossTitle.textContent = 'JUGGERNAUT';
		const bossTrack = makeBar('relative h-2.5 w-full overflow-hidden rounded-sm bg-(--ka-subtle)');
		this.bossFill = makeBar('h-full w-full origin-left bg-[#b92b27]');
		const phaseNotch = makeBar('absolute inset-y-0 left-1/2 w-0.5 bg-(--ka-ink)/75');
		bossTrack.append(this.bossFill, phaseNotch);
		this.bossWrap.append(this.bossTitle, bossTrack);

		this.streakBanner = document.createElement('div');
		this.streakBanner.setAttribute('data-testid', 'shooter-streak-banner');
		this.streakBanner.className =
			'pointer-events-none hidden rounded border border-(--ka-border) bg-(--ka-surface)/94 px-3 py-1 font-mono text-xs font-bold tracking-[0.18em] text-[#d4a442] uppercase';

		leftPill.classList.add('order-1', 'max-w-full', 'lg:justify-self-start');
		rightPill.classList.add('order-2', 'max-w-full', 'lg:order-3', 'lg:justify-self-end');
		const centerStack = document.createElement('div');
		centerStack.className =
			'order-3 flex w-full min-w-0 flex-col items-center gap-1 lg:order-2 lg:w-[340px] lg:justify-self-center';
		centerStack.append(this.bossWrap, this.badges, this.streakBanner);
		this.topBar.append(leftPill, centerStack, rightPill);

		this.weaponBar = document.createElement('div');
		this.weaponBar.setAttribute('data-testid', 'shooter-weapon-bar');
		this.weaponBar.className =
			'pointer-events-auto absolute inset-x-0 bottom-[162px] z-15 mx-auto flex w-fit max-w-[calc(100vw-20px)] flex-wrap items-center justify-center gap-1 rounded-lg border border-(--ka-border) bg-(--ka-surface)/94 p-1 sm:bottom-3 sm:flex-nowrap';

		this.weaponSlotsHost = document.createElement('div');
		this.weaponSlotsHost.className = 'contents';
		this.weaponBar.appendChild(this.weaponSlotsHost);
		this.rebuildWeaponSlots(STARTER_WEAPON_ORDER);

		this.grenadeBtn = this.createInstantHudButton('shooter-grenade-btn', () =>
			this.callbacks.onThrowGrenade()
		);
		this.grenadeBtn.className =
			'relative flex cursor-pointer items-center gap-1 overflow-hidden rounded border border-(--ka-border) px-1.5 py-1 font-mono text-[10px] font-semibold whitespace-nowrap text-(--ka-ink) hover:bg-(--ka-subtle) sm:px-2 sm:text-[11px]';
		this.grenadeLabel = document.createElement('span');
		this.grenadeLabel.className =
			'inline-block min-w-[36px] text-center tabular-nums sm:min-w-[42px]';
		this.grenadeLabel.textContent = 'G Frag';
		this.grenadeFill = document.createElement('span');
		this.grenadeFill.className = 'absolute inset-x-0 bottom-0 h-0.5 origin-left bg-[#c9534c]';
		this.grenadeFill.style.transform = 'scaleX(1)';
		this.grenadeBtn.append(this.grenadeLabel, this.grenadeFill);
		this.weaponBar.appendChild(this.grenadeBtn);

		const swapBtn = this.createInstantHudButton('shooter-quick-swap-btn', () =>
			this.callbacks.onCycleWeapon()
		);
		swapBtn.className =
			'cursor-pointer rounded border border-(--ka-border) px-1.5 py-1 font-mono text-[10px] font-semibold whitespace-nowrap text-(--ka-ink-secondary) hover:text-(--ka-ink) sm:px-2 sm:text-[11px]';
		swapBtn.textContent = 'Q Swap';
		this.weaponBar.appendChild(swapBtn);

		const reloadBtn = this.createInstantHudButton('shooter-reload-btn', () =>
			this.callbacks.onReload()
		);
		reloadBtn.className =
			'cursor-pointer rounded border border-(--ka-border) px-1.5 py-1 font-mono text-[10px] font-semibold whitespace-nowrap text-(--ka-ink-secondary) hover:text-(--ka-ink) sm:px-2 sm:text-[11px]';
		reloadBtn.textContent = 'E Reload';
		this.weaponBar.appendChild(reloadBtn);

		this.fireModeBtn = this.createInstantHudButton('shooter-fire-mode-btn', () =>
			this.callbacks.onToggleFireMode()
		);
		this.fireModeBtn.textContent = 'Auto T';
		this.fireModeBtn.setAttribute('aria-pressed', 'true');
		this.fireModeBtn.title = 'Toggle Auto-Fire / Manual Aim (T)';
		this.weaponBar.appendChild(this.fireModeBtn);

		this.panelHost = document.createElement('div');
		this.panelHost.className =
			'pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4';

		this.arsenalModal = new ShooterArsenalModal({
			onClose: () => {
				this.subModal = 'none';
				this.arsenalModal.hide();
			},
			onBuyWeapon: (id) => this.callbacks.onBuyWeapon(id),
			onEquipStartWeapon: (id) => this.callbacks.onSelectMenuWeapon(id),
			onToggleLoadout: (id) => this.callbacks.onToggleLoadout(id)
		});

		this.armoryModal = new ShooterArmoryModal({
			onClose: () => {
				this.subModal = 'none';
				this.armoryModal.hide();
			},
			onBuyUpgrade: (id) => this.callbacks.onBuyUpgrade(id)
		});

		this.root.append(
			this.canvasSlot,
			this.lowHpVignette,
			this.topBar,
			this.weaponBar,
			this.panelHost,
			this.arsenalModal.root,
			this.armoryModal.root
		);
		container.replaceChildren(this.root);
	}

	private rebuildWeaponSlots(loadout: readonly WeaponId[]): void {
		const key = loadout.join(',');
		if (key === this.activeLoadoutKey) return;
		this.activeLoadoutKey = key;
		this.weaponBtns.clear();
		this.weaponSlotsHost.replaceChildren();
		loadout.forEach((id, idx) => {
			const spec = WEAPON_SPECS[id];
			const btn = this.createInstantHudButton(`shooter-weapon-slot-${id}`, () =>
				this.callbacks.onSelectWeapon(id)
			);
			const keyBadge = document.createElement('span');
			keyBadge.className = 'opacity-70';
			keyBadge.textContent = `${idx + 1}`;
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
			this.weaponSlotsHost.appendChild(btn);
		});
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

	closeSubModals(): void {
		this.subModal = 'none';
		this.arsenalModal.hide();
		this.armoryModal.hide();
	}

	refreshSubModals(
		save: ShooterSaveData,
		purchasePending: boolean,
		errorText: string | null
	): void {
		this.lastSaveSnapshot = save;
		this.lastPurchasePending = purchasePending;
		this.lastEconomyError = errorText;
		if (this.subModal === 'arsenal') this.arsenalModal.show(save, purchasePending, errorText);
		else if (this.subModal === 'armory') this.armoryModal.show(save, purchasePending, errorText);
	}

	updateStats(s: ShooterHudSummary): void {
		this.rebuildWeaponSlots(s.loadout);
		const arenaName = getShooterArena(s.arenaId).name;
		const waveText =
			s.phase === 'wave-clear'
				? `${arenaName} · Wave ${s.wave} Clear`
				: `${arenaName} · Wave ${s.wave} (${s.remainingEnemies})`;
		setTextIfChanged(this.waveEl, waveText);
		setTextIfChanged(this.hpEl, `HP ${s.hp}/${s.maxHp}`);
		const hpRatio = Math.max(0, Math.min(1, s.hp / Math.max(1, s.maxHp)));
		const hpScale = `scaleX(${hpRatio.toFixed(3)})`;
		if (this.hpFill.style.transform !== hpScale) this.hpFill.style.transform = hpScale;
		const hpTone = hpRatio < 0.3 ? 'bg-[#b92b27]' : hpRatio < 0.6 ? 'bg-[#c98b34]' : 'bg-[#4ea87b]';
		const hpClass = `h-full w-full origin-left ${hpTone}`;
		if (this.hpFill.className !== hpClass) this.hpFill.className = hpClass;

		const dashScale = `scaleX(${Math.max(0, Math.min(1, s.rollReadyRatio)).toFixed(3)})`;
		if (this.dashFill.style.transform !== dashScale) this.dashFill.style.transform = dashScale;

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

		const reducedMotion =
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const lowHp =
			s.phase === 'playing' && hpRatio < 0.3 && platformPrefs.screenShake && !reducedMotion;
		this.lowHpVignette.classList.toggle('hidden', !lowHp);

		this.bossWrap.classList.toggle(
			'hidden',
			!s.bossActive || s.phase === 'menu' || s.phase === 'gameover'
		);
		if (s.bossActive) {
			setTextIfChanged(this.bossTitle, s.bossEnraged ? 'JUGGERNAUT · ENRAGED' : 'JUGGERNAUT');
			this.bossWrap.classList.toggle('border-[#c9534c]', s.bossEnraged);
			this.bossWrap.classList.toggle('border-(--ka-border)', !s.bossEnraged);
			const bossScale = `scaleX(${Math.max(0, Math.min(1, s.bossHpRatio)).toFixed(3)})`;
			if (this.bossFill.style.transform !== bossScale) this.bossFill.style.transform = bossScale;
		}

		if (s.streakId === 0) {
			this.lastStreakId = 0;
			if (this.streakHideTimer !== null) {
				clearTimeout(this.streakHideTimer);
				this.streakHideTimer = null;
			}
			this.streakBanner.classList.add('hidden');
		}
		if (s.phase === 'playing' && s.streakId !== this.lastStreakId && s.streakLabel) {
			this.lastStreakId = s.streakId;
			setTextIfChanged(this.streakBanner, s.streakLabel);
			this.streakBanner.classList.remove('hidden');
			if (this.streakHideTimer !== null) clearTimeout(this.streakHideTimer);
			this.streakHideTimer = setTimeout(() => {
				this.streakHideTimer = null;
				this.streakBanner.classList.add('hidden');
			}, 1150);
		} else if (s.phase !== 'playing') {
			if (this.streakHideTimer !== null) {
				clearTimeout(this.streakHideTimer);
				this.streakHideTimer = null;
			}
			if (s.phase === 'menu' || s.phase === 'gameover') this.lastStreakId = 0;
			this.streakBanner.classList.add('hidden');
		}

		this.updateWeaponBar(s);
	}

	private updateWeaponBar(s: ShooterHudSummary): void {
		const hideHud = s.phase === 'menu' || s.phase === 'gameover';
		this.topBar.classList.toggle('hidden', hideHud);
		this.topBar.style.display = hideHud ? 'none' : '';
		this.weaponBar.classList.toggle('hidden', hideHud);
		this.weaponBar.style.display = hideHud ? 'none' : '';
		const fragReady = s.grenadeReadyRatio >= 1;
		const fragSec = Math.max(
			1,
			Math.ceil((1 - Math.max(0, Math.min(1, s.grenadeReadyRatio))) * GRENADE_COOLDOWN_SEC)
		);
		setTextIfChanged(this.grenadeLabel, fragReady ? 'G Frag' : `G ${fragSec}s`);
		const fragScale = `scaleX(${Math.max(0, Math.min(1, s.grenadeReadyRatio)).toFixed(3)})`;
		if (this.grenadeFill.style.transform !== fragScale) {
			this.grenadeFill.style.transform = fragScale;
		}
		this.grenadeBtn.classList.toggle('opacity-60', !fragReady);

		const isAuto = s.fireMode === 'auto';
		setTextIfChanged(this.fireModeBtn, isAuto ? 'Auto T' : 'Manual T');
		if (this.fireModeBtn.getAttribute('aria-pressed') !== String(isAuto)) {
			this.fireModeBtn.setAttribute('aria-pressed', String(isAuto));
		}
		const fireModeClass = isAuto
			? 'cursor-pointer rounded border border-(--ka-ink) bg-[#3b4d5e] px-1.5 py-1 font-mono text-[10px] font-bold whitespace-nowrap text-white sm:px-2 sm:text-[11px]'
			: 'cursor-pointer rounded border border-(--ka-border) px-1.5 py-1 font-mono text-[10px] font-semibold whitespace-nowrap text-(--ka-ink-secondary) hover:text-(--ka-ink) sm:px-2 sm:text-[11px]';
		if (this.fireModeBtn.className !== fireModeClass) this.fireModeBtn.className = fireModeClass;

		for (const id of s.loadout) {
			const slot = this.weaponBtns.get(id);
			if (!slot) continue;
			const spec = WEAPON_SPECS[id];
			const inv = s.weaponMags[id];
			const depleted = !spec.infiniteReserve && inv.mag === 0 && inv.reserve === 0;
			const active = s.activeWeapon === id;
			const classes = active
				? 'relative flex cursor-pointer items-center gap-1 rounded border border-(--ka-ink) bg-[#3b4d5e] px-1.5 py-1 text-[10px] font-bold whitespace-nowrap text-white sm:px-2 sm:text-[11px]'
				: `relative flex cursor-pointer items-center gap-1 rounded border border-transparent px-1.5 py-1 text-[10px] font-medium whitespace-nowrap hover:bg-(--ka-subtle) hover:text-(--ka-ink) sm:px-2 sm:text-[11px] ${depleted ? 'text-(--ka-ink-muted) opacity-55' : 'text-(--ka-ink-secondary)'}`;
			if (slot.btn.className !== classes) slot.btn.className = classes;
			if (slot.btn.getAttribute('aria-pressed') !== String(active)) {
				slot.btn.setAttribute('aria-pressed', String(active));
			}
			const fraction = active
				? s.reloading
					? s.reloadProgress
					: Math.min(1, s.cooldown / spec.fireCooldownSec)
				: 0;
			const transform = `scaleX(${fraction})`;
			if (slot.cooldown.style.transform !== transform) slot.cooldown.style.transform = transform;
			setTextIfChanged(slot.ammo, String(inv.mag));
		}
	}

	renderPhase(input: {
		readonly phase: ShooterPhase;
		readonly save: ShooterSaveData;
		readonly summary: ShooterHudSummary;
		readonly medal: ShooterMedal;
		readonly rank: ShooterRank;
		readonly isNewBest: boolean;
		readonly rewardSummary?: RunRewardSummary | null;
		readonly showWaveBreather?: boolean;
	}): void {
		this.lastSaveSnapshot = input.save;
		if (input.phase !== 'menu') this.closeSubModals();
		const rec = input.save.records[input.save.selectedArenaId];
		const rewardKey = input.rewardSummary
			? `${input.rewardSummary.xpEarned}:${input.rewardSummary.coinsEarned}:${input.rewardSummary.leveledUp ? 1 : 0}`
			: '';
		const key = `${input.phase}:${input.save.selectedArenaId}:${input.save.selectedWeaponId}:${input.save.fireMode}:${rec.bestScore}:${rec.bestRank}:${input.medal}:${input.rank}:${input.isNewBest}:${input.showWaveBreather ? 1 : 0}:${rewardKey}`;
		if (this.renderedKey === key && input.phase !== 'menu') return;
		this.renderedKey = key;

		this.panelHost.replaceChildren();
		updatePerkBadges(this.badges, input.summary.perks);
		const inPlay = input.phase === 'playing';
		this.panelHost.classList.toggle('pointer-events-none', inPlay);
		this.panelHost.classList.toggle('p-0', input.phase === 'menu');
		this.panelHost.classList.toggle('p-4', input.phase !== 'menu');

		if (inPlay) return;
		if (input.phase === 'wave-clear') {
			if (input.showWaveBreather) {
				this.panelHost.appendChild(this.buildWaveBreather(input.summary.wave));
				return;
			}
			this.panelHost.appendChild(
				perkDraft(input.summary.perks, input.summary.wave, this.callbacks.choosePerk)
			);
			return;
		}
		if (input.phase === 'menu') {
			const dash = buildShooterDashboard(input.save, {
				onSelectArena: this.callbacks.onSelectArena,
				onSelectMenuWeapon: this.callbacks.onSelectMenuWeapon,
				onSetFireMode: this.callbacks.onSetFireMode,
				onOpenArsenal: () => {
					this.subModal = 'arsenal';
					if (this.lastSaveSnapshot) {
						this.arsenalModal.show(
							this.lastSaveSnapshot,
							this.lastPurchasePending,
							this.lastEconomyError
						);
					}
				},
				onOpenArmory: () => {
					this.subModal = 'armory';
					if (this.lastSaveSnapshot) {
						this.armoryModal.show(
							this.lastSaveSnapshot,
							this.lastPurchasePending,
							this.lastEconomyError
						);
					}
				},
				onStartPlay: this.callbacks.onStartPlay
			});
			this.panelHost.appendChild(dash);
			if (this.subModal === 'arsenal') {
				this.arsenalModal.show(input.save, this.lastPurchasePending, this.lastEconomyError);
			} else if (this.subModal === 'armory') {
				this.armoryModal.show(input.save, this.lastPurchasePending, this.lastEconomyError);
			}
			return;
		}
		if (input.phase === 'paused') {
			this.panelHost.appendChild(this.buildPauseCard());
			return;
		}
		this.panelHost.appendChild(this.buildGameOverCard(input));
	}

	private buildWaveBreather(wave: number): HTMLDivElement {
		const wrap = document.createElement('div');
		wrap.setAttribute('data-testid', 'shooter-wave-breather');
		wrap.className =
			'pointer-events-none rounded-xl border border-(--ka-border) bg-(--ka-surface)/96 px-6 py-4 text-center text-(--ka-ink) shadow-xl';
		const eyebrow = document.createElement('p');
		eyebrow.className =
			'font-mono text-[11px] font-semibold tracking-[0.2em] text-(--ka-ink-muted) uppercase';
		eyebrow.textContent = 'Sector Secured';
		const h = document.createElement('h2');
		h.className = 'mt-1 text-2xl font-bold tracking-tight';
		h.textContent = `Wave ${wave} Clear`;
		const sub = document.createElement('p');
		sub.className = 'mt-1 text-xs text-(--ka-ink-secondary)';
		sub.textContent = 'Preparing tactical perk draft…';
		wrap.append(eyebrow, h, sub);
		return wrap;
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
		btn.className = primary ? 'sh-btn-primary' : 'sh-btn';
		btn.addEventListener('click', () => {
			btn.blur();
			onClick();
		});
		return btn;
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
		readonly rank: ShooterRank;
		readonly isNewBest: boolean;
		readonly rewardSummary?: RunRewardSummary | null;
	}): HTMLDivElement {
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'shooter-gameover-modal');
		card.setAttribute('role', 'dialog');
		card.className =
			'pointer-events-auto w-full max-w-sm rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl';
		const h = document.createElement('h2');
		h.className = 'text-lg font-bold';
		h.textContent = input.isNewBest ? 'New Sector Record' : 'Operator Down';

		const scoreRow = document.createElement('div');
		scoreRow.className = 'mt-2 flex items-baseline justify-center gap-3';
		const score = document.createElement('p');
		score.setAttribute('data-testid', 'shooter-final-score');
		score.className = 'font-mono text-2xl font-bold';
		score.textContent = formatShooterScore(input.summary.score);
		if (input.rank !== 'none') {
			const rankEl = document.createElement('span');
			rankEl.setAttribute('data-testid', 'shooter-final-rank');
			rankEl.className = `font-mono text-xl font-bold ${RANK_TONE[input.rank]}`;
			rankEl.textContent = `RANK ${input.rank}`;
			scoreRow.append(score, rankEl);
		} else {
			scoreRow.appendChild(score);
		}

		const acc =
			input.summary.shotsFired > 0
				? Math.min(100, Math.round((input.summary.shotsHit / input.summary.shotsFired) * 100))
				: 0;
		const stats = document.createElement('p');
		stats.className = 'mt-2 text-xs text-(--ka-ink-secondary)';
		stats.textContent = `Wave ${input.summary.wave} · ${input.summary.kills} Kills (${input.summary.critKills} Crit) · ${acc}% Acc · Peak x${(1 + input.summary.peakCombo * 0.05).toFixed(2)} · Medal ${input.medal.toUpperCase()}`;

		card.append(h, scoreRow, stats);

		if (
			input.rewardSummary &&
			(input.rewardSummary.xpEarned > 0 || input.rewardSummary.coinsEarned > 0)
		) {
			const recap = document.createElement('div');
			recap.setAttribute('data-testid', 'shooter-reward-recap');
			recap.className =
				'mt-3 rounded-lg border px-3 py-2 font-mono text-xs font-bold flex items-center justify-center gap-3';
			recap.style.borderColor = 'var(--sh-accent)';
			recap.style.background = 'var(--sh-amber-dim)';
			const xpSpan = document.createElement('span');
			xpSpan.style.color = 'var(--sh-steel)';
			xpSpan.textContent = `+${input.rewardSummary.xpEarned} XP`;
			const crdSpan = document.createElement('span');
			crdSpan.style.color = 'var(--sh-accent)';
			crdSpan.textContent = `+${input.rewardSummary.coinsEarned} CRD`;
			recap.append(xpSpan, crdSpan);
			if (input.rewardSummary.leveledUp) {
				const lv = document.createElement('span');
				lv.textContent = `LV.${input.rewardSummary.newLevel}!`;
				recap.append(lv);
			}
			card.append(recap);
		}

		const row = document.createElement('div');
		row.className = 'mt-4 flex flex-wrap justify-center gap-2';
		row.append(
			this.makeButton('Deploy Again', 'shooter-play-again-btn', true, this.callbacks.onRestart),
			this.makeButton(
				'Command Deck',
				'shooter-results-menu-btn',
				false,
				this.callbacks.onBackToMenu
			)
		);
		card.append(row);
		return card;
	}

	destroy(): void {
		if (this.streakHideTimer !== null) {
			clearTimeout(this.streakHideTimer);
			this.streakHideTimer = null;
		}
		this.arsenalModal.destroy();
		this.armoryModal.destroy();
		this.unmountTheme();
		this.root.remove();
	}
}
