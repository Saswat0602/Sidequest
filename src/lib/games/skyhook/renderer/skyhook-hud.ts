import { observeGameTheme } from '#lib/platform/engine/runtime-resources.js';
import {
	getSkyhookCourse,
	SKYHOOK_COURSES,
	type SkyhookCourseId,
	type SkyhookMedal
} from '#lib/games/skyhook/game/courses.js';
import {
	formatSkyhookSplitDelta,
	formatSkyhookTime,
	type SkyhookPhase
} from '#lib/games/skyhook/game/rules.js';
import type { SkyhookSaveData } from '#lib/games/skyhook/progression/types.js';
import { attachPlaySurfaceGuards } from '#lib/platform/input/surface-guards.js';
import { setTextIfChanged } from '#lib/platform/ui/dom-text.js';

export interface SkyhookHudCallbacks {
	readonly onSelectCourse: (courseId: SkyhookCourseId) => void;
	readonly onStartPlay: () => void;
	readonly onResume: () => void;
	readonly onRestart: () => void;
	readonly onBackToMenu: () => void;
	readonly onNextCourse: () => void;
}

export class SkyhookHudOverlay {
	readonly root: HTMLDivElement;
	readonly canvasSlot: HTMLDivElement;
	private readonly topBar: HTMLDivElement;
	private readonly timerEl: HTMLSpanElement;
	private readonly speedEl: HTMLSpanElement;
	private readonly chainEl: HTMLSpanElement;
	private readonly splitDeltaEl: HTMLSpanElement;
	private readonly courseTitleEl: HTMLSpanElement;
	private readonly panelHost: HTMLDivElement;
	private readonly callbacks: SkyhookHudCallbacks;
	private renderedKey = '';
	private splitVisible = false;

	constructor(container: HTMLElement, callbacks: SkyhookHudCallbacks) {
		this.callbacks = callbacks;

		this.root = document.createElement('div');
		this.root.className = 'relative h-full w-full overflow-hidden select-none';
		this.root.setAttribute('data-testid', 'skyhook-arena');

		this.canvasSlot = document.createElement('div');
		this.canvasSlot.className = 'h-full w-full';
		this.canvasSlot.style.touchAction = 'none';

		this.topBar = document.createElement('div');
		this.topBar.setAttribute('data-testid', 'skyhook-hud-bar');
		this.topBar.className =
			'pointer-events-none absolute top-3 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2';

		const leftPill = document.createElement('div');
		leftPill.className =
			'rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-3 py-1.5 text-xs font-semibold text-(--ka-ink) backdrop-blur-sm';
		this.courseTitleEl = document.createElement('span');
		leftPill.appendChild(this.courseTitleEl);

		const statsGroup = document.createElement('div');
		statsGroup.className = 'flex flex-wrap items-center gap-2';

		this.splitDeltaEl = document.createElement('span');
		this.splitDeltaEl.setAttribute('data-testid', 'skyhook-split-delta');
		this.splitDeltaEl.className =
			'hidden rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-2.5 py-1.5 font-mono text-xs font-semibold backdrop-blur-sm';

		const statsPill = document.createElement('div');
		statsPill.className =
			'flex items-center gap-3 rounded-lg border border-(--ka-border) bg-(--ka-surface)/92 px-3 py-1.5 font-mono text-xs text-(--ka-ink) backdrop-blur-sm';
		this.timerEl = document.createElement('span');
		this.timerEl.setAttribute('data-testid', 'skyhook-timer');
		this.speedEl = document.createElement('span');
		this.chainEl = document.createElement('span');
		statsPill.append(this.timerEl, this.speedEl, this.chainEl);
		statsGroup.append(this.splitDeltaEl, statsPill);
		this.topBar.append(leftPill, statsGroup);

		this.panelHost = document.createElement('div');
		this.panelHost.className =
			'pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-4';

		this.root.append(this.canvasSlot, this.topBar, this.panelHost);
		container.replaceChildren(this.root);
	}

	updateStats(courseId: SkyhookCourseId, elapsed: number, speedMps: number, chains: number): void {
		setTextIfChanged(this.courseTitleEl, getSkyhookCourse(courseId).name);
		setTextIfChanged(this.timerEl, formatSkyhookTime(elapsed > 0 ? elapsed : null));
		setTextIfChanged(this.speedEl, `${Math.round(speedMps * 3.6)} km/h`);
		setTextIfChanged(this.chainEl, `Hooks: ${chains}`);
	}

