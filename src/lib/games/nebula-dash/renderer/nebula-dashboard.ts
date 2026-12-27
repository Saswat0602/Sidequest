import {
	computePowerupScaling,
	getPermUpgradeCost,
	PERM_UPGRADE_ORDER
} from '#lib/games/nebula-dash/game/armory-catalog.js';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '#lib/games/nebula-dash/game/catalog.js';
import { formatDailyLabel } from '#lib/games/nebula-dash/game/engine-spawn.js';
import {
	FLEET_SHIP_ORDER,
	FLEET_SHIPS,
	PILOT_MAX_LEVEL,
	type FleetShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { DifficultyId } from '#lib/games/nebula-dash/game/types.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import { createSpriteDataUri } from '#lib/games/nebula-dash/renderer/svg-defs.js';
import { getLevelProgress } from '#lib/platform/progression/economy.js';

export interface NebulaDashboardCallbacks {
	readonly onSelectDiff: (diff: DifficultyId) => void;
	readonly onToggleDaily: () => void;
	readonly onToggleBossRush: () => void;
	readonly onOpenHangar: () => void;
	readonly onOpenArmory: () => void;
	readonly onDeploy: (dailyOverride?: boolean, bossRushOverride?: boolean) => void;
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	cls: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = cls;
	if (text !== undefined) node.textContent = text;
	return node;
}

function makeRailIcon(kind: 'hangar' | 'armory'): SVGSVGElement {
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
		kind === 'hangar'
			? 'M12 3l6 10-3 1-3 7-3-7-3-1L12 3Z'
			: 'M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z'
	);
	svg.appendChild(path);
	return svg;
}

/**
 * Full-bleed Aerospace Command Dashboard for Nebula Dash — floats above the live starfield.
 */
