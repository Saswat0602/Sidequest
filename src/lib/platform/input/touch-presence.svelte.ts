export const touchPointerState = $state({
	detected: false
});

let refCount = 0;

function onGlobalPointerDown(event: PointerEvent): void {
	if (event.pointerType === 'touch') {
		touchPointerState.detected = true;
	}
}

/**
 * Listens for real `pointerType === 'touch'` pointerdown events on the active window.
 * Never infers touch usage from `(pointer: coarse)`, `ontouchstart`, or `maxTouchPoints`.
 */
export function observeTouchPointerPresence(targetWindow: Window = window): () => void {
	if (typeof targetWindow === 'undefined') {
		return () => {};
	}
	if (refCount === 0) {
		targetWindow.addEventListener('pointerdown', onGlobalPointerDown, {
			passive: true,
			capture: true
		});
	}
	refCount += 1;
	let disposed = false;
	return () => {
		if (disposed) return;
		disposed = true;
		refCount = Math.max(0, refCount - 1);
		if (refCount === 0) {
			targetWindow.removeEventListener('pointerdown', onGlobalPointerDown, true);
		}
	};
}
