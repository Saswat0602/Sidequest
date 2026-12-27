import { SHOOTER_ARENAS } from '#lib/games/shooter/game/arenas.js';
import {
	SHOOTER_MAX_LEVEL,
	SHOOTER_UPGRADE_ORDER
} from '#lib/games/shooter/game/armory-catalog.js';
import { formatShooterScore } from '#lib/games/shooter/game/rules.js';
import type {
	ShooterArenaId,
	ShooterFireMode,
	ShooterRank,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import { WEAPON_ORDER, WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import {
	canPurchaseShooterUpgrade,
	readShooterEconomy
} from '#lib/games/shooter/progression/economy.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import { createArenaPreviewSvg } from '#lib/games/shooter/renderer/arena-preview.js';
import { createWeaponIconSvg } from '#lib/games/shooter/renderer/weapon-icons.js';
import { getLevelProgress } from '#lib/platform/progression/economy.js';

export interface ShooterDashboardCallbacks {
	readonly onSelectArena: (arenaId: ShooterArenaId) => void;
	readonly onSelectMenuWeapon: (weaponId: WeaponId) => void;
	readonly onSetFireMode: (mode: ShooterFireMode) => void;
	readonly onOpenArsenal: () => void;
	readonly onOpenArmory: () => void;
	readonly onStartPlay: () => void;
}

const RANK_TONE: Readonly<Record<ShooterRank, string>> = {
	S: '#e5a94c',
	A: '#58b888',
	B: '#6da8cf',
	C: 'var(--sh-ink-2)',
	none: 'var(--sh-muted)'
};

function makeRailIcon(kind: 'arsenal' | 'armory'): SVGSVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '1.8');
	svg.setAttribute('class', 'h-6 w-6');
	svg.setAttribute('aria-hidden', 'true');
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute(
		'd',
		kind === 'arsenal'
			? 'M3 10h13l2-2h3v4h-3l-2 2h-4l-1 4H8l1-4H3v-4Z'
			: 'M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z'
	);
	svg.appendChild(path);
	return svg;
}

/**
 * Full-bleed Operations Command Dashboard for Shooter — floats cleanly above the live PixiJS arena.
 */
