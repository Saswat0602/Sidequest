/**
 * Attaches non-passive wheel and contextmenu cancellation to an active game play surface
 * so mouse wheels do not scroll the page and long-press/right-click does not open browser menus.
 */
export function attachPlaySurfaceGuards(surface: HTMLElement): () => void {
	const preventDefault = (event: Event): void => {
		event.preventDefault();
	};
	surface.addEventListener('wheel', preventDefault, { passive: false });
	surface.addEventListener('contextmenu', preventDefault, { passive: false });
	return () => {
		surface.removeEventListener('wheel', preventDefault);
		surface.removeEventListener('contextmenu', preventDefault);
	};
}

/**
 * Safely captures pointer events on a play surface or touch control while ignoring
 * synthetic/non-active pointer IDs that throw NotFoundError in automated or edge inputs.
 */
export function trySetPointerCapture(target: Element, pointerId: number): void {
	if (typeof target.setPointerCapture !== 'function') return;
	try {
		target.setPointerCapture(pointerId);
	} catch {
		// Ignore synthetic pointer events without an active hardware pointer
	}
}
