import type { ActionReturn } from 'svelte/action';

export interface FocusTrapOptions {
	readonly onEscape?: () => void;
}

const FOCUSABLE_SELECTOR = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])'
].join(', ');

function listFocusable(container: HTMLElement): HTMLElement[] {
	const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
	return candidates.filter(
		(el) =>
			el.getClientRects().length > 0 &&
			el.getAttribute('aria-hidden') !== 'true' &&
			el.tabIndex >= 0
	);
}

/**
 * Svelte action for accessible modal dialogs (`role="dialog"`):
 * moves initial focus inside the dialog, traps Tab / Shift+Tab focus,
 * optional Escape dismissal, and restores trigger focus on close.
 */
export function trapFocus(
	node: HTMLElement,
	options: FocusTrapOptions = {}
): ActionReturn<FocusTrapOptions> {
	let currentOptions = options;
	const triggerEl =
		typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
			? document.activeElement
			: null;

	const focusInitial = (): void => {
		if (!node.isConnected) return;
		if (node.contains(document.activeElement) && document.activeElement !== node) return;
		const items = listFocusable(node);
		if (items.length > 0) {
			const preferred = items.find((el) => el.hasAttribute('autofocus')) ?? items[0];
			preferred.focus();
		} else if (node.tabIndex >= -1) {
			node.focus();
		}
	};

	const onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' && currentOptions.onEscape) {
			event.preventDefault();
			event.stopPropagation();
			currentOptions.onEscape();
			return;
		}
		if (event.key !== 'Tab') return;

		const items = listFocusable(node);
		if (items.length === 0) {
			event.preventDefault();
			node.focus();
			return;
		}
		const first = items[0];
		const last = items[items.length - 1];
		const active = document.activeElement;
		if (event.shiftKey) {
			if (active === first || !node.contains(active)) {
				event.preventDefault();
				last.focus();
			}
			return;
		}
		if (active === last || !node.contains(active)) {
			event.preventDefault();
			first.focus();
		}
	};

	node.addEventListener('keydown', onKeyDown);
	window.addEventListener('keydown', onKeyDown);
	queueMicrotask(focusInitial);

	return {
		update(nextOptions: FocusTrapOptions = {}) {
			currentOptions = nextOptions;
		},
		destroy() {
			node.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keydown', onKeyDown);
			if (triggerEl && triggerEl.isConnected && triggerEl !== document.body) {
				triggerEl.focus();
			}
		}
	};
}
