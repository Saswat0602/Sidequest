<script lang="ts">
	import { resolve } from '$app/paths';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import AvatarEmblem from '#lib/platform/ui/AvatarEmblem.svelte';

	interface Props {
		currentPath?: '/leaderboards' | '/profile' | '/support' | '/privacy' | '/terms' | '/auth';
	}

	let { currentPath = '/support' }: Props = $props();

	const navLinkClass = (active: boolean): string =>
		`inline-flex items-center rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
			active
				? 'bg-(--ka-subtle) font-semibold text-(--ka-ink)'
				: 'text-(--ka-ink-secondary) hover:bg-(--ka-subtle)/60 hover:text-(--ka-ink)'
		}`;
</script>

<header class="border-b border-(--ka-border) bg-(--ka-canvas)">
	<div
		class="mx-auto flex w-full max-w-[1760px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8"
	>
		<div class="flex items-center gap-4">
			<a
				href={resolve('/')}
				class="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.14em] text-(--ka-ink) uppercase transition-opacity hover:opacity-80"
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

			<nav class="hidden items-center gap-1 sm:flex" aria-label="Section Navigation">
				<a href={resolve('/')} class={navLinkClass(false)}>Games</a>
				<a href={resolve('/leaderboards')} class={navLinkClass(currentPath === '/leaderboards')}>
					Leaderboards
				</a>
				<a href={resolve('/support')} class={navLinkClass(currentPath === '/support')}>Support</a>
				<a href={resolve('/privacy')} class={navLinkClass(currentPath === '/privacy')}>Privacy</a>
				<a href={resolve('/terms')} class={navLinkClass(currentPath === '/terms')}>Terms</a>
			</nav>
		</div>

		<nav
			class="flex flex-wrap items-center gap-2 text-xs font-medium"
			aria-label="Portal Navigation"
		>
			<a href={resolve('/')} class={`${navLinkClass(false)} sm:hidden`}>Games</a>

			{#if authState.user}
				<a
					href={resolve('/profile')}
					class={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
						currentPath === '/profile'
							? 'border-(--ka-border-strong) bg-(--ka-subtle) text-(--ka-ink)'
							: 'border-(--ka-border) bg-(--ka-surface) text-(--ka-ink) hover:border-(--ka-border-strong)'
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
				class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-surface) px-2.5 py-1 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
			>
				{#if themeState.mode === 'night'}
					<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
						<path
							d="M10 3.2a.8.8 0 0 1 .8.8v1.2a.8.8 0 1 1-1.6 0V4a.8.8 0 0 1 .8-.8Zm0 10.8a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6.8-4.8a.8.8 0 0 1 0 1.6h-1.2a.8.8 0 1 1 0-1.6h1.2Zm-12.4 0a.8.8 0 0 1 0 1.6H3.2a.8.8 0 1 1 0-1.6h1.2ZM10 14a.8.8 0 0 1 .8.8V16a.8.8 0 1 1-1.6 0v-1.2A.8.8 0 0 1 10 14Zm4.8-7.7a.8.8 0 0 1 0 1.1l-.85.85a.8.8 0 1 1-1.13-1.13l.85-.85a.8.8 0 0 1 1.13 0Zm-7.62 7.62a.8.8 0 0 1 0 1.13l-.85.85a.8.8 0 0 1-1.13-1.13l.85-.85a.8.8 0 0 1 1.13 0Zm8.47 1.98a.8.8 0 0 1-1.13 0l-.85-.85a.8.8 0 0 1 1.13-1.13l.85.85a.8.8 0 0 1 0 1.13ZM7.2 7.45a.8.8 0 0 1-1.13 0l-.85-.85a.8.8 0 0 1 1.13-1.13l.85.85a.8.8 0 0 1 0 1.13Z"
						/>
					</svg>
					<span>Day</span>
				{:else}
					<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
						<path
							d="M15.9 12.6a6.4 6.4 0 0 1-8.5-8.5.75.75 0 0 0-.96-.96 7.5 7.5 0 1 0 10.42 10.42.75.75 0 0 0-.96-.96Z"
						/>
					</svg>
					<span>Night</span>
				{/if}
			</button>
		</nav>
	</div>
</header>
