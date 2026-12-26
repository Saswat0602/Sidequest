import { FLEET_SHIPS, type FleetShipId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { NebulaEconomySnapshot } from '#lib/games/nebula-dash/progression/economy.js';
import {
	SHIP_SKIN_ORDER,
	SHIP_SKINS,
	type ShipSkinId
} from '#lib/games/nebula-dash/renderer/assets/skins.js';
import { createSpriteDataUri } from '#lib/games/nebula-dash/renderer/svg-defs.js';
import { canUnlockItem } from '#lib/platform/progression/economy.js';

interface StatBarRefs {
	readonly fill: HTMLDivElement;
	readonly valEl: HTMLSpanElement;
	readonly deltaEl: HTMLSpanElement;
}

interface SkinSwatchRefs {
	readonly id: ShipSkinId;
	readonly btn: HTMLButtonElement;
	readonly metaEl: HTMLSpanElement;
}

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function formatDelta(diff: number, suffix = ''): string {
	if (Math.abs(diff) < 0.01) return '';
	const sign = diff > 0 ? '+' : '';
	return `${sign}${Math.round(diff)}${suffix}`;
}

export class NebulaShowcaseStage {
	readonly root: HTMLDivElement;
	private readonly stageAccent: HTMLDivElement;
	private readonly classTagEl: HTMLSpanElement;
	private readonly statusPillEl: HTMLSpanElement;
	private readonly nameEl: HTMLHeadingElement;
	private readonly roleEl: HTMLSpanElement;
	private readonly descEl: HTMLParagraphElement;
	private readonly imgEl: HTMLImageElement;
	private readonly costLabelEl: HTMLSpanElement;
	private readonly costBarWrap: HTMLDivElement;
	private readonly costBarFill: HTMLDivElement;
	private readonly primaryEl: HTMLSpanElement;
	private readonly passiveEl: HTMLSpanElement;
	private readonly ultEl: HTMLSpanElement;
	private readonly bars: {
		hull: StatBarRefs;
		shield: StatBarRefs;
		agility: StatBarRefs;
		firepower: StatBarRefs;
		utility: StatBarRefs;
	};
	private readonly skinSwatches: SkinSwatchRefs[] = [];
	private lastImgKey = '';

	constructor(callbacks: {
		readonly onSelectSkin: (skinId: ShipSkinId) => void;
		readonly onPurchaseSkin: (skinId: ShipSkinId) => void;
	}) {
		this.root = el('div', 'flex h-full min-w-0 flex-col justify-center gap-4');

		// Sleek Tactical Fighter Hangar Bay (3-column hero: Specs | Floating Ship | Unlock Progress)
		const stage = el('div', 'nd-stage flex flex-col gap-2 p-3.5');
		this.stageAccent = el('div', 'absolute inset-x-0 top-0 h-0.5');

		const topBar = el('div', 'flex items-center justify-between gap-2 text-[10px]');
		this.classTagEl = el('span', 'font-mono font-semibold tracking-widest uppercase', 'MK-I');
		this.statusPillEl = el(
			'span',
			'border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase',
			'ACTIVE'
		);
		topBar.append(this.classTagEl, this.statusPillEl);

		const heroGrid = el('div', 'grid grid-cols-1 items-center gap-3 sm:grid-cols-3');

		// Left info inside stage
		const leftInfo = el('div', 'space-y-1 text-center sm:text-left');
		this.nameEl = el('h3', 'text-lg font-semibold tracking-tight text-white', '');
		this.roleEl = el('span', 'block font-mono text-[10px] tracking-wider uppercase', '');
		this.roleEl.style.color = '#8fa6bc';
		this.descEl = el('p', 'text-[11px] leading-snug', '');
		this.descEl.style.color = '#9db2c6';
		leftInfo.append(this.nameEl, this.roleEl, this.descEl);

		// Center floating starfighter
		const shipFrame = el('div', 'flex h-32 items-center justify-center sm:h-40');
		this.imgEl = document.createElement('img');
		this.imgEl.alt = 'Selected starfighter showcase';
		this.imgEl.className = 'nd-ship-float h-32 w-32 object-contain sm:h-36 sm:w-36';
		shipFrame.append(this.imgEl);

		// Right weapon/unlock telemetry inside stage
		const rightInfo = el('div', 'space-y-2 text-[11px]');
		const mkChip = (label: string) => {
			const box = el('div', 'border-l-2 pl-2');
			box.style.borderColor = 'rgba(83,199,214,0.4)';
			const val = el('span', 'block leading-snug font-semibold text-white', '');
			const k = el('span', 'block font-mono text-[9px] tracking-wider uppercase', label);
			k.style.color = '#7c94ab';
			box.append(k, val);
			rightInfo.append(box);
			return val;
		};
		this.primaryEl = mkChip('Primary');
		this.ultEl = mkChip('Ultimate [X]');
		this.passiveEl = mkChip('Passive');

		heroGrid.append(leftInfo, shipFrame, rightInfo);

		// Inline SHD progress bar when inspecting locked ships
		this.costBarWrap = el('div', 'hidden items-center gap-2 border-t pt-2 text-[10px]');
		this.costBarWrap.style.borderColor = 'rgba(138,178,212,0.16)';
		this.costLabelEl = el('span', 'shrink-0 font-mono font-semibold', '');
		this.costLabelEl.style.color = '#efb64e';
		const costTrack = el('div', 'nd-track h-1.5 flex-1');
		this.costBarFill = el('div', 'h-full');
		this.costBarFill.style.backgroundColor = '#efb64e';
		costTrack.append(this.costBarFill);
		this.costBarWrap.append(this.costLabelEl, costTrack);

		stage.append(this.stageAccent, topBar, heroGrid, this.costBarWrap);

		// Compact Single-Row Livery Swatches
		const skinWrap = el('div', 'flex flex-wrap items-center justify-between gap-2 pb-2');
		skinWrap.style.borderBottom = '1px solid var(--nd-border)';
		const skinLbl = el(
			'span',
			'font-mono text-[10px] font-semibold tracking-wider uppercase',
			'Livery'
		);
		skinLbl.style.color = 'var(--nd-muted)';
		const skinRow = el('div', 'flex flex-wrap gap-1');
		for (const skinId of SHIP_SKIN_ORDER) {
			const spec = SHIP_SKINS[skinId];
			const btn = el(
				'button',
				'nd-btn flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium'
			);
			btn.type = 'button';
			btn.dataset.testid = `nebula-skin-${skinId}`;
			const swatch = el('span', 'h-2.5 w-2.5 shrink-0 border');
			swatch.style.backgroundColor = spec.accent;
			swatch.style.borderColor = 'rgba(255,255,255,0.22)';
			const metaEl = el('span', 'font-mono text-[9px]', '');
			metaEl.style.color = 'var(--nd-muted)';
			btn.append(
				swatch,
				el('span', 'font-semibold', spec.name.split(' ').pop() ?? spec.name),
				metaEl
			);
			btn.addEventListener('click', () => {
				if (btn.dataset.locked === 'true') callbacks.onPurchaseSkin(skinId);
				else callbacks.onSelectSkin(skinId);
				btn.blur();
			});
			this.skinSwatches.push({ id: skinId, btn, metaEl });
			skinRow.append(btn);
		}
		skinWrap.append(skinLbl, skinRow);

		// 5 Crisp Telemetry Stat Comparison Bars vs Bay 1
		const statsSection = el('div', 'space-y-1.5');
		const sHead = el('div', 'flex items-center justify-between text-[10px]');
		const sTitle = el(
			'span',
			'font-mono font-semibold tracking-wider uppercase',
			'Telemetry vs Bay 1'
		);
		sTitle.style.color = 'var(--nd-muted)';
		sHead.append(sTitle);
		statsSection.append(sHead);

		const makeBar = (label: string): StatBarRefs => {
			const row = el('div', 'grid grid-cols-3 items-center gap-2 text-[11px]');
			const lbl = el('span', 'truncate font-medium', label);
			lbl.style.color = 'var(--nd-ink-2)';
			const track = el('div', 'nd-track h-1.5 w-full');
			const fill = el('div', 'h-full');
			track.append(fill);
			const right = el('div', 'flex items-center justify-end gap-1.5 font-mono text-[10px]');
			const valEl = el('span', 'font-semibold', '');
			const deltaEl = el('span', 'text-[10px]', '');
			right.append(valEl, deltaEl);
			row.append(lbl, track, right);
			statsSection.append(row);
			return { fill, valEl, deltaEl };
		};
		this.bars = {
			hull: makeBar('Hull Integrity'),
			shield: makeBar('Shield Matrix'),
			agility: makeBar('Agility / Speed'),
			firepower: makeBar('Firepower Output'),
			utility: makeBar('Pierce / Evasion')
		};

		this.root.append(stage, skinWrap, statsSection);
	}

	private paintBar(
		ref: StatBarRefs,
		pct: number,
		valText: string,
		deltaText: string,
		positive: boolean,
		accent: string
	): void {
		ref.fill.style.width = `${Math.max(8, Math.min(100, Math.round(pct)))}%`;
		ref.fill.style.backgroundColor = accent;
		ref.valEl.textContent = valText;
		ref.deltaEl.textContent = deltaText;
		ref.deltaEl.style.color = deltaText === '' ? '' : positive ? '#45c88b' : '#ea6875';
	}

	sync(shipId: FleetShipId, econ: NebulaEconomySnapshot, purchasePending: boolean): void {
		const spec = FLEET_SHIPS[shipId];
		const baseShip = FLEET_SHIPS[econ.loadout[0] ?? 'mk1_viper'];
		const unlocked = econ.unlockedShips.includes(shipId);
		const isSelected = unlocked && shipId === econ.selectedFleetShip;
		const imgKey = `${shipId}|${econ.selectedSkinId}`;
		if (imgKey !== this.lastImgKey) {
			this.lastImgKey = imgKey;
			this.imgEl.src = createSpriteDataUri(spec.sprite, econ.selectedSkinId);
			this.imgEl.alt = spec.name;
		}

		this.stageAccent.style.backgroundColor = spec.accent;
		this.classTagEl.textContent = `${spec.name.split(' ')[0] ?? spec.shortName} · TIER ${spec.replayIndex === 0 ? 1 : spec.minLevel >= 20 ? 8 : spec.minLevel >= 16 ? 7 : spec.minLevel >= 12 ? 6 : spec.minLevel >= 9 ? 5 : spec.minLevel >= 6 ? 4 : spec.minLevel >= 4 ? 3 : 2}`;
		this.classTagEl.style.color = spec.accent;

		if (isSelected) {
			this.statusPillEl.textContent = 'ACTIVE BAY 1';
			this.statusPillEl.style.color = '#45c88b';
			this.statusPillEl.style.borderColor = 'rgba(69,200,139,0.45)';
		} else if (unlocked) {
			this.statusPillEl.textContent = 'READY IN HANGAR';
			this.statusPillEl.style.color = '#53c7d6';
			this.statusPillEl.style.borderColor = 'rgba(83,199,214,0.4)';
		} else {
			this.statusPillEl.textContent = `REQ LV.${spec.minLevel} · ${spec.coinCost.toLocaleString()} SHD`;
			this.statusPillEl.style.color = '#efb64e';
			this.statusPillEl.style.borderColor = 'rgba(239,182,78,0.4)';
		}

		this.nameEl.textContent = spec.name;
		this.roleEl.textContent = spec.role;
		this.descEl.textContent = spec.desc;

		this.costBarWrap.classList.toggle('hidden', unlocked);
		this.costBarWrap.classList.toggle('flex', !unlocked);
		if (!unlocked) {
			const pct = Math.min(100, Math.round((econ.wallet.coins / Math.max(1, spec.coinCost)) * 100));
			const have = econ.wallet.coins.toLocaleString();
			const need = spec.coinCost.toLocaleString();
			this.costLabelEl.textContent = `◈ ${have} / ${need} SHD (${pct}%)`;
			this.costBarFill.style.width = `${pct}%`;
		}

		this.paintBar(
			this.bars.hull,
			(spec.hullBase / 240) * 100,
			String(spec.hullBase),
			formatDelta(spec.hullBase - baseShip.hullBase),
			spec.hullBase >= baseShip.hullBase,
			'#45c88b'
		);
		this.paintBar(
			this.bars.shield,
			(spec.shieldBase / 145) * 100,
			String(spec.shieldBase),
			formatDelta(spec.shieldBase - baseShip.shieldBase),
			spec.shieldBase >= baseShip.shieldBase,
			'#6da8ec'
		);
		this.paintBar(
			this.bars.agility,
			(spec.speedMult / 1.25) * 100,
			`${spec.speedMult.toFixed(2)}×`,
			formatDelta((spec.speedMult - baseShip.speedMult) * 100, '%'),
			spec.speedMult >= baseShip.speedMult,
			'#53c7d6'
		);
		const dpsScore = spec.damageMult * spec.fireRateMult;
		const baseDps = baseShip.damageMult * baseShip.fireRateMult;
		this.paintBar(
			this.bars.firepower,
			(dpsScore / 1.7) * 100,
			`${dpsScore.toFixed(2)}×`,
			formatDelta((dpsScore - baseDps) * 100, '%'),
			dpsScore >= baseDps,
			'#efb64e'
		);
		const utilPct = spec.innatePierce * 28 + spec.phaseDodge * 140 + spec.permanentDrones * 20;
		const utilText =
			spec.phaseDodge > 0
				? `+${spec.innatePierce}P · ${Math.round(spec.phaseDodge * 100)}%`
				: `+${spec.innatePierce}P · ${spec.permanentDrones}D`;
		this.paintBar(this.bars.utility, Math.max(12, utilPct), utilText, '', true, spec.accent);

		this.primaryEl.textContent = spec.pattern.toUpperCase();
		this.passiveEl.textContent = spec.passiveLabel;
		this.ultEl.textContent = `${spec.ultimateName} · ${spec.ultimateCooldown}s`;

		for (const ref of this.skinSwatches) {
			const sk = SHIP_SKINS[ref.id];
			const skUnlocked = econ.unlockedSkins.includes(ref.id);
			const skSelected = skUnlocked && ref.id === econ.selectedSkinId;
			const check = canUnlockItem({
				requirement: { minLevel: sk.minLevel, coinCost: sk.coinCost },
				wallet: econ.wallet,
				alreadyUnlocked: skUnlocked
			});
			ref.btn.dataset.locked = skUnlocked ? 'false' : 'true';
			ref.btn.dataset.selected = skSelected ? 'true' : 'false';
			ref.btn.style.borderColor = skSelected ? sk.accent : '';
			ref.btn.style.backgroundColor = skSelected ? 'var(--nd-cyan-dim)' : '';
			ref.btn.disabled = !skUnlocked && (purchasePending || !check.ok);
			ref.metaEl.textContent = skUnlocked
				? skSelected
					? '●'
					: ''
				: check.ok
					? `${sk.coinCost}`
					: `L${sk.minLevel}`;
		}
	}
}
