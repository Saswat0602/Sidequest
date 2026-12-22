<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, type Snippet } from 'svelte';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import type { PublicUser } from '#lib/platform/leaderboard/types.js';
	import AuthModal from '#lib/platform/ui/AuthModal.svelte';

	interface Props {
		game: GameManifest;
		children: Snippet;
	}

	let { game, children }: Props = $props();
	let interactive = $state(false);

	onMount(() => {
		authState.syncGuestSessionFlag();
		interactive = true;
		void (authState.user ? authState.refreshAccountOverview() : authState.refresh());
	});

	const ssrAuth = $derived(
		page.data.auth as
			| {
					readonly user: PublicUser | null;
					readonly dbOnline: boolean;
					readonly googleEnabled: boolean;
			  }
			| undefined
	);
	const activeUser = $derived(authState.initialized ? authState.user : (ssrAuth?.user ?? null));
	const canEnter = $derived(activeUser !== null || authState.guestActive);
	const waiting = $derived(!authState.initialized && !ssrAuth);

	function handleBackToHub(): void {
		void goto(resolve('/'));
	}
</script>

{#if canEnter}
	{@render children()}
{:else if waiting}
	<div
		class="flex min-h-dvh w-full items-center justify-center bg-(--ka-canvas) text-xs font-semibold tracking-wider text-(--ka-ink-secondary) uppercase"
	>
		Preparing {game.title}...
	</div>
{:else}
	<div
		data-testid="game-access-gate"
		class="flex min-h-dvh w-full items-center justify-center bg-(--ka-canvas) p-4 text-(--ka-ink)"
	>
		<div
			class="w-full max-w-md rounded-xl border border-(--ka-border) bg-(--ka-surface) p-6 shadow-xl"
		>
			<div class="flex items-center justify-between gap-2">
				<span class="text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase">
					Side Quest · {game.genre}
				</span>
				<button
					type="button"
					onclick={handleBackToHub}
					class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-subtle) hover:text-(--ka-ink)"
				>
					<svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
						<path
							d="M12.5 5 7.5 10l5 5"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
					<span>Games</span>
				</button>
			</div>

			<h1 class="mt-2 text-2xl font-bold text-(--ka-ink)">{game.title}</h1>
			<p class="mt-1 text-xs leading-relaxed text-(--ka-ink-secondary)">
				Sign in to save your progress, medals, and leaderboard scores across devices — or play
				directly as a session guest (progress erases automatically when you close this tab).
			</p>

			<div class="mt-5 flex flex-col gap-2.5">
				<button
					type="button"
					data-testid="gate-signin-btn"
					disabled={!interactive}
					onclick={() => authState.openSignInModal(game.route, true)}
					class="w-full rounded-lg bg-(--ka-cta-bg) px-4 py-2.5 text-xs font-semibold tracking-wider text-(--ka-cta-ink) uppercase transition-colors hover:bg-(--ka-cta-hover)"
				>
					Sign In / Google / Create Account
				</button>

				<button
					type="button"
					data-testid="guest-continue-btn"
					disabled={!interactive}
					onclick={() => {
						authState.activateGuestSession();
					}}
					class="w-full rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 py-2.5 text-xs font-semibold tracking-wider text-(--ka-ink) uppercase transition-colors hover:border-(--ka-border-strong)"
				>
					Play Directly as Guest
				</button>
			</div>
		</div>

		<AuthModal
			open={authState.authModalOpen}
			launchGateMode={authState.launchGateMode}
			nextRoute={game.route}
			onClose={() => authState.closeAuthModal()}
			onPlayAsGuest={() => {
				authState.activateGuestSession();
			}}
		/>
	</div>
{/if}
