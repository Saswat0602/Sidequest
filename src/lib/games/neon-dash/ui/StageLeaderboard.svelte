<script lang="ts">
	import { fetchUnifiedGameLeaderboard } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameScoreRow } from '#lib/platform/leaderboard/types.js';
	import { stages, type StageId } from '../game/stages.js';

	let { refreshNonce }: { refreshNonce: number } = $props();
	let stage = $state<StageId>(stages[0].id);
	let rows = $state<GameScoreRow[]>([]);
	let online = $state(false);
	let loading = $state(true);

	$effect(() => {
		void refreshNonce;
		const board = stage;
		let active = true;
		loading = true;
		void fetchUnifiedGameLeaderboard('neon-dash', board).then((result) => {
			if (!active) return;
			rows = result.entries;
			online = result.online;
			loading = false;
		});
		return () => {
			active = false;
		};
	});
</script>

<div class="flex flex-wrap gap-2 border-b border-(--ka-border) px-4 py-2.5">
	{#each stages as item (item.id)}
		<button
			type="button"
			aria-pressed={stage === item.id}
			class="rounded-md border border-(--ka-border) px-3 py-1.5 text-xs font-semibold aria-pressed:border-[#3f4b75] aria-pressed:bg-[#3f4b75] aria-pressed:text-white"
			onclick={() => (stage = item.id)}
		>
			{item.name}
		</button>
	{/each}
</div>
{#if loading || !online || rows.length === 0}
	<p class="px-5 py-8 text-center text-xs text-(--ka-ink-muted)" role="status">
		{loading
			? 'Loading stage records…'
			: !online
				? 'Stage rankings are unavailable offline.'
				: 'No records for this stage yet.'}
	</p>
{:else}
	<table class="w-full text-left text-xs" aria-label="Stage completion rankings">
		<thead class="border-b border-(--ka-border) bg-(--ka-subtle)">
			<tr>
				<th class="px-4 py-2.5">Rank</th><th class="px-4 py-2.5">Player</th><th
					class="px-4 py-2.5 text-right"
				>
					Best completion
				</th>
			</tr>
		</thead>
		<tbody class="divide-y divide-(--ka-border)">
			{#each rows as row (row.userId)}
				<tr>
					<td class="px-4 py-2.5">#{row.rank}</td><td class="px-4 py-2.5">
						{row.handle}
						<small class="text-(--ka-ink-secondary)">
							{row.meta?.verifiedVersion === 1 ? 'Replay verified' : 'Summary only'}
						</small>
					</td><td class="px-4 py-2.5 text-right font-semibold tabular-nums">
						{row.formattedValue}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