export function buildShooterDashboard(
	save: ShooterSaveData,
	callbacks: ShooterDashboardCallbacks
): HTMLDivElement {
	const econ = readShooterEconomy(save);
	const prog = getLevelProgress(econ.wallet.xp, SHOOTER_MAX_LEVEL);
	const canUpgrade = SHOOTER_UPGRADE_ORDER.some((id) => canPurchaseShooterUpgrade(econ, id).ok);

	const root = document.createElement('div');
	root.className = 'sh-dash';
	root.dataset.testid = 'shooter-menu';

	// Top bar: Wordmark | Operator LV/XP + Credits Pill
	const top = document.createElement('div');
	top.className = 'sh-top';
	const brand = document.createElement('div');
	brand.className = 'sh-brand';
	const kicker = document.createElement('span');
	kicker.className = 'sh-brand-kicker';
	kicker.textContent = 'Tactical Wave Arena // Ops Command';
	const h1 = document.createElement('h1');
	h1.className = 'sh-brand-title';
	h1.textContent = 'SHOOTER';
	brand.append(kicker, h1);

	const walletRow = document.createElement('div');
	walletRow.className = 'sh-wallet-row';
	const lvPill = document.createElement('div');
	lvPill.className = 'sh-pill';
	lvPill.dataset.testid = 'shooter-dash-level';
	const lvTxt = document.createElement('span');
	lvTxt.textContent = `LV.${prog.level}`;
	const xpTrack = document.createElement('div');
	xpTrack.className = 'sh-xp-track';
	const xpFill = document.createElement('div');
	xpFill.className = 'sh-xp-fill';
	xpFill.style.width = `${Math.round(prog.progress * 100)}%`;
	xpTrack.appendChild(xpFill);
	lvPill.append(lvTxt, xpTrack);

	const crdPill = document.createElement('button');
	crdPill.type = 'button';
	crdPill.className = 'sh-pill sh-pill-btn';
	crdPill.dataset.testid = 'shooter-dash-credits';
	crdPill.addEventListener('click', () => {
		crdPill.blur();
		callbacks.onOpenArmory();
	});
	const crdVal = document.createElement('span');
	crdVal.style.color = 'var(--sh-accent)';
	crdVal.textContent = `◈ ${econ.wallet.coins.toLocaleString('en-US')} CRD`;
	const plus = document.createElement('span');
	plus.className = 'sh-plus';
	plus.textContent = '+';
	crdPill.append(crdVal, plus);
	walletRow.append(lvPill, crdPill);
	top.append(brand, walletRow);

	// Middle row: Left ARSENAL rail | Center Sectors + Quick Loadout | Right ARMORY rail
	const mid = document.createElement('div');
	mid.className = 'sh-mid';

	const arsenalRail = document.createElement('button');
	arsenalRail.type = 'button';
	arsenalRail.className = 'sh-rail';
	arsenalRail.dataset.testid = 'shooter-rail-arsenal';
	arsenalRail.addEventListener('click', () => {
		arsenalRail.blur();
		callbacks.onOpenArsenal();
	});
	const aCnt = document.createElement('span');
	aCnt.className = 'sh-rail-count';
	aCnt.textContent = `${econ.unlockedWeapons.length}/${WEAPON_ORDER.length}`;
	arsenalRail.append(makeRailIcon('arsenal'), document.createTextNode('ARSENAL'), aCnt);

	const center = document.createElement('div');
	center.className = 'sh-center';
	const heading = document.createElement('h2');
	heading.className = 'sh-heading';
	heading.textContent = 'Select Deployment Sector';

	const sectorGrid = document.createElement('div');
	sectorGrid.className = 'sh-sectors';
	for (const arena of SHOOTER_ARENAS) {
		const selected = save.selectedArenaId === arena.id;
		const rec = save.records[arena.id];
		const card = document.createElement('button');
		card.type = 'button';
		card.dataset.testid = `shooter-arena-${arena.id}`;
		card.className = selected ? 'sh-sector-card sh-sector-selected' : 'sh-sector-card';
		const preview = createArenaPreviewSvg(arena, 'h-12 w-18 shrink-0');
		const meta = document.createElement('span');
		meta.className = 'min-w-0 flex-1';
		const title = document.createElement('strong');
		title.className = 'block text-sm font-extrabold tracking-wide';
		title.textContent = arena.name;
		const desc = document.createElement('span');
		desc.className = 'block text-xs leading-snug';
		desc.style.color = 'var(--sh-ink-2)';
		desc.textContent = arena.tagline;
		const stats = document.createElement('span');
		stats.className = 'mt-0.5 flex items-center gap-2 font-mono text-[10px]';
		stats.style.color = 'var(--sh-muted)';
		stats.textContent =
			rec.bestScore > 0
				? `BEST ${formatShooterScore(rec.bestScore)} · ${rec.medal.toUpperCase()}`
				: `GOLD ${formatShooterScore(arena.parMedals.gold)}`;
		if (rec.bestRank !== 'none') {
			const rk = document.createElement('span');
			rk.className = 'font-bold';
			rk.style.color = RANK_TONE[rec.bestRank];
			rk.textContent = `RANK ${rec.bestRank}`;
			stats.appendChild(rk);
		}
		meta.append(title, desc, stats);
		card.append(preview, meta);
		card.addEventListener('click', () => {
			card.blur();
			callbacks.onSelectArena(arena.id);
		});
		sectorGrid.appendChild(card);
	}

	// Quick 4-slot starting gun strip
	const strip = document.createElement('div');
	strip.className = 'sh-loadout-strip';
	const stripLabel = document.createElement('div');
	stripLabel.className = 'sh-strip-label';
	const lblLeft = document.createElement('span');
	lblLeft.textContent = 'Starting Loadout (1–4, Q, Wheel)';
	const lblRight = document.createElement('button');
	lblRight.type = 'button';
	lblRight.className = 'cursor-pointer font-mono text-[10px] font-bold underline';
	lblRight.style.color = 'var(--sh-accent)';
	lblRight.textContent = `ALL ${WEAPON_ORDER.length} GUNS →`;
	lblRight.addEventListener('click', () => callbacks.onOpenArsenal());
	stripLabel.append(lblLeft, lblRight);

	const loadoutGrid = document.createElement('div');
	loadoutGrid.className = 'sh-loadout-grid';
	loadoutGrid.dataset.testid = 'shooter-menu-weapons';
	econ.loadout.forEach((id, idx) => {
		const spec = WEAPON_SPECS[id];
		const selected = save.selectedWeaponId === id;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.dataset.testid = `shooter-menu-weapon-${id}`;
		btn.className = selected ? 'sh-slot-card sh-slot-selected' : 'sh-slot-card';
		btn.append(createWeaponIconSvg(id, 'h-4 w-8 shrink-0'));
		const info = document.createElement('span');
		info.className = 'min-w-0 flex-1';
		const nm = document.createElement('strong');
		nm.className = 'block truncate text-xs font-bold';
		nm.textContent = `${idx + 1} · ${spec.shortLabel}`;
		const role = document.createElement('span');
		role.className = 'block truncate font-mono text-[10px]';
		role.style.color = 'var(--sh-ink-2)';
		role.textContent = spec.roleTag;
		info.append(nm, role);
		btn.append(info);
		btn.addEventListener('click', () => {
			btn.blur();
			callbacks.onSelectMenuWeapon(id);
		});
		loadoutGrid.appendChild(btn);
	});
	strip.append(stripLabel, loadoutGrid);
	center.append(heading, sectorGrid, strip);

	const armoryRail = document.createElement('button');
	armoryRail.type = 'button';
	armoryRail.className = 'sh-rail';
	armoryRail.dataset.testid = 'shooter-rail-armory';
	armoryRail.addEventListener('click', () => {
		armoryRail.blur();
		callbacks.onOpenArmory();
	});
	if (canUpgrade) {
		const dot = document.createElement('span');
		dot.className = 'sh-rail-dot';
		armoryRail.appendChild(dot);
	}
	const ranks = SHOOTER_UPGRADE_ORDER.reduce((sum, id) => sum + econ.upgrades[id], 0);
	const uCnt = document.createElement('span');
	uCnt.className = 'sh-rail-count';
	uCnt.textContent = `${ranks}/${SHOOTER_UPGRADE_ORDER.length * 5}`;
	armoryRail.append(makeRailIcon('armory'), document.createTextNode('ARMORY'), uCnt);

	mid.append(arsenalRail, center, armoryRail);

	// Bottom bar: Fire Mode | Arsenal & Armory buttons | Deploy CTA
	const bottom = document.createElement('div');
	bottom.className = 'sh-bottom';
	const leftActions = document.createElement('div');
	leftActions.className = 'sh-bottom-group';

	for (const mode of [
		{ id: 'auto' as const, label: 'Auto-Fire' },
		{ id: 'manual' as const, label: 'Manual Aim' }
	]) {
		const active = save.fireMode === mode.id;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.dataset.testid = `shooter-mode-${mode.id}`;
		btn.setAttribute('aria-pressed', String(active));
		btn.className = active ? 'sh-btn sh-btn-active' : 'sh-btn';
		btn.textContent = mode.label;
		btn.addEventListener('click', () => {
			btn.blur();
			callbacks.onSetFireMode(mode.id);
		});
		leftActions.appendChild(btn);
	}

	const rightActions = document.createElement('div');
	rightActions.className = 'sh-bottom-group';
	const arsBtn = document.createElement('button');
	arsBtn.type = 'button';
	arsBtn.className = 'sh-btn';
	arsBtn.dataset.testid = 'shooter-open-arsenal';
	arsBtn.textContent = `Arsenal (${econ.unlockedWeapons.length}/${WEAPON_ORDER.length})`;
	arsBtn.addEventListener('click', () => {
		arsBtn.blur();
		callbacks.onOpenArsenal();
	});
	const armBtn = document.createElement('button');
	armBtn.type = 'button';
	armBtn.className = 'sh-btn';
	armBtn.dataset.testid = 'shooter-open-armory';
	armBtn.textContent = `Armory (${ranks}/${SHOOTER_UPGRADE_ORDER.length * 5})`;
	armBtn.addEventListener('click', () => {
		armBtn.blur();
		callbacks.onOpenArmory();
	});
	const deployBtn = document.createElement('button');
	deployBtn.type = 'button';
	deployBtn.className = 'sh-btn-primary';
	deployBtn.dataset.testid = 'shooter-start-btn';
	deployBtn.textContent = 'Deploy ▶';
	deployBtn.addEventListener('click', () => {
		deployBtn.blur();
		callbacks.onStartPlay();
	});
	rightActions.append(arsBtn, armBtn, deployBtn);
	bottom.append(leftActions, rightActions);

	root.append(top, mid, bottom);
	return root;
}