export function buildNebulaDashboard(
	save: NebulaSaveData,
	selectedDiff: DifficultyId,
	selectedShip: FleetShipId,
	dailyMode: boolean,
	bossRush: boolean,
	callbacks: NebulaDashboardCallbacks
): HTMLDivElement {
	const econ = readNebulaEconomy(save);
	const prog = getLevelProgress(econ.wallet.xp, PILOT_MAX_LEVEL);
	const scaling = computePowerupScaling(econ.wallet.level);
	const shipSpec = FLEET_SHIPS[selectedShip];
	const totalRanks = PERM_UPGRADE_ORDER.reduce((sum, id) => sum + econ.permUpgrades[id], 0);
	const canUpgrade = PERM_UPGRADE_ORDER.some((id) => {
		const rank = econ.permUpgrades[id];
		return rank < 5 && econ.wallet.coins >= getPermUpgradeCost(id, rank);
	});

	const root = makeEl('div', 'nd-dash');

	// Top Bar: Brand + Pilot LV/XP + Clickable SHD Wallet Pill
	const top = makeEl('div', 'nd-dash-top');
	const brand = makeEl('div', 'space-y-0.5');
	const kicker = makeEl(
		'p',
		'font-mono text-[10px] font-bold tracking-[0.2em] uppercase',
		'Fleet Command // Aerospace Ops'
	);
	kicker.style.color = 'var(--nd-cyan)';
	const h1 = makeEl('h1', 'm-0 text-2xl font-extrabold tracking-[0.12em]', 'NEBULA DASH');
	brand.append(kicker, h1);

	const stats = makeEl('div', 'flex items-center gap-2.5 flex-wrap');
	const lvPill = makeEl(
		'div',
		'flex items-center gap-2.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold'
	);
	lvPill.style.borderColor = 'var(--nd-border)';
	lvPill.style.background = 'var(--nd-panel)';
	const lvTxt = makeEl('span', '', `LV.${prog.level}`);
	const xpTrack = makeEl('div', 'nd-track h-1.5 w-16 rounded-full');
	const xpFill = makeEl('div', 'h-full');
	xpFill.style.backgroundColor = 'var(--nd-cyan)';
	xpFill.style.width = `${Math.round(prog.progress * 100)}%`;
	xpTrack.append(xpFill);
	const tierTxt = makeEl('span', 'text-[10px]', `PU T${scaling.tier}`);
	tierTxt.style.color = 'var(--nd-muted)';
	lvPill.append(lvTxt, xpTrack, tierTxt);

	const shardBtn = makeEl(
		'button',
		'nd-shard-pill flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-xs font-bold'
	);
	shardBtn.type = 'button';
	shardBtn.addEventListener('click', () => {
		shardBtn.blur();
		callbacks.onOpenArmory();
	});
	const totalEarned = Math.max(econ.wallet.coins, econ.wallet.lifetimeCoins);
	const shardText = makeEl('span', '', `◈ ${econ.wallet.coins.toLocaleString()} SHD`);
	shardText.title = `Total Earned: ${totalEarned.toLocaleString()} SHD`;
	const plus = makeEl(
		'span',
		'inline-flex h-5 w-5 items-center justify-center rounded text-sm font-black leading-none',
		'+'
	);
	plus.style.backgroundColor = 'var(--nd-amber)';
	plus.style.color = '#0f1824';
	shardBtn.append(shardText, plus);
	stats.append(lvPill, shardBtn);
	top.append(brand, stats);

	// Middle Row: Left HANGAR Rail | 3 Sortie Mode Cards | Right ARMORY Rail
	const mid = makeEl('div', 'nd-dash-mid');

	const hangarRail = makeEl('button', 'nd-dash-rail');
	hangarRail.type = 'button';
	hangarRail.dataset.testid = 'nebula-rail-hangar';
	hangarRail.addEventListener('click', () => {
		hangarRail.blur();
		callbacks.onOpenHangar();
	});
	const hCount = makeEl(
		'span',
		'text-[9px]',
		`${econ.unlockedShips.length}/${FLEET_SHIP_ORDER.length}`
	);
	hCount.style.color = 'var(--nd-muted)';
	hangarRail.append(makeRailIcon('hangar'), document.createTextNode('HANGAR'), hCount);

	const center = makeEl('div', 'nd-dash-center');
	const heading = makeEl(
		'h2',
		'm-0 text-center text-lg font-extrabold tracking-[0.16em] uppercase sm:text-xl',
		'Select a Sortie'
	);

	const cards = makeEl('div', 'nd-dash-cards');

	// Card 1: Campaign
	const camp = makeEl('div', 'nd-mode-card');
	camp.append(
		makeEl('div', 'font-mono text-sm font-extrabold tracking-widest uppercase', 'Campaign')
	);
	const shipImg = document.createElement('img');
	shipImg.src = createSpriteDataUri(shipSpec.sprite, econ.selectedSkinId);
	shipImg.alt = shipSpec.name;
	shipImg.className = 'nd-ship-float h-12 w-12 object-contain';
	camp.append(shipImg);
	const campRec = save.records[selectedDiff];
	const campBest = makeEl(
		'div',
		'font-mono text-[11px]',
		campRec.bestRank
			? `BEST ${campRec.bestScore.toLocaleString()} · RANK ${campRec.bestRank}`
			: `BEST ${campRec.bestScore.toLocaleString()}`
	);
	campBest.style.color = 'var(--nd-ink-2)';
	const diffRow = makeEl('div', 'grid w-full grid-cols-3 gap-1');
	for (const id of DIFFICULTY_ORDER) {
		const spec = DIFFICULTIES[id];
		const active = id === selectedDiff && !dailyMode && !bossRush;
		const btn = makeEl(
			'button',
			active
				? 'nd-tab nd-tab-active rounded px-1 py-1 font-mono text-[10px] font-bold'
				: 'nd-tab rounded px-1 py-1 font-mono text-[10px] font-bold',
			spec.label.split(' ')[0]
		);
		btn.type = 'button';
		btn.dataset.testid = `nebula-diff-${id}`;
		btn.dataset.selected = active ? 'true' : 'false';
		btn.addEventListener('click', () => {
			btn.blur();
			callbacks.onSelectDiff(id);
		});
		diffRow.append(btn);
	}
	const campActions = makeEl('div', 'mt-auto flex w-full flex-col gap-1.5');
	const selShipBtn = makeEl(
		'button',
		'nd-btn w-full rounded py-1.5 font-mono text-[11px] font-bold',
		`Ship: ${shipSpec.shortName}`
	);
	selShipBtn.type = 'button';
	selShipBtn.addEventListener('click', () => {
		selShipBtn.blur();
		callbacks.onOpenHangar();
	});
	const campPlay = makeEl(
		'button',
		'nd-btn-primary w-full rounded py-2 font-mono text-xs font-extrabold tracking-wider uppercase',
		'Deploy ▶'
	);
	campPlay.type = 'button';
	campPlay.addEventListener('click', () => {
		campPlay.blur();
		callbacks.onDeploy(false, false);
	});
	campActions.append(selShipBtn, campPlay);
	camp.append(campBest, diffRow, campActions);

	// Card 2: Daily Challenge
	const daily = makeEl('div', 'nd-mode-card nd-mode-card-daily');
	daily.append(
		makeEl('div', 'font-mono text-sm font-extrabold tracking-widest uppercase', 'Daily')
	);
	const dailyTag = makeEl('div', 'font-mono text-2xl font-black tracking-wide', formatDailyLabel());
	dailyTag.style.color = 'var(--nd-amber)';
	const dailyDesc = makeEl(
		'p',
		'm-0 text-xs leading-snug',
		'Shared seed & fair stock interceptor for leaderboard parity.'
	);
	dailyDesc.style.color = 'var(--nd-ink-2)';
	const dailyActions = makeEl('div', 'mt-auto flex w-full flex-col gap-1.5');
	const dailyToggle = makeEl(
		'button',
		dailyMode
			? 'nd-btn w-full rounded py-1.5 font-mono text-[11px] font-bold'
			: 'nd-btn w-full rounded py-1.5 font-mono text-[11px] font-bold',
		dailyMode ? 'Daily Selected' : 'Select Daily'
	);
	dailyToggle.type = 'button';
	dailyToggle.dataset.testid = 'nebula-daily-toggle';
	dailyToggle.dataset.active = dailyMode ? 'true' : 'false';
	if (dailyMode) {
		dailyToggle.style.borderColor = 'var(--nd-amber)';
		dailyToggle.style.color = 'var(--nd-amber)';
	}
	dailyToggle.addEventListener('click', () => {
		dailyToggle.blur();
		callbacks.onToggleDaily();
	});
	const dailyLaunch = makeEl(
		'button',
		'nd-btn-primary w-full rounded py-2 font-mono text-xs font-extrabold tracking-wider uppercase',
		'Launch ▶'
	);
	dailyLaunch.type = 'button';
	dailyLaunch.addEventListener('click', () => {
		dailyLaunch.blur();
		callbacks.onDeploy(true, false);
	});
	dailyActions.append(dailyToggle, dailyLaunch);
	daily.append(dailyTag, dailyDesc, dailyActions);

	// Card 3: Boss Rush
	const rush = makeEl('div', 'nd-mode-card nd-mode-card-boss');
	rush.append(
		makeEl('div', 'font-mono text-sm font-extrabold tracking-widest uppercase', 'Boss Rush')
	);
	const rushHero = makeEl(
		'div',
		'font-mono text-2xl font-black',
		`${(save.bossRushBestScore ?? 0).toLocaleString()}`
	);
	rushHero.style.color = 'var(--nd-red)';
	const rushDesc = makeEl(
		'p',
		'm-0 text-xs leading-snug',
		`Back-to-back capital bosses · ${save.bossRushVictories ?? 0} cleared`
	);
	rushDesc.style.color = 'var(--nd-ink-2)';
	const rushActions = makeEl('div', 'mt-auto flex w-full flex-col gap-1.5');
	const rushToggle = makeEl(
		'button',
		'nd-btn w-full rounded py-1.5 font-mono text-[11px] font-bold',
		bossRush ? 'Boss Rush Selected' : 'Select Rush'
	);
	rushToggle.type = 'button';
	rushToggle.dataset.testid = 'nebula-boss-rush-toggle';
	rushToggle.dataset.active = bossRush ? 'true' : 'false';
	if (bossRush) {
		rushToggle.style.borderColor = 'var(--nd-red)';
		rushToggle.style.color = 'var(--nd-red)';
	}
	rushToggle.addEventListener('click', () => {
		rushToggle.blur();
		callbacks.onToggleBossRush();
	});
	const rushLaunch = makeEl(
		'button',
		'nd-btn-primary w-full rounded py-2 font-mono text-xs font-extrabold tracking-wider uppercase',
		'Engage ▶'
	);
	rushLaunch.type = 'button';
	rushLaunch.addEventListener('click', () => {
		rushLaunch.blur();
		callbacks.onDeploy(false, true);
	});
	rushActions.append(rushToggle, rushLaunch);
	rush.append(rushHero, rushDesc, rushActions);

	cards.append(camp, daily, rush);
	center.append(heading, cards);

	const armoryRail = makeEl('button', 'nd-dash-rail');
	armoryRail.type = 'button';
	armoryRail.addEventListener('click', () => {
		armoryRail.blur();
		callbacks.onOpenArmory();
	});
	if (canUpgrade) armoryRail.append(makeEl('span', 'nd-dash-dot'));
	const aCount = makeEl('span', 'text-[9px]', `${totalRanks}/35`);
	aCount.style.color = 'var(--nd-muted)';
	armoryRail.append(makeRailIcon('armory'), document.createTextNode('ARMORY'), aCount);

	mid.append(hangarRail, center, armoryRail);

	// Bottom Dock: Active Fighter Summary + Fleet/Armory + Primary Deploy
	const bottom = makeEl('div', 'nd-dash-bottom');
	const totalNote = makeEl(
		'div',
		'font-mono text-[11px]',
		`TOTAL ${totalEarned.toLocaleString()} SHD · ${shipSpec.name}`
	);
	totalNote.style.color = 'var(--nd-ink-2)';

	const actions = makeEl('div', 'flex flex-wrap items-center gap-2');
	const fleetBtn = makeEl(
		'button',
		'nd-btn rounded px-3.5 py-2 font-mono text-xs font-bold',
		`Fleet & Skins (${econ.unlockedShips.length}/${FLEET_SHIP_ORDER.length})`
	);
	fleetBtn.type = 'button';
	fleetBtn.dataset.testid = 'nebula-tab-hangar';
	fleetBtn.addEventListener('click', () => {
		fleetBtn.blur();
		callbacks.onOpenHangar();
	});
	const armoryBtn = makeEl(
		'button',
		'nd-btn rounded px-3.5 py-2 font-mono text-xs font-bold',
		`Armory (${totalRanks}/35)`
	);
	armoryBtn.type = 'button';
	armoryBtn.dataset.testid = 'nebula-open-armory';
	armoryBtn.addEventListener('click', () => {
		armoryBtn.blur();
		callbacks.onOpenArmory();
	});
	const deployBtn = makeEl(
		'button',
		'nd-btn-primary rounded px-5 py-2 font-mono text-xs font-extrabold tracking-wider uppercase',
		bossRush ? 'Engage Rush ▶' : dailyMode ? 'Launch Daily ▶' : 'Deploy Sortie ▶'
	);
	deployBtn.type = 'button';
	deployBtn.dataset.testid = 'nebula-deploy-btn';
	deployBtn.addEventListener('click', () => {
		deployBtn.blur();
		callbacks.onDeploy();
	});
	actions.append(fleetBtn, armoryBtn, deployBtn);
	bottom.append(totalNote, actions);

	root.append(top, mid, bottom);
	return root;
}
