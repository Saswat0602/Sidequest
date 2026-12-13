<script lang="ts">
	import type { GameControlBinding } from '#lib/platform/engine/types.js';

	interface Props {
		bindings: readonly GameControlBinding[];
		compact?: boolean;
	}

	let { bindings, compact = false }: Props = $props();
</script>

<ul class={`flex flex-wrap gap-2 ${compact ? 'text-[11px]' : 'text-xs'}`} aria-label="Controls">
	{#each bindings as binding (binding.action)}
		<li
			class="inline-flex items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-2.5 py-1 text-(--ka-ink)"
		>
			<span class="inline-flex items-center gap-1">
				{#each binding.keys as key, idx (key + idx)}
					<kbd
						class="rounded border border-(--ka-border-strong) bg-(--ka-surface) px-1.5 py-0.5 font-mono text-[10px] font-bold text-(--ka-ink) shadow-[0_1px_0_var(--ka-border)]"
					>
						{key}
					</kbd>
				{/each}
			</span>
			<span class="text-(--ka-ink-secondary)">{binding.action}</span>
		</li>
	{/each}
</ul>
