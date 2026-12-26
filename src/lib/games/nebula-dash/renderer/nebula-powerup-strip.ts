import { ACTIVE_POWERUP_ORDER, POWERUPS } from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type { ActivePowerupId } from '#lib/games/nebula-dash/game/types.js';
import { createSpriteDataUri } from '#lib/games/nebula-dash/renderer/svg-defs.js';

interface PowerupSlotDom {
	readonly wrap: HTMLDivElement;
	readonly timeEl: HTMLSpanElement;
	readonly fillEl: HTMLDivElement;
	lastTenths: number;
	lastActive: boolean;
}

const SHORT_NAMES: Readonly<Record<ActivePowerupId, string>> = {
	overdrive: 'Overdrive',
	beam: 'Hyper',
	shield: 'Aegis',
	wingmen: 'Wingmen',
	chrono: 'Chrono'
};

export class NebulaPowerupStrip {
	private readonly root: HTMLDivElement;
	private readonly slots: Map<ActivePowerupId, PowerupSlotDom> = new Map();
	private readonly magnetSlot: PowerupSlotDom;
	private anyVisible = false;
	private isSideRail = false;

	constructor(host: HTMLElement) {
		this.root = document.createElement('div');
		this.root.className =
			'pointer-events-none absolute bottom-4 left-3 z-20 hidden flex-wrap items-center gap-1.5';
		this.root.style.maxWidth = 'min(240px, calc(100vw - 160px))';
		this.root.dataset.testid = 'nebula-powerup-strip';

		for (let i = 0; i < ACTIVE_POWERUP_ORDER.length; i += 1) {
			const id = ACTIVE_POWERUP_ORDER[i];
			const spec = POWERUPS[id];
			const wrap = document.createElement('div');
			wrap.className =
				'hidden flex-col gap-0.5 border border-(--ka-border) bg-(--ka-hud-panel)/92 px-2 py-1 text-(--ka-hud-ink)';
			wrap.dataset.testid = `nebula-pu-${id}`;
			wrap.style.borderColor = `${spec.color}88`;

			const row = document.createElement('div');
			row.className = 'flex items-center gap-1.5';
			const img = document.createElement('img');
			img.src = createSpriteDataUri(spec.sprite);
			img.alt = spec.name;
			img.className = 'h-4 w-4 shrink-0 object-contain';
			const nameEl = document.createElement('span');
			nameEl.className = 'text-[10px] font-semibold tracking-wide uppercase';
			nameEl.textContent = SHORT_NAMES[id];
			const timeEl = document.createElement('span');
			timeEl.className = 'font-mono text-[10px] font-semibold';
			timeEl.style.color = spec.color;
			timeEl.textContent = '0.0s';
			row.append(img, nameEl, timeEl);

			const track = document.createElement('div');
			track.className = 'h-1 w-24 overflow-hidden bg-(--ka-subtle)';
			const fillEl = document.createElement('div');
			fillEl.className = 'h-full';
			fillEl.style.backgroundColor = spec.color;
			fillEl.style.width = '100%';
			track.append(fillEl);

			wrap.append(row, track);
			this.root.append(wrap);
			this.slots.set(id, { wrap, timeEl, fillEl, lastTenths: -1, lastActive: false });
		}

		const mWrap = document.createElement('div');
		mWrap.className =
			'hidden flex-col gap-0.5 border border-[#68c3c9]/55 bg-(--ka-hud-panel)/92 px-2 py-1 text-(--ka-hud-ink)';
		mWrap.dataset.testid = 'nebula-pu-magnet';
		const mRow = document.createElement('div');
		mRow.className = 'flex items-center gap-1.5';
		const mImg = document.createElement('img');
		mImg.src = createSpriteDataUri('pu_magnet');
		mImg.alt = 'Loot Magnet';
		mImg.className = 'h-4 w-4 shrink-0 object-contain';
		const mName = document.createElement('span');
		mName.className = 'text-[10px] font-semibold tracking-wide uppercase';
		mName.textContent = 'Magnet';
		const mTime = document.createElement('span');
		mTime.className = 'font-mono text-[10px] font-semibold text-[#68c3c9]';
		mTime.textContent = '0.0s';
		mRow.append(mImg, mName, mTime);
		const mTrack = document.createElement('div');
		mTrack.className = 'h-1 w-24 overflow-hidden bg-(--ka-subtle)';
		const mFill = document.createElement('div');
		mFill.className = 'h-full bg-[#68c3c9]';
		mFill.style.width = '100%';
		mTrack.append(mFill);
		mWrap.append(mRow, mTrack);
		this.root.append(mWrap);
		this.magnetSlot = {
			wrap: mWrap,
			timeEl: mTime,
			fillEl: mFill,
			lastTenths: -1,
			lastActive: false
		};

		host.append(this.root);
	}

