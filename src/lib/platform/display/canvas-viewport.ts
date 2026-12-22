import {
	guardGameCallback,
	type RuntimeFailureHandler
} from '#lib/platform/engine/runtime-recovery.js';

export interface CanvasViewportOptions {
	readonly logicalWidth: number;
	readonly logicalHeight: number;
	readonly letterbox?: boolean;
	readonly matchCssSize?: boolean;
	readonly maxDpr?: number;
}

export interface CanvasViewportMetrics {
	cssWidth: number;
	cssHeight: number;
	dpr: number;
	scaleX: number;
	scaleY: number;
	offsetX: number;
	offsetY: number;
}

/**
 * Resolves the DPR ceiling for desktop (<= 2) vs mobile viewports (<= 1.5).
 * Treats coarse primary pointers and compact short-edge viewports (both portrait
 * 390x844 and landscape 844x390 mobile layouts) as mobile resolution budgets.
 */
export function resolveMaxCanvasDpr(explicitMaxDpr?: number): number {
	if (explicitMaxDpr !== undefined) return explicitMaxDpr;
	if (typeof window === 'undefined') return 2;
	const isCoarse =
		typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
	const shortEdge = Math.min(window.innerWidth || 1280, window.innerHeight || 720);
	return isCoarse || shortEdge <= 600 ? 1.5 : 2;
}

/**
 * Returns the clamped devicePixelRatio for active rendering (<= 1.5 mobile, <= 2 desktop).
 */
export function getCappedDevicePixelRatio(explicitMaxDpr?: number): number {
	if (typeof window === 'undefined') return 1;
	const raw = window.devicePixelRatio || 1;
	const safeRaw = Math.max(1, Number.isFinite(raw) ? raw : 1);
	return Math.min(safeRaw, resolveMaxCanvasDpr(explicitMaxDpr));
}

/**
 * Computes HiDPI transform metrics for a logical 2D canvas without distorting hitboxes.
 * When `letterbox` is true, aspect ratio is preserved cleanly inside the CSS box.
 */
export function computeCanvasViewport(
	cssWidth: number,
	cssHeight: number,
	options: CanvasViewportOptions,
	rawDpr = 1
): CanvasViewportMetrics {
	const safeW = Math.max(1, cssWidth);
	const safeH = Math.max(1, cssHeight);
	const maxDpr = resolveMaxCanvasDpr(options.maxDpr);
	const dpr = Math.min(Math.max(1, Number.isFinite(rawDpr) ? rawDpr : 1), maxDpr);

	if (options.matchCssSize) {
		return {
			cssWidth: safeW,
			cssHeight: safeH,
			dpr,
			scaleX: 1,
			scaleY: 1,
			offsetX: 0,
			offsetY: 0
		};
	}

	if (options.letterbox === false) {
		return {
			cssWidth: safeW,
			cssHeight: safeH,
			dpr,
			scaleX: safeW / options.logicalWidth,
			scaleY: safeH / options.logicalHeight,
			offsetX: 0,
			offsetY: 0
		};
	}

	const scale = Math.min(safeW / options.logicalWidth, safeH / options.logicalHeight);
	const drawW = options.logicalWidth * scale;
	const drawH = options.logicalHeight * scale;
	return {
		cssWidth: safeW,
		cssHeight: safeH,
		dpr,
		scaleX: scale,
		scaleY: scale,
		offsetX: (safeW - drawW) * 0.5,
		offsetY: (safeH - drawH) * 0.5
	};
}

/** Applies HiDPI scaling + optional shake offset before drawing logical canvas frames. */
export function beginViewportFrame(
	ctx: CanvasRenderingContext2D,
	metrics: CanvasViewportMetrics,
	shakeX = 0,
	shakeY = 0
): void {
	ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
	ctx.clearRect(0, 0, metrics.cssWidth, metrics.cssHeight);
	ctx.setTransform(
		metrics.scaleX * metrics.dpr,
		0,
		0,
		metrics.scaleY * metrics.dpr,
		(metrics.offsetX + shakeX) * metrics.dpr,
		(metrics.offsetY + shakeY) * metrics.dpr
	);
}

/** Converts client pointer coordinates into logical canvas space, clamping outside letterbox bars. */
export function mapClientToLogical(
	clientX: number,
	clientY: number,
	bounds: DOMRect,
	metrics: CanvasViewportMetrics,
	options: CanvasViewportOptions
): { x: number; y: number } {
	const localX = clientX - bounds.left - metrics.offsetX;
	const localY = clientY - bounds.top - metrics.offsetY;
	const x = metrics.scaleX > 0 ? localX / metrics.scaleX : 0;
	const y = metrics.scaleY > 0 ? localY / metrics.scaleY : 0;
	return {
		x: x < 0 ? 0 : x > options.logicalWidth ? options.logicalWidth : x,
		y: y < 0 ? 0 : y > options.logicalHeight ? options.logicalHeight : y
	};
}

/**
 * Observes a 2D canvas element via ResizeObserver, resizing its backing store to capped devicePixelRatio.
 * Returns updated metrics synchronously via the shared handle and calls `dispose` on cleanup.
 */
export function observeCanvasViewport(
	canvas: HTMLCanvasElement,
	ctx: CanvasRenderingContext2D,
	options: CanvasViewportOptions,
	onResize?: (metrics: CanvasViewportMetrics) => void,
	onRuntimeError?: RuntimeFailureHandler
): {
	readonly metrics: CanvasViewportMetrics;
	readonly refresh: () => void;
	readonly dispose: () => void;
} {
	let current = computeCanvasViewport(
		canvas.clientWidth || options.logicalWidth,
		canvas.clientHeight || options.logicalHeight,
		options,
		typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
	);

	const applySize = (width: number, height: number): void => {
		const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
		current = computeCanvasViewport(width, height, options, dpr);
		canvas.width = Math.max(1, Math.round(current.cssWidth * current.dpr));
		canvas.height = Math.max(1, Math.round(current.cssHeight * current.dpr));
		beginViewportFrame(ctx, current);
		onResize?.(current);
	};

	if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
		applySize(canvas.clientWidth, canvas.clientHeight);
	}
	let observer: ResizeObserver | null = null;
	if (typeof ResizeObserver !== 'undefined') {
		observer = new ResizeObserver(
			guardGameCallback((entries: ResizeObserverEntry[]) => {
				const rect = entries[0]?.contentRect;
				if (rect && rect.width > 0 && rect.height > 0) {
					applySize(rect.width, rect.height);
				}
			}, onRuntimeError)
		);
		observer.observe(canvas);
	}

	const onWindowResize = guardGameCallback<Event | undefined>((): void => {
		applySize(
			canvas.clientWidth || options.logicalWidth,
			canvas.clientHeight || options.logicalHeight
		);
	}, onRuntimeError);
	if (typeof window !== 'undefined') {
		window.addEventListener('resize', onWindowResize, { passive: true });
		window.addEventListener('orientationchange', onWindowResize, { passive: true });
	}
	return {
		get metrics() {
			return current;
		},
		refresh: () => onWindowResize(undefined),
		dispose: () => {
			observer?.disconnect();
			observer = null;
			if (typeof window !== 'undefined') {
				window.removeEventListener('resize', onWindowResize);
				window.removeEventListener('orientationchange', onWindowResize);
			}
		}
	};
}
