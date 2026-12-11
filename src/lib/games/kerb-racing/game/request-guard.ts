/**
 * Generation-scoped guard for async client requests (run tokens, ghost hydration)
 * so out-of-order responses never apply to a newer session, track, mode, or signed-in account.
 */
export class AsyncRequestGuard<TContext extends string> {
	private generation = 0;

	invalidate(): number {
		this.generation += 1;
		return this.generation;
	}

	begin(context: TContext): { readonly generation: number; readonly context: TContext } {
		return {
			generation: this.invalidate(),
			context
		};
	}

	isCurrent(
		ticket: { readonly generation: number; readonly context: TContext },
		currentContext: TContext
	): boolean {
		return ticket.generation === this.generation && ticket.context === currentContext;
	}
}
