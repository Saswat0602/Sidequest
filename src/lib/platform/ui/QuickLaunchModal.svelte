<script lang="ts">
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import { matchesGameSearch } from '#lib/platform/hub/hub-model.js';
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';

	interface Props {
		open: boolean;
		games: readonly GameManifest[];
		onClose: () => void;
		onSelectGame: (game: GameManifest) => void;
	}

	let { open, games, onClose, onSelectGame }: Props = $props();

	let query = $state('');
	let activeIndex = $state(0);
	let inputEl = $state<HTMLInputElement | null>(null);

	const matches = $derived(games.filter((g) => matchesGameSearch(g, query)));

	$effect(() => {
		if (open) {
			query = '';
			activeIndex = 0;
			queueMicrotask(() => inputEl?.focus());
		}
	});

	$effect(() => {
		if (activeIndex >= matches.length) {
			activeIndex = Math.max(0, matches.length - 1);
		}
	});

	function handleInputKeydown(event: KeyboardEvent): void {
		if (matches.length === 0) return;
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			activeIndex = (activeIndex + 1) % matches.length;
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			activeIndex = (activeIndex - 1 + matches.length) % matches.length;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const picked = matches[activeIndex];
			if (picked) onSelectGame(picked);
		}
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-start justify-center bg-(--ka-hud-scrim) px-4 pt-20"
		role="presentation"
		onclick={(e) => {
			if (e.target === e.currentTarget) onClose();
		}}
	>
		<div
			use:trapFocus={{ onEscape: onClose }}
			role="dialog"
			aria-modal="true"
			aria-label="Quick launch games"
			data-testid="quick-launch-modal"
			class="w-full max-w-lg overflow-hidden rounded-xl border border-(--ka-border-strong) bg-(--ka-surface) text-(--ka-ink) shadow-2xl"
		>
			<div class="flex items-center gap-3 border-b border-(--ka-border) px-4 py-3">
				<svg
					viewBox="0 0 20 20"
					class="h-4 w-4 shrink-0 text-(--ka-ink-muted)"
					fill="none"
					aria-hidden="true"
				>
					<circle cx="9" cy="9" r="5.8" stroke="currentColor" stroke-width="1.6" />
					<path
						d="m13.5 13.5 3.2 3.2"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
					/>
				</svg>
				<input
					bind:this={inputEl}
					type="search"
					bind:value={query}
					onkeydown={handleInputKeydown}
					placeholder="Search games by title, genre, 2-player, touch..."
					aria-label="Search games"
					data-testid="quick-launch-input"
					class="w-full bg-transparent text-sm text-(--ka-ink) placeholder:text-(--ka-ink-muted) focus:outline-none"
				/>
				<button
					type="button"
					onclick={onClose}
					aria-label="Close quick launch"
					class="cursor-pointer rounded border border-(--ka-border) px-1.5 py-0.5 font-mono text-[10px] text-(--ka-ink-muted) transition-colors hover:border-(--ka-border-strong) hover:text-(--ka-ink)"
				>
					ESC
				</button>
			</div>

			<div class="max-h-80 overflow-y-auto p-1.5" role="listbox" aria-label="Matching games">
				{#if matches.length === 0}
					<div class="px-4 py-8 text-center text-xs text-(--ka-ink-muted)" role="status">
						No games found for "{query}".
					</div>
				{:else}
					{#each matches as game, index (game.slug)}
						{@const isSelected = index === activeIndex}
						<button
							type="button"
							role="option"
							aria-selected={isSelected}
							onmouseenter={() => (activeIndex = index)}
							onclick={() => onSelectGame(game)}
							class={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
								isSelected ? 'bg-(--ka-subtle)' : 'hover:bg-(--ka-subtle)/70'
							}`}
						>
							<div class="flex min-w-0 items-center gap-3">
								<span
									class="h-7 w-1 shrink-0 rounded-full"
									style={`background-color: ${game.theme.accent};`}
									aria-hidden="true"
								></span>
								<div class="min-w-0">
									<p class="truncate text-sm font-semibold text-(--ka-ink)">{game.title}</p>
									<p
										class="truncate font-mono text-[10px] tracking-wide text-(--ka-ink-muted) uppercase"
									>
										{game.genre}
									</p>
								</div>
							</div>
							<span class="shrink-0 font-mono text-[11px] text-(--ka-ink-secondary)">Launch</span>
						</button>
					{/each}
				{/if}
			</div>

			<div
				class="flex items-center justify-between border-t border-(--ka-border) px-4 py-2 font-mono text-[10px] text-(--ka-ink-muted)"
			>
				<span>↑ ↓ navigate · Enter launch</span>
				<span>{matches.length} {matches.length === 1 ? 'game' : 'games'}</span>
			</div>
		</div>
	</div>
{/if}