	sync(visible: boolean, summary: NebulaRunSummary, useSideRail = false): void {
		if (useSideRail !== this.isSideRail) {
			this.isSideRail = useSideRail;
			this.root.classList.toggle('bottom-4', !useSideRail);
			this.root.classList.toggle('top-22', useSideRail);
			this.root.classList.toggle('flex-col', useSideRail);
			this.root.classList.toggle('items-start', useSideRail);
			this.root.classList.toggle('items-center', !useSideRail);
			this.root.classList.toggle('flex-wrap', !useSideRail);
		}
		const magnetRem = visible ? (summary.lootMagnetTimer ?? 0) : 0;
		const activeCount = visible ? summary.activePowerups.length + (magnetRem > 0 ? 1 : 0) : 0;
		const showRoot = activeCount > 0;
		if (showRoot !== this.anyVisible) {
			this.anyVisible = showRoot;
			this.root.classList.toggle('hidden', !showRoot);
			this.root.classList.toggle('flex', showRoot);
		}
		if (!showRoot) return;

		for (let i = 0; i < ACTIVE_POWERUP_ORDER.length; i += 1) {
			const id = ACTIVE_POWERUP_ORDER[i];
			const dom = this.slots.get(id);
			if (!dom) continue;

			let matchRem = 0;
			let matchDur = 1;
			for (let j = 0; j < summary.activePowerups.length; j += 1) {
				const p = summary.activePowerups[j];
				if (p.id === id) {
					matchRem = p.remaining;
					matchDur = Math.max(0.1, p.duration);
					break;
				}
			}

			const active = matchRem > 0;
			if (active !== dom.lastActive) {
				dom.lastActive = active;
				dom.wrap.classList.toggle('hidden', !active);
				dom.wrap.classList.toggle('flex', active);
			}
			if (!active) {
				dom.lastTenths = -1;
				continue;
			}
			const tenths = Math.ceil(matchRem * 10);
			if (tenths !== dom.lastTenths) {
				dom.lastTenths = tenths;
				dom.timeEl.textContent = `${(tenths / 10).toFixed(1)}s`;
				const pct = Math.max(0, Math.min(100, (matchRem / matchDur) * 100));
				dom.fillEl.style.width = `${pct.toFixed(1)}%`;
				dom.wrap.style.opacity = matchRem < 2.0 && tenths % 4 < 2 ? '0.68' : '1';
			}
		}

		const mActive = magnetRem > 0;
		if (mActive !== this.magnetSlot.lastActive) {
			this.magnetSlot.lastActive = mActive;
			this.magnetSlot.wrap.classList.toggle('hidden', !mActive);
			this.magnetSlot.wrap.classList.toggle('flex', mActive);
		}
		if (!mActive) {
			this.magnetSlot.lastTenths = -1;
			return;
		}
		const mTenths = Math.ceil(magnetRem * 10);
		if (mTenths !== this.magnetSlot.lastTenths) {
			this.magnetSlot.lastTenths = mTenths;
			this.magnetSlot.timeEl.textContent = `${(mTenths / 10).toFixed(1)}s`;
			const pct = Math.max(0, Math.min(100, (magnetRem / 10) * 100));
			this.magnetSlot.fillEl.style.width = `${pct.toFixed(1)}%`;
			this.magnetSlot.wrap.style.opacity = magnetRem < 2.0 && mTenths % 4 < 2 ? '0.68' : '1';
		}
	}

	destroy(): void {
		this.root.remove();
	}
}
