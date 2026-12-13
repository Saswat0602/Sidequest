<script lang="ts">
	interface Props {
		initError: string | null;
		contextLost: boolean;
	}

	let { initError, contextLost }: Props = $props();
</script>

{#if initError}
	<div
		role="alert"
		class="absolute inset-0 flex items-center justify-center bg-[#141413]/92 p-6 text-center text-[#f4f4f1]"
	>
		<div class="max-w-md rounded-xl border border-[#b92b27]/45 bg-[#1c1c1a] p-6 shadow-2xl">
			<h2 class="text-lg font-semibold text-[#e05a55]">WebGL Unavailable</h2>
			<p class="mt-2 text-sm text-[#d6d6d0]">{initError}</p>
		</div>
	</div>
{:else if contextLost}
	<div
		role="status"
		data-testid="webgl-context-lost-banner"
		class="absolute inset-0 z-30 flex items-center justify-center bg-[#141413]/88 p-6 text-center text-[#f4f4f1]"
	>
		<div class="max-w-md rounded-xl border border-[#2c2c28] bg-[#1c1c1a] p-6 shadow-2xl">
			<h2 class="text-base font-semibold text-[#f4f4f1]">Restoring 3D Graphics</h2>
			<p class="mt-2 text-sm text-[#b5b5ae]">
				Graphics context was interrupted by the browser. Waiting for automatic recovery...
			</p>
		</div>
	</div>
{/if}
