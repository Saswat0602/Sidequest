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
	private readonly roleTagEl: HTMLSpanElement;
	private readonly nameEl: HTMLHeadingElement;
	private readonly descEl: HTMLParagraphElement;
	private readonly imgEl: HTMLImageElement;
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
		this.root = el('div', 'flex h-full flex-col justify-between gap-4');

		// Dark matte holographic viewport inset so white/silver hulls stay crisp in Day & Night mode
		const stage = el(
			'div',
			'relative flex flex-col items-center gap-3 border border-(--ka-border) bg-[#121211] p-4 text-white'
		);
		this.stageAccent = el('div', 'absolute inset-x-0 top-0 h-0.5');
		const tagRow = el('div', 'flex w-full items-center justify-between gap-2 text-[10px]');
		this.classTagEl = el('span', 'font-mono font-semibold tracking-wider uppercase', 'MK-I');
		this.roleTagEl = el('span', 'tracking-wider text-[#b5b5ae] uppercase', '');
		tagRow.append(this.classTagEl, this.roleTagEl);

		const shipFrame = el('div', 'flex h-36 w-36 items-center justify-center sm:h-40 sm:w-40');
		this.imgEl = document.createElement('img');
		this.imgEl.alt = 'Selected starfighter showcase';
		this.imgEl.className = 'h-32 w-32 object-contain sm:h-36 sm:w-36';
		shipFrame.append(this.imgEl);

		const titleWrap = el('div', 'w-full space-y-1 text-center');
		this.nameEl = el('h3', 'text-lg font-semibold tracking-tight text-white', '');
		this.descEl = el('p', 'mx-auto max-w-md text-xs leading-relaxed text-[#b5b5ae]', '');
		titleWrap.append(this.nameEl, this.descEl);

		stage.append(this.stageAccent, tagRow, shipFrame, titleWrap);

		// Livery Swatches directly below showcase stage
		const skinWrap = el('div', 'space-y-1.5 border-b border-(--ka-border) pb-3');
		skinWrap.append(
			el(
				'h4',
				'text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase',
				'Hull Livery'
			)
		);
		const skinRow = el('div', 'flex flex-wrap gap-1.5');
		for (const skinId of SHIP_SKIN_ORDER) {
			const spec = SHIP_SKINS[skinId];
			const btn = el(
				'button',
				'flex items-center gap-1.5 border border-(--ka-border) bg-(--ka-canvas) px-2.5 py-1 text-[11px] font-medium text-(--ka-ink) transition hover:border-(--ka-border-strong) disabled:cursor-not-allowed disabled:opacity-45'
			);
			btn.type = 'button';
			btn.dataset.testid = `nebula-skin-${skinId}`;
			const swatch = el('span', 'h-2.5 w-2.5 shrink-0 border border-(--ka-border)');
			swatch.style.backgroundColor = spec.accent;
			const metaEl = el('span', 'font-mono text-[10px] text-(--ka-ink-muted)', '');
			btn.append(swatch, el('span', 'font-semibold', spec.name), metaEl);
			btn.addEventListener('click', () => {
				if (btn.dataset.locked === 'true') callbacks.onPurchaseSkin(skinId);
				else callbacks.onSelectSkin(skinId);
				btn.blur();
			});
			this.skinSwatches.push({ id: skinId, btn, metaEl });
			skinRow.append(btn);
		}
		skinWrap.append(skinRow);

		// 5 Telemetry Stat Comparison Bars vs Bay 1
		const statsSection = el('div', 'space-y-2');
		statsSection.append(
			el(
				'h4',
				'text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase',
				'Telemetry vs Bay 1'
			)
		);
		const makeBar = (label: string): StatBarRefs => {
			const row = el('div', 'grid grid-cols-3 items-center gap-2 text-[11px]');
			row.append(el('span', 'truncate text-(--ka-ink-secondary)', label));
			const track = el('div', 'h-1.5 w-full overflow-hidden bg-(--ka-subtle)');
			const fill = el('div', 'h-full');
			track.append(fill);
			const right = el('div', 'flex items-center justify-end gap-1 font-mono text-[10px]');
			const valEl = el('span', 'font-semibold text-(--ka-ink)', '');
			const deltaEl = el('span', 'text-(--ka-ink-muted)', '');
			right.append(valEl, deltaEl);
			row.append(track, right);
			statsSection.append(row);
			return { fill, valEl, deltaEl };
		};
		this.bars = {
			hull: makeBar('Hull Integrity'),
			shield: makeBar('Shield Matrix'),
			agility: makeBar('Agility / Dash'),
			firepower: makeBar('Firepower'),
			utility: makeBar('Pierce / Dodge')
		};

		// Weapon / Passive / Ultimate Readout
		const specRow = el(
			'div',
			'grid grid-cols-1 gap-2 border-t border-(--ka-border) pt-3 text-[11px] sm:grid-cols-3'
		);
		const mkMeta = (label: string) => {
			const box = el('div', 'space-y-0.5');
			const val = el('span', 'block font-medium text-(--ka-ink)', '');
			box.append(
				el(
					'span',
					'text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase',
					label
				),
				val
			);
			specRow.append(box);
			return val;
		};
		this.primaryEl = mkMeta('Primary Pattern');
		this.passiveEl = mkMeta('Ship Passive');
		this.ultEl = mkMeta('Active Ultimate [X]');

		this.root.append(stage, skinWrap, statsSection, specRow);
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
		ref.deltaEl.style.color = deltaText === '' ? '' : positive ? '#62b38a' : '#d66970';
	}

	sync(shipId: FleetShipId, econ: NebulaEconomySnapshot, purchasePending: boolean): void {
		const spec = FLEET_SHIPS[shipId];
		const baseShip = FLEET_SHIPS[econ.loadout[0] ?? 'mk1_viper'];
		const imgKey = `${shipId}|${econ.selectedSkinId}`;
		if (imgKey !== this.lastImgKey) {
			this.lastImgKey = imgKey;
			this.imgEl.src = createSpriteDataUri(spec.sprite, econ.selectedSkinId);
			this.imgEl.alt = spec.name;
		}
		this.stageAccent.style.backgroundColor = spec.accent;
		this.classTagEl.textContent = spec.name.split(' ')[0] ?? spec.shortName;
		this.classTagEl.style.color = spec.accent;
		this.roleTagEl.textContent = spec.role;
		this.nameEl.textContent = spec.name;
		this.descEl.textContent = spec.desc;

		this.paintBar(
			this.bars.hull,
			(spec.hullBase / 240) * 100,
			String(spec.hullBase),
			formatDelta(spec.hullBase - baseShip.hullBase),
			spec.hullBase >= baseShip.hullBase,
			'#62b38a'
		);
		this.paintBar(
			this.bars.shield,
			(spec.shieldBase / 145) * 100,
			String(spec.shieldBase),
			formatDelta(spec.shieldBase - baseShip.shieldBase),
			spec.shieldBase >= baseShip.shieldBase,
			'#7caae0'
		);
		this.paintBar(
			this.bars.agility,
			(spec.speedMult / 1.25) * 100,
			`${spec.speedMult.toFixed(2)}×`,
			formatDelta((spec.speedMult - baseShip.speedMult) * 100, '%'),
			spec.speedMult >= baseShip.speedMult,
			'#68c3c9'
		);
		const dpsScore = spec.damageMult * spec.fireRateMult;
		const baseDps = baseShip.damageMult * baseShip.fireRateMult;
		this.paintBar(
			this.bars.firepower,
			(dpsScore / 1.7) * 100,
			`${dpsScore.toFixed(2)}×`,
			formatDelta((dpsScore - baseDps) * 100, '%'),
			dpsScore >= baseDps,
			'#d49a4c'
		);
		const utilPct = spec.innatePierce * 28 + spec.phaseDodge * 140 + spec.permanentDrones * 20;
		const utilText =
			spec.phaseDodge > 0
				? `+${spec.innatePierce}P · ${Math.round(spec.phaseDodge * 100)}%`
				: `+${spec.innatePierce}P · ${spec.permanentDrones}D`;
		this.paintBar(this.bars.utility, Math.max(12, utilPct), utilText, '', true, spec.accent);

		this.primaryEl.textContent = spec.pattern.toUpperCase();
		this.passiveEl.textContent = spec.passiveLabel;
		this.ultEl.textContent = `${spec.ultimateName} (${spec.ultimateCooldown}s)`;

		for (const ref of this.skinSwatches) {
			const sk = SHIP_SKINS[ref.id];
			const unlocked = econ.unlockedSkins.includes(ref.id);
			const selected = unlocked && ref.id === econ.selectedSkinId;
			const check = canUnlockItem({
				requirement: { minLevel: sk.minLevel, coinCost: sk.coinCost },
				wallet: econ.wallet,
				alreadyUnlocked: unlocked
			});
			ref.btn.dataset.locked = unlocked ? 'false' : 'true';
			ref.btn.dataset.selected = selected ? 'true' : 'false';
			ref.btn.style.borderColor = selected ? sk.accent : '';
			ref.btn.disabled = !unlocked && (purchasePending || !check.ok);
			ref.metaEl.textContent = unlocked
				? selected
					? 'Active'
					: ''
				: check.ok
					? `${sk.coinCost} SHD`
					: `Lv.${sk.minLevel} · ${sk.coinCost}`;
		}
	}
}
