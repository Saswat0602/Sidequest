import {
	DIFFICULTIES,
	MODULES,
	MODULE_ORDER,
	SHOP_UPGRADES,
	SHOP_UPGRADE_ORDER
} from '#lib/games/nebula-dash/game/catalog.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type { PlayerState } from '#lib/games/nebula-dash/game/types.js';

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

export interface NebulaPauseCallbacks {
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onMainMenu: () => void;
}

export class NebulaPauseModal {
	readonly overlay: HTMLDivElement;
	private readonly metaEl: HTMLParagraphElement;
	private readonly loadoutEl: HTMLDivElement;

	constructor(host: HTMLElement, callbacks: NebulaPauseCallbacks) {
		this.overlay = el(
			'div',
			'absolute inset-0 z-30 hidden items-center justify-center bg-black/58 p-4 backdrop-blur-xs'
		);
		this.overlay.dataset.testid = 'nebula-pause-overlay';

		const card = el(
			'div',
			'flex w-full max-w-sm flex-col gap-3 border border-(--ka-border) bg-(--ka-surface) p-6 text-center text-(--ka-ink)'
		);
		card.append(
			el(
				'p',
				'text-[11px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase',
				'Suspended'
			),
			el('h2', 'text-xl font-semibold', 'Flight Paused')
		);

		this.metaEl = el('p', 'font-mono text-[11px] text-(--ka-ink-secondary)', '');
		this.loadoutEl = el(
			'div',
			'flex flex-wrap justify-center gap-1 border-y border-(--ka-border) py-2.5 empty:hidden'
		);
		this.loadoutEl.dataset.testid = 'nebula-pause-loadout';
		card.append(this.metaEl, this.loadoutEl);

		const resumeBtn = el(
			'button',
			'mt-2 border border-[#136f75] bg-[#136f75] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0f595e]',
			'Resume'
		);
		resumeBtn.dataset.testid = 'nebula-resume-btn';
		resumeBtn.addEventListener('click', () => {
			callbacks.onResume();
			resumeBtn.blur();
		});

		const restartBtn = el(
			'button',
			'border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-sm font-medium hover:border-(--ka-border-strong)',
			'Restart Sortie'
		);
		restartBtn.addEventListener('click', () => {
			callbacks.onRestart();
			restartBtn.blur();
		});

		const menuBtn = el(
			'button',
			'border border-(--ka-border) bg-(--ka-canvas) px-4 py-2 text-sm font-medium text-(--ka-ink-secondary) hover:text-(--ka-ink)',
			'Main Menu'
		);
		menuBtn.addEventListener('click', () => {
			callbacks.onMainMenu();
			menuBtn.blur();
		});

		card.append(resumeBtn, restartBtn, menuBtn);
		this.overlay.append(card);
		host.append(this.overlay);
	}

	sync(isPaused: boolean, summary: NebulaRunSummary, player: PlayerState): void {
		this.overlay.classList.toggle('hidden', !isPaused);
		this.overlay.classList.toggle('flex', isPaused);
		if (!isPaused) return;

		const modeTag = summary.bossRush
			? 'Boss Rush'
			: summary.dailyMode
				? 'Daily Op'
				: DIFFICULTIES[summary.difficulty].label;
		this.metaEl.textContent = summary.bossRush
			? `${modeTag} · Encounter ${summary.sectorNum}/3`
			: `${modeTag} · Sector ${summary.sectorNum} · W${summary.waveNum}/${summary.waveTotal}`;
		this.loadoutEl.replaceChildren();
		for (let i = 0; i < MODULE_ORDER.length; i += 1) {
			const id = MODULE_ORDER[i];
			const r = player.modules[id];
			if (r <= 0) continue;
			this.loadoutEl.append(
				el(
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
			this.loadoutEl.append(
				el(
					'span',
					'border border-(--ka-border) bg-(--ka-canvas) px-2 py-0.5 text-[10px] font-medium text-(--ka-ink-secondary)',
					`${SHOP_UPGRADES[id].name} L${lvl}`
				)
			);
		}
	}

	destroy(): void {
		this.overlay.remove();
	}
}
