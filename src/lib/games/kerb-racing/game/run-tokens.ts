import { AsyncRequestGuard } from '#lib/platform/engine/request-guard.js';

export interface KerbTokenCoordinatorOptions {
	readonly isMounted: () => boolean;
	readonly getContextKey: () => string | null;
	readonly requestToken: (boardKey: string) => Promise<string | null>;
}

/**
 * Coordinates independent signed run tokens for per-lap and race-finish submissions
 * so completing the final lap never clears the token needed synchronously by race-finish.
 */
export class KerbRunTokenCoordinator {
	private lapToken: string | null = null;
	private finishToken: string | null = null;
	private readonly lapGuard = new AsyncRequestGuard<string>();
	private readonly finishGuard = new AsyncRequestGuard<string>();

	constructor(private readonly options: KerbTokenCoordinatorOptions) {}

	private fetchSlot(
		guard: AsyncRequestGuard<string>,
		boardKey: string,
		assign: (token: string | null) => void
	): void {
		const contextKey = this.options.getContextKey();
		const ticket = guard.begin(`${contextKey ?? ''}:${boardKey}`);
		assign(null);
		if (!contextKey) return;
		void this.options.requestToken(boardKey).then((token) => {
			const currentKey = this.options.getContextKey();
			if (
				this.options.isMounted() &&
				currentKey !== null &&
				token &&
				guard.isCurrent(ticket, `${currentKey}:${boardKey}`)
			) {
				assign(token);
			}
		});
	}

	issueForSession(boardKey: string, needsFinishToken: boolean): void {
		this.fetchSlot(this.lapGuard, boardKey, (token) => {
			this.lapToken = token;
		});
		if (needsFinishToken) {
			this.fetchSlot(this.finishGuard, boardKey, (token) => {
				this.finishToken = token;
			});
		} else {
			this.finishGuard.invalidate();
			this.finishToken = null;
		}
	}

	consumeLapToken(boardKey: string, refreshNext: boolean): string | null {
		const token = this.lapToken;
		this.lapToken = null;
		if (refreshNext) {
			this.fetchSlot(this.lapGuard, boardKey, (next) => {
				this.lapToken = next;
			});
		} else {
			this.lapGuard.invalidate();
		}
		return token;
	}

	consumeFinishToken(): string | null {
		const token = this.finishToken;
		this.finishToken = null;
		this.finishGuard.invalidate();
		return token;
	}

	invalidate(): void {
		this.lapGuard.invalidate();
		this.finishGuard.invalidate();
		this.lapToken = null;
		this.finishToken = null;
	}
}