	showSplitDelta(splitIndex: 0 | 1, splitTimeSeconds: number, deltaSeconds: number | null): void {
		const isNight =
			typeof document !== 'undefined' && document.documentElement.dataset.theme === 'night';
		const label =
			deltaSeconds !== null
				? `S${splitIndex + 1} ${formatSkyhookSplitDelta(deltaSeconds)}`
				: `S${splitIndex + 1} ${formatSkyhookTime(splitTimeSeconds)}`;
		setTextIfChanged(this.splitDeltaEl, label);
		if (deltaSeconds === null) {
			this.splitDeltaEl.style.color = '';
			this.splitDeltaEl.style.borderColor = '';
		} else if (deltaSeconds <= 0) {
			this.splitDeltaEl.style.color = isNight ? '#62b38a' : '#1f6e4a';
			this.splitDeltaEl.style.borderColor = isNight ? '#62b38a' : '#1f6e4a';
		} else {
			this.splitDeltaEl.style.color = isNight ? '#db8c5a' : '#a95826';
			this.splitDeltaEl.style.borderColor = isNight ? '#db8c5a' : '#a95826';
		}
		if (!this.splitVisible) {
			this.splitDeltaEl.classList.remove('hidden');
			this.splitVisible = true;
		}
	}

	clearSplitDelta(): void {
		if (!this.splitVisible) return;
		this.splitDeltaEl.classList.add('hidden');
		this.splitVisible = false;
	}

	renderPhase(input: {
		readonly phase: SkyhookPhase;
		readonly save: SkyhookSaveData;
		readonly runTime: number;
		readonly medal: SkyhookMedal;
		readonly isNewBest: boolean;
		readonly hookChains: number;
	}): void {
		const nextKey = `${input.phase}:${input.save.selectedCourseId}:${input.runTime.toFixed(2)}:${input.medal}:${input.save.records[input.save.selectedCourseId].bestTimeSeconds ?? 'none'}`;
		if (this.renderedKey === nextKey && input.phase !== 'menu') return;
		this.renderedKey = nextKey;

		this.panelHost.replaceChildren();
		this.panelHost.classList.toggle('pointer-events-none', input.phase === 'playing');

		if (input.phase === 'playing') return;
		if (input.phase === 'menu') {
			this.panelHost.appendChild(this.buildMenuCard(input.save));
			return;
		}
		if (input.phase === 'paused') {
			this.panelHost.appendChild(this.buildPauseCard());
			return;
		}
		this.panelHost.appendChild(this.buildResultCard(input));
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

	private buildMenuCard(save: SkyhookSaveData): HTMLDivElement {
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'skyhook-menu');
		card.className =
			'pointer-events-auto max-h-[calc(100%-0.5rem)] w-full max-w-2xl overflow-y-auto rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4 text-(--ka-ink) shadow-xl sm:p-5';

		const eyebrow = document.createElement('p');
		eyebrow.className =
			'text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase';
		eyebrow.textContent = 'Rapier2D Pendulum Arcade · Hold Space or Tap to Grapple';

		const heading = document.createElement('h1');
		heading.className = 'mt-1 text-xl font-bold tracking-tight sm:text-2xl';
		heading.textContent = 'Skyhook';

		const grid = document.createElement('div');
		grid.className = 'mt-3 grid grid-cols-1 gap-2 sm:mt-4 sm:grid-cols-2';
		for (const course of SKYHOOK_COURSES) {
			const selected = save.selectedCourseId === course.id;
			const rec = save.records[course.id];
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.setAttribute('data-testid', `skyhook-course-${course.id}`);
			btn.className = selected
				? 'flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border-2 border-[#a95826] bg-(--ka-subtle) px-3 py-2 text-left'
				: 'flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-(--ka-border) bg-(--ka-canvas) px-3 py-2 text-left hover:border-(--ka-border-strong)';
			const metaWrap = document.createElement('span');
			metaWrap.className = 'min-w-0';
			const title = document.createElement('strong');
			title.className = 'block truncate text-sm font-semibold';
			title.textContent = `${course.levelNumber}. ${course.name}`;
			const desc = document.createElement('span');
			desc.className = 'block line-clamp-2 text-xs text-(--ka-ink-secondary)';
			desc.textContent = course.tagline;
			metaWrap.append(title, desc);

			const bestBadge = document.createElement('span');
			bestBadge.className = 'shrink-0 font-mono text-xs text-(--ka-ink-secondary)';
			bestBadge.textContent = rec.bestTimeSeconds
				? formatSkyhookTime(rec.bestTimeSeconds)
				: `Gold ${course.parTimes.gold}s`;
			btn.append(metaWrap, bestBadge);
			btn.addEventListener('click', () => {
				btn.blur();
				this.callbacks.onSelectCourse(course.id);
			});
			grid.appendChild(btn);
		}

		const actions = document.createElement('div');
		actions.className =
			'mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--ka-border) pt-3 sm:mt-4';
		const hint = document.createElement('p');
		hint.className = 'text-xs text-(--ka-ink-secondary)';
		hint.textContent = 'Release at bottom of swing to slingshot forward.';
		actions.append(
			hint,
			this.makeButton('Launch Course', 'skyhook-start-btn', true, this.callbacks.onStartPlay)
		);
		card.append(eyebrow, heading, grid, actions);
		return card;
	}

