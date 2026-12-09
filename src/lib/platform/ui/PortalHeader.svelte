<script lang="ts">
	import { resolve } from '$app/paths';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import AvatarEmblem from '#lib/platform/ui/AvatarEmblem.svelte';

	interface Props {
		currentPath?: '/profile' | '/support' | '/privacy' | '/terms' | '/auth';
	}

	let { currentPath = '/support' }: Props = $props();
</script>

<header class="border-b border-[var(--ka-border)] bg-[var(--ka-canvas)]">
	<div
		class="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8"
	>
		<div class="flex items-center gap-3">
			<a
				href={resolve('/')}
				class="inline-flex items-center gap-2 text-sm font-bold tracking-[0.12em] text-[var(--ka-ink)] uppercase hover:opacity-80"
			>
				<span
					class="flex h-7 w-7 items-center justify-center rounded-md bg-[#141413] text-white"
					aria-hidden="true"
				>
					<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none">
						<path d="M4 18 L11 6 L15 6 L8 18 Z" fill="#f5f5f2" />
						<path d="M12 18 L16.5 10.5 L20 10.5 L15.5 18 Z" fill="#b92b27" />
					</svg>
				</span>
				<span>Side Quest</span>
			</a>
			<span class="text-[var(--ka-border-strong)]" aria-hidden="true">/</span>
			<a
				href={resolve('/')}
				class="text-xs font-medium text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
			>
				← Game Hub
			</a>
		</div>

		<nav
			class="flex flex-wrap items-center gap-3 text-xs font-medium"
			aria-label="Portal Navigation"
		>
			<a
				href={resolve('/support')}
				class={currentPath === '/support'
					? 'font-semibold text-[var(--ka-ink)]'
					: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'}
			>
				Support
			</a>
			<a
				href={resolve('/privacy')}
				class={currentPath === '/privacy'
					? 'font-semibold text-[var(--ka-ink)]'
					: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'}
			>
				Privacy
			</a>
			<a
				href={resolve('/terms')}
				class={currentPath === '/terms'
					? 'font-semibold text-[var(--ka-ink)]'
					: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'}
			>
				Terms
			</a>

			{#if authState.user}
				<a
					href={resolve('/profile')}
					class={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 ${
						currentPath === '/profile'
							? 'bg-[var(--ka-subtle)] font-semibold text-[var(--ka-ink)]'
							: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
					}`}
				>
					<AvatarEmblem
						emblem={authState.user.avatarEmblem}
						accent={authState.user.accentPreset}
						size="sm"
					/>
					<span>{authState.user.handle}</span>
				</a>
			{/if}

			<button
				type="button"
				onclick={toggleThemeMode}
				aria-label={themeState.mode === 'night' ? 'Switch to Day mode' : 'Switch to Night mode'}
				class="cursor-pointer rounded-md border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
			>
				{themeState.mode === 'night' ? 'Day' : 'Night'}
			</button>
		</nav>
	</div>
</header>
