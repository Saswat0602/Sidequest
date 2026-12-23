<script lang="ts">
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';

	interface Props {
		open: boolean;
		handle: string;
		loading?: boolean;
		onCancel: () => void;
		onConfirm: () => Promise<boolean>;
	}

	let { open, handle, loading = false, onCancel, onConfirm }: Props = $props();
	let failed = $state(false);
	$effect(() => {
		if (!open) failed = false;
	});
	async function confirm() {
		failed = false;
		failed = !(await onConfirm());
	}
</script>

{#if open}
	<div
		use:trapFocus={{
			onEscape: () => {
				if (!loading) onCancel();
			}
		}}
		tabindex="-1"
		role="dialog"
		aria-modal="true"
		aria-labelledby="signout-modal-title"
		data-testid="signout-modal"
		class="fixed inset-0 z-50 flex items-center justify-center bg-(--ka-hud-scrim) p-4 backdrop-blur-sm"
	>
		<button
			type="button"
			aria-label="Close sign out confirmation"
			tabindex="-1"
			onclick={() => {
				if (!loading) onCancel();
			}}
			class="fixed inset-0 cursor-default bg-transparent"
		></button>
		<div
			class="relative z-10 w-full max-w-sm rounded-xl border border-(--ka-border) bg-(--ka-surface) p-6 text-(--ka-ink) shadow-2xl"
		>
			<p class="text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase">
				Account
			</p>
			<h2 id="signout-modal-title" class="mt-1 text-lg font-bold text-(--ka-ink)">
				Sign out of @{handle}?
			</h2>
			<p class="mt-2 text-xs leading-relaxed text-(--ka-ink-secondary)">
				Your cloud progress remains saved to your account. Active session data in this tab will be
				cleared.
			</p>

			{#if failed}<p role="alert" class="mt-2 text-sm text-(--ka-ink)">
					Sign out failed. Please try again.
				</p>{/if}
			<div class="mt-5 flex items-center justify-end gap-2.5">
				<button
					type="button"
					data-testid="signout-cancel-btn"
					disabled={loading}
					onclick={onCancel}
					class="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong) disabled:opacity-50"
				>
					Cancel
				</button>
				<button
					type="button"
					data-testid="signout-confirm-btn"
					disabled={loading}
					onclick={confirm}
					class="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg bg-[#b92b27] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9f221f] disabled:opacity-50"
				>
					{loading ? 'Signing out...' : 'Sign Out'}
				</button>
			</div>
		</div>
	</div>
{/if}