	private buildPauseCard(): HTMLDivElement {
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'skyhook-pause-modal');
		card.setAttribute('role', 'dialog');
		card.className =
			'pointer-events-auto w-full max-w-sm rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl';
		const h = document.createElement('h2');
		h.className = 'text-lg font-bold';
		h.textContent = 'Paused';
		const row = document.createElement('div');
		row.className = 'mt-4 flex flex-col gap-2';
		row.append(
			this.makeButton('Resume', 'skyhook-resume-btn', true, this.callbacks.onResume),
			this.makeButton(
				'Restart Course',
				'skyhook-pause-restart-btn',
				false,
				this.callbacks.onRestart
			),
			this.makeButton('Course Select', 'skyhook-pause-menu-btn', false, this.callbacks.onBackToMenu)
		);
		card.append(h, row);
		return card;
	}

	private buildResultCard(input: {
		readonly phase: SkyhookPhase;
		readonly save: SkyhookSaveData;
		readonly runTime: number;
		readonly medal: SkyhookMedal;
		readonly isNewBest: boolean;
		readonly hookChains: number;
	}): HTMLDivElement {
		const cleared = input.phase === 'cleared';
		const card = document.createElement('div');
		card.setAttribute('data-testid', 'skyhook-results-modal');
		card.className =
			'pointer-events-auto w-full max-w-sm rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl';
		const h = document.createElement('h2');
		h.className = 'text-lg font-bold';
		h.textContent = cleared ? 'Course Cleared' : 'Off Course';
		const stats = document.createElement('p');
		stats.className = 'mt-2 text-sm text-(--ka-ink-secondary)';
		stats.textContent = cleared
			? `Time ${formatSkyhookTime(input.runTime)} · Medal ${input.medal.toUpperCase()} · ${input.hookChains} hooks${input.isNewBest ? ' (New Best)' : ''}`
			: 'Hold Space or tap to grapple before reaching floor or barrier hazards.';
		const row = document.createElement('div');
		row.className = 'mt-4 flex flex-wrap justify-center gap-2';
		row.append(this.makeButton('Retry', 'skyhook-retry-btn', !cleared, this.callbacks.onRestart));
		const nextAvailable =
			cleared && input.save.selectedCourseId !== SKYHOOK_COURSES[SKYHOOK_COURSES.length - 1].id;
		if (nextAvailable) {
			row.append(
				this.makeButton('Next Course', 'skyhook-next-btn', true, this.callbacks.onNextCourse)
			);
		}
		row.append(
			this.makeButton('Courses', 'skyhook-results-menu-btn', false, this.callbacks.onBackToMenu)
		);
		card.append(h, stats, row);
		return card;
	}

	destroy(): void {
		this.root.remove();
	}

	attachPlayListeners(callbacks: {
		readonly isPlaying: () => boolean;
		readonly setHook: (held: boolean) => void;
		readonly onAutoPause: () => void;
		readonly onThemeToggle: () => void;
	}): () => void {
		const detachGuards = attachPlaySurfaceGuards(this.canvasSlot);
		const onKeyDown = (e: KeyboardEvent): void => {
			if (
				(e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') &&
				callbacks.isPlaying()
			) {
				e.preventDefault();
				callbacks.setHook(true);
			}
		};
		const onKeyUp = (e: KeyboardEvent): void => {
			if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') callbacks.setHook(false);
		};
		const onPointerDown = (): void => {
			if (callbacks.isPlaying()) callbacks.setHook(true);
		};
		const onPointerUp = (): void => callbacks.setHook(false);
		const onVisibility = (): void => {
			if (document.hidden && callbacks.isPlaying()) callbacks.onAutoPause();
		};
		const onBlur = (): void => {
			if (callbacks.isPlaying()) callbacks.onAutoPause();
		};
		const stopThemeObserver = observeGameTheme(() => callbacks.onThemeToggle());

		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		this.canvasSlot.addEventListener('pointerdown', onPointerDown);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
		window.addEventListener('blur', onBlur);
		document.addEventListener('visibilitychange', onVisibility);

		return () => {
			detachGuards();
			stopThemeObserver?.();
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			this.canvasSlot.removeEventListener('pointerdown', onPointerDown);
			window.removeEventListener('pointerup', onPointerUp);
			window.removeEventListener('pointercancel', onPointerUp);
			window.removeEventListener('blur', onBlur);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	}
}
