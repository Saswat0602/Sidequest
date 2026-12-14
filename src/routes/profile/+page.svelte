<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import {
		GAME_ACCENT_PRESETS,
		getPlayableCatalog,
		type GameAccentPresetId
	} from '#lib/platform/game-catalog.js';
	import {
		ACCENT_PRESET_OPTIONS,
		AVATAR_EMBLEM_OPTIONS,
		DEFAULT_ACCOUNT_PREFERENCES,
		type AccountPreferences,
		type AccountProfile,
		type AvatarEmblemId,
		type TouchControlMode
	} from '#lib/platform/profile/types.js';
	import AuthModal from '#lib/platform/ui/AuthModal.svelte';
	import AvatarEmblem from '#lib/platform/ui/AvatarEmblem.svelte';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';
	import SignOutModal from '#lib/platform/ui/SignOutModal.svelte';

	let loading = $state(true);
	let saving = $state(false);
	let verifying = $state(false);
	let savingPassword = $state(false);
	let signOutOpen = $state(false);
	let authOpen = $state(false);

	let profile = $state<AccountProfile | null>(null);
	let handleInput = $state('');
	let bioInput = $state('');
	let emailInput = $state('');
	let avatarEmblem = $state<AvatarEmblemId>('apex');
	let accentPreset = $state<GameAccentPresetId>('crimson');
	let prefs = $state<AccountPreferences>({ ...DEFAULT_ACCOUNT_PREFERENCES });

	let currentPassword = $state('');
	let newPassword = $state('');
	let profileNotice = $state<string | null>(null);
	let profileError = $state<string | null>(null);
	let passwordNotice = $state<string | null>(null);
	let passwordError = $state<string | null>(null);
	let exportingData = $state(false);
	let exportNotice = $state<string | null>(null);
	let exportError = $state<string | null>(null);
	let deleteConfirmOpen = $state(false);
	let deleteHandleInput = $state('');
	let deleteError = $state<string | null>(null);
	let deletingAccount = $state(false);

	function hydrateForm(loaded: AccountProfile): void {
		profile = loaded;
		handleInput = loaded.handle;
		bioInput = loaded.bio;
		emailInput = '';
		avatarEmblem = loaded.avatarEmblem;
		accentPreset = loaded.accentPreset;
		prefs = { ...loaded.preferences };
	}

	async function loadProfile(): Promise<void> {
		loading = true;
		profileError = null;
		await authState.refresh();
		if (!authState.user) {
			profile = null;
			loading = false;
			return;
		}
		try {
			const res = await fetch('/api/account/profile');
			const data = (await res.json()) as { profile?: AccountProfile; error?: string };
			if (res.ok && data.profile) {
				hydrateForm(data.profile);
				authState.syncFromProfile(data.profile);
			} else {
				profileError = data.error ?? 'Unable to load profile details.';
			}
		} catch {
			profileError = 'Network error while loading profile.';
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		void loadProfile();
	});

	async function handleSaveProfile(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		saving = true;
		profileNotice = null;
		profileError = null;
		try {
			const res = await fetch('/api/account/profile', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					handle: handleInput,
					bio: bioInput,
					avatarEmblem,
					accentPreset,
					preferences: prefs,
					...(emailInput.trim().length > 0 ? { email: emailInput.trim() } : {})
				})
			});
			const data = (await res.json()) as {
				profile?: AccountProfile;
				verificationSent?: boolean;
				error?: string;
			};
			if (!res.ok || !data.profile) {
				profileError = data.error ?? 'Unable to save profile.';
				return;
			}
			hydrateForm(data.profile);
			authState.syncFromProfile(data.profile);
			profileNotice = data.verificationSent
				? 'Profile updated. A verification link was sent to your new email.'
				: 'Profile and preferences saved.';
		} catch {
			profileError = 'Network error while saving profile.';
		} finally {
			saving = false;
		}
	}

	async function handleResendVerification(): Promise<void> {
		verifying = true;
		profileNotice = null;
		profileError = null;
		try {
			const res = await fetch('/api/auth/verify-email/request', { method: 'POST' });
			const data = (await res.json()) as { sent?: boolean; error?: string };
			if (!res.ok) {
				profileError = data.error ?? 'Unable to send verification email.';
				return;
			}
			profileNotice = data.sent
				? 'Verification email sent. Check your inbox.'
				: 'Verification email delivery is temporarily unavailable. Please try again later.';
		} catch {
			profileError = 'Network error while requesting verification.';
		} finally {
			verifying = false;
		}
	}

	async function handleSavePassword(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		savingPassword = true;
		passwordNotice = null;
		passwordError = null;
		try {
			const res = await fetch('/api/account/password', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ currentPassword, newPassword })
			});
			const data = (await res.json()) as { ok?: boolean; error?: string };
			if (!res.ok) {
				passwordError = data.error ?? 'Unable to update password.';
				return;
			}
			currentPassword = '';
			newPassword = '';
			passwordNotice = 'Password updated cleanly.';
		} catch {
			passwordError = 'Network error while updating password.';
		} finally {
			savingPassword = false;
		}
	}

	async function confirmLogout(): Promise<void> {
		await authState.logout();
		signOutOpen = false;
		profile = null;
		void goto(resolve('/'));
	}

	async function handleExportData(): Promise<void> {
		exportingData = true;
		exportNotice = null;
		exportError = null;
		try {
			const res = await fetch('/api/account/export');
			if (!res.ok) {
				exportError = 'Unable to export account data right now.';
				return;
			}
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = `sidequest-${profile?.handle ?? 'account'}-export.json`;
			document.body.append(link);
			link.click();
			link.remove();
			URL.revokeObjectURL(url);
			exportNotice = 'Downloaded your account data export.';
		} catch {
			exportError = 'Network error while exporting account data.';
		} finally {
			exportingData = false;
		}
	}

	async function handleDeleteAccount(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		deletingAccount = true;
		deleteError = null;
		try {
			const deleted = await authState.deleteAccount(deleteHandleInput);
			if (!deleted) {
				deleteError = authState.error ?? 'Unable to delete account.';
				return;
			}
			profile = null;
			void goto(resolve('/'));
		} finally {
			deletingAccount = false;
		}
	}
</script>

<svelte:head>
	<title>Player Profile — Side Quest</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta
		name="description"
		content="Manage your Side Quest handle, emblem, and cloud preferences."
	/>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-(--ka-canvas) text-(--ka-ink)">
	<PortalHeader currentPath="/profile" />

	<main class="mx-auto w-full max-w-[1760px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
		{#if loading}
			<p class="text-sm text-(--ka-ink-secondary)">Loading player profile...</p>
		{:else if !authState.user}
			<section
				class="mx-auto max-w-lg rounded-xl border border-(--ka-border) bg-(--ka-surface) p-6 sm:p-8"
			>
				<p class="text-xs font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase">
					Account Required
				</p>
				<h1 class="mt-2 text-2xl font-bold tracking-tight">Sign in to view your profile</h1>
				<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
					Guest runs stay in the current tab only. Sign in with your handle or Google to save game
					progress and preferences across sessions.
				</p>
				<div class="mt-6 flex flex-wrap gap-3">
					<button
						type="button"
						onclick={() => (authOpen = true)}
						class="cursor-pointer rounded-lg bg-(--ka-cta-bg) px-5 py-2.5 text-xs font-semibold tracking-wider text-(--ka-cta-ink) uppercase hover:bg-(--ka-cta-hover)"
					>
						Sign In
					</button>
					<a
						href={resolve('/')}
						class="inline-flex items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 py-2.5 text-xs font-semibold text-(--ka-ink) hover:border-(--ka-border-strong)"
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
					</a>
				</div>
			</section>
		{:else}
			<div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
				<!-- Left Column: Account Summary, Career Saves & Password -->
				<aside class="space-y-5 lg:col-span-4">
					<section
						class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 sm:p-6"
						aria-label="Account Overview"
					>
						<div class="flex items-start justify-between gap-3">
							<div class="flex min-w-0 items-center gap-3.5">
								<AvatarEmblem emblem={avatarEmblem} accent={accentPreset} size="lg" />
								<div class="min-w-0">
									<p
										class="text-[10px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase"
									>
										{profile?.authProvider === 'google' ? 'Google Linked' : 'Local Account'}
										{#if profile?.emailVerified}
											· Verified
										{/if}
									</p>
									<h1 class="mt-0.5 truncate text-xl font-bold tracking-tight sm:text-2xl">
										{profile?.handle ?? authState.user.handle}
									</h1>
								</div>
							</div>

							<button
								type="button"
								data-testid="profile-signout-btn"
								onclick={() => (signOutOpen = true)}
								class="shrink-0 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-1.5 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
							>
								Sign Out
							</button>
						</div>

						{#if profile?.bio}
							<p class="mt-3 text-xs leading-relaxed text-(--ka-ink-secondary)">{profile.bio}</p>
						{/if}

						<div
							class="mt-4 flex items-center justify-between rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3.5 py-2.5"
						>
							<span
								class="text-[11px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase"
							>
								Arcade Points
							</span>
							<span class="font-mono text-lg font-bold tabular-nums">
								{authState.globalPoints}
							</span>
						</div>
					</section>

					<!-- Saved Game Progress -->
					<section
						class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5"
						aria-labelledby="profile-games-heading"
					>
						<h2 id="profile-games-heading" class="text-sm font-bold">Saved Game Progress</h2>
						<ul class="mt-3 divide-y divide-(--ka-border)">
							{#each getPlayableCatalog() as game (game.slug)}
								{@const summary = authState.summaries[game.slug]?.resumeSummary}
								<li class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
									<div class="min-w-0">
										<p class="text-xs font-semibold text-(--ka-ink)">{game.title}</p>
										<p class="truncate font-mono text-[11px] text-(--ka-ink-secondary)">
											{summary ?? 'No cloud save synced'}
										</p>
									</div>
									<a
										href={resolve('/games/[slug]', { slug: game.slug })}
										class="inline-flex shrink-0 items-center gap-1 rounded-md border border-(--ka-border) bg-(--ka-subtle) px-2.5 py-1 text-[11px] font-semibold text-(--ka-ink) hover:border-(--ka-border-strong)"
									>
										<span>Play</span>
										<svg viewBox="0 0 20 20" class="h-3 w-3" fill="none" aria-hidden="true">
											<path
												d="M5 10h10m0 0-3.5-3.5M15 10l-3.5 3.5"
												stroke="currentColor"
												stroke-width="1.8"
												stroke-linecap="round"
												stroke-linejoin="round"
											/>
										</svg>
									</a>
								</li>
							{/each}
						</ul>
					</section>

					<!-- Password & Security -->
					<section
						class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5"
						aria-labelledby="profile-security-heading"
					>
						<h2 id="profile-security-heading" class="text-sm font-bold">Password &amp; Security</h2>
						<p class="mt-1 text-xs text-(--ka-ink-secondary)">
							{profile?.authProvider === 'google'
								? 'Signed in with Google. Optional handle password below.'
								: 'Update your sign-in password (minimum 8 characters).'}
						</p>

						{#if passwordError}
							<p
								role="alert"
								class="mt-3 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-(--ka-warn-ink)"
							>
								{passwordError}
							</p>
						{/if}
						{#if passwordNotice}
							<p
								role="status"
								class="mt-3 border-l-2 border-(--ka-sage-border) pl-3 text-xs font-medium text-(--ka-sage-ink)"
							>
								{passwordNotice}
							</p>
						{/if}

						<form class="mt-3.5 space-y-3" onsubmit={handleSavePassword}>
							{#if profile?.authProvider === 'local'}
								<div>
									<label for="current-password" class="block text-xs font-semibold">
										Current Password
									</label>
									<input
										id="current-password"
										type="password"
										required
										bind:value={currentPassword}
										class="mt-1 w-full rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-sm focus:border-(--ka-border-strong) focus:outline-none"
									/>
								</div>
							{/if}
							<div>
								<label for="new-password" class="block text-xs font-semibold">New Password</label>
								<input
									id="new-password"
									type="password"
									required
									minlength={8}
									bind:value={newPassword}
									class="mt-1 w-full rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-sm focus:border-(--ka-border-strong) focus:outline-none"
								/>
							</div>
							<button
								type="submit"
								disabled={savingPassword}
								class="min-h-9 w-full cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-xs font-semibold hover:border-(--ka-border-strong) disabled:opacity-50"
							>
								{savingPassword ? 'Updating...' : 'Update Password'}
							</button>
						</form>
					</section>
				</aside>

				<!-- Right Main Workspace: Profile Form, Preferences, & Privacy -->
				<div class="space-y-5 lg:col-span-8">
					{#if profileError}
						<p
							role="alert"
							class="rounded-lg border border-[#b92b27]/40 bg-(--ka-warn-bg) px-4 py-2.5 text-xs font-medium text-(--ka-warn-ink)"
						>
							{profileError}
						</p>
					{/if}
					{#if profileNotice}
						<p
							role="status"
							class="rounded-lg border border-(--ka-sage-border) bg-(--ka-sage-bg) px-4 py-2.5 text-xs font-medium text-(--ka-sage-ink)"
						>
							{profileNotice}
						</p>
					{/if}

					<form class="space-y-5" onsubmit={handleSaveProfile}>
						<!-- Section 1: Identity & Customization -->
						<section
							class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 sm:p-6"
							aria-labelledby="profile-identity-heading"
						>
							<h2 id="profile-identity-heading" class="text-base font-bold">
								Identity &amp; Customization
							</h2>
							<p class="mt-0.5 text-xs text-(--ka-ink-secondary)">
								Public handle, optional recovery email, and arcade badge style.
							</p>

							<div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
								<div>
									<label for="profile-handle" class="block text-xs font-semibold">
										Player Handle
									</label>
									<input
										id="profile-handle"
										type="text"
										required
										minlength={3}
										maxlength={20}
										bind:value={handleInput}
										class="mt-1.5 w-full rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-sm focus:border-(--ka-border-strong) focus:outline-none"
									/>
								</div>

								<div>
									<div class="flex items-center justify-between gap-2">
										<label for="profile-email" class="block text-xs font-semibold">
											Recovery Email
										</label>
										{#if profile?.hasEmail}
											<span class="truncate text-[11px] font-medium text-(--ka-ink-muted)">
												{profile.maskedEmail ?? 'Linked'} ·
												{profile.emailVerified ? 'Verified' : 'Unverified'}
											</span>
										{/if}
									</div>
									<div class="mt-1.5 flex gap-2">
										<input
											id="profile-email"
											type="email"
											bind:value={emailInput}
											placeholder={profile?.hasEmail
												? 'Enter new email to replace'
												: 'Add recovery email'}
											class="min-w-0 flex-1 rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-sm focus:border-(--ka-border-strong) focus:outline-none"
										/>
										{#if profile?.hasEmail && !profile.emailVerified}
											<button
												type="button"
												disabled={verifying}
												onclick={() => void handleResendVerification()}
												class="shrink-0 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-xs font-semibold hover:border-(--ka-border-strong) disabled:opacity-50"
											>
												{verifying ? 'Sending...' : 'Verify'}
											</button>
										{/if}
									</div>
								</div>
							</div>

							<div class="mt-4">
								<label for="profile-bio" class="block text-xs font-semibold">Short Bio</label>
								<textarea
									id="profile-bio"
									rows={2}
									maxlength={160}
									bind:value={bioInput}
									placeholder="Favorite circuit, lap goal, or arcade motto..."
									class="mt-1.5 w-full rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-sm focus:border-(--ka-border-strong) focus:outline-none"
								></textarea>
							</div>

							<div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
								<div>
									<p class="text-xs font-semibold">Emblem</p>
									<div class="mt-2 flex flex-wrap gap-1.5">
										{#each AVATAR_EMBLEM_OPTIONS as item (item.id)}
											<button
												type="button"
												aria-pressed={avatarEmblem === item.id}
												onclick={() => (avatarEmblem = item.id)}
												class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
													avatarEmblem === item.id
														? 'border-(--ka-ink) bg-(--ka-ink) text-(--ka-canvas)'
														: 'border-(--ka-border) bg-(--ka-subtle) text-(--ka-ink-secondary) hover:border-(--ka-border-strong)'
												}`}
											>
												<span>{item.label}</span>
											</button>
										{/each}
									</div>
								</div>

								<div>
									<p class="text-xs font-semibold">Badge Color</p>
									<div class="mt-2 flex flex-wrap gap-2.5">
										{#each ACCENT_PRESET_OPTIONS as opt (opt.id)}
											<button
												type="button"
												aria-label={opt.label}
												aria-pressed={accentPreset === opt.id}
												onclick={() => (accentPreset = opt.id)}
												class={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 transition-transform ${
													accentPreset === opt.id
														? 'scale-110 border-(--ka-ink)'
														: 'border-transparent opacity-80 hover:opacity-100'
												}`}
												style={`background-color: ${GAME_ACCENT_PRESETS[opt.id].accent};`}
											></button>
										{/each}
									</div>
								</div>
							</div>
						</section>

						<!-- Section 2: Synced Gameplay, Audio & Display Preferences -->
						<section
							class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 sm:p-6"
							aria-labelledby="profile-prefs-heading"
						>
							<div>
								<h2 id="profile-prefs-heading" class="text-base font-bold">
									Display, Audio &amp; Control Preferences
								</h2>
								<p class="mt-0.5 text-xs text-(--ka-ink-secondary)">
									Synced automatically whenever you sign in across devices.
								</p>
							</div>

							<div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div
									class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-3.5"
								>
									<div>
										<p class="text-xs font-semibold">Appearance Theme</p>
										<p class="text-[11px] text-(--ka-ink-secondary)">Default hub and HUD mode.</p>
									</div>
									<div class="flex gap-1">
										{#each ['day', 'night'] as mode (mode)}
											<button
												type="button"
												aria-pressed={prefs.theme === mode}
												onclick={() => (prefs = { ...prefs, theme: mode as 'day' | 'night' })}
												class={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold capitalize ${
													prefs.theme === mode
														? 'border-(--ka-ink) bg-(--ka-ink) text-(--ka-canvas)'
														: 'border-(--ka-border) bg-(--ka-surface) text-(--ka-ink-secondary)'
												}`}
											>
												{mode}
											</button>
										{/each}
									</div>
								</div>

								<div
									class="flex items-center justify-between gap-2 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-3.5"
								>
									<div>
										<p class="text-xs font-semibold">Screen Shake</p>
										<p class="text-[11px] text-(--ka-ink-secondary)">Impact feedback on crashes.</p>
									</div>
									<button
										type="button"
										aria-pressed={prefs.screenShake}
										onclick={() => (prefs = { ...prefs, screenShake: !prefs.screenShake })}
										class="cursor-pointer rounded-md border border-(--ka-border) bg-(--ka-surface) px-3 py-1 text-xs font-semibold hover:border-(--ka-border-strong)"
									>
										{prefs.screenShake ? 'Enabled' : 'Disabled'}
									</button>
								</div>

								<div
									class="flex items-center justify-between gap-2 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-3.5"
								>
									<div>
										<p class="text-xs font-semibold">Control Hints</p>
										<p class="text-[11px] text-(--ka-ink-secondary)">Keycaps on start overlays.</p>
									</div>
									<button
										type="button"
										aria-pressed={prefs.controlHints}
										onclick={() => (prefs = { ...prefs, controlHints: !prefs.controlHints })}
										class="cursor-pointer rounded-md border border-(--ka-border) bg-(--ka-surface) px-3 py-1 text-xs font-semibold hover:border-(--ka-border-strong)"
									>
										{prefs.controlHints ? 'Shown' : 'Hidden'}
									</button>
								</div>

								<div
									class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-3.5"
								>
									<div>
										<p class="text-xs font-semibold">Touch Controls</p>
										<p class="text-[11px] text-(--ka-ink-secondary)">On-screen pad behavior.</p>
									</div>
									<div class="flex gap-1">
										{#each ['auto', 'always', 'off'] as tc (tc)}
											<button
												type="button"
												aria-pressed={prefs.touchControls === tc}
												onclick={() =>
													(prefs = { ...prefs, touchControls: tc as TouchControlMode })}
												class={`cursor-pointer rounded-md border px-2 py-1 text-xs font-semibold capitalize ${
													prefs.touchControls === tc
														? 'border-(--ka-ink) bg-(--ka-ink) text-(--ka-canvas)'
														: 'border-(--ka-border) bg-(--ka-surface) text-(--ka-ink-secondary)'
												}`}
											>
												{tc}
											</button>
										{/each}
									</div>
								</div>

								<div
									class="space-y-3 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-3.5 sm:col-span-2"
								>
									<div class="flex items-center justify-between">
										<div>
											<p class="text-xs font-semibold">Audio &amp; Mix</p>
											<p class="text-[11px] text-(--ka-ink-secondary)">
												Master mute and channel volume levels.
											</p>
										</div>
										<button
											type="button"
											aria-pressed={prefs.audioMuted}
											onclick={() => (prefs = { ...prefs, audioMuted: !prefs.audioMuted })}
											class="cursor-pointer rounded-md border border-(--ka-border) bg-(--ka-surface) px-3 py-1 text-xs font-semibold hover:border-(--ka-border-strong)"
										>
											{prefs.audioMuted ? 'Muted' : 'Audio On'}
										</button>
									</div>

									<div class="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
										<label class="block text-xs text-(--ka-ink-secondary)">
											<span class="flex justify-between font-semibold text-(--ka-ink)">
												<span>Music (BGM)</span>
												<span class="font-mono">{Math.round(prefs.bgmVolume * 100)}%</span>
											</span>
											<input
												type="range"
												min="0"
												max="1"
												step="0.05"
												bind:value={prefs.bgmVolume}
												class="mt-1.5 w-full accent-[#255387]"
											/>
										</label>

										<label class="block text-xs text-(--ka-ink-secondary)">
											<span class="flex justify-between font-semibold text-(--ka-ink)">
												<span>Sound Effects</span>
												<span class="font-mono">{Math.round(prefs.sfxVolume * 100)}%</span>
											</span>
											<input
												type="range"
												min="0"
												max="1"
												step="0.05"
												bind:value={prefs.sfxVolume}
												class="mt-1.5 w-full accent-[#255387]"
											/>
										</label>
									</div>
								</div>
							</div>

							<div class="mt-5 flex justify-end border-t border-(--ka-border) pt-4">
								<button
									type="submit"
									data-testid="save-profile-btn"
									disabled={saving}
									class="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg bg-(--ka-cta-bg) px-5 py-2 text-xs font-semibold tracking-wider text-(--ka-cta-ink) uppercase hover:bg-(--ka-cta-hover) disabled:opacity-50"
								>
									{saving ? 'Saving...' : 'Save Changes'}
								</button>
							</div>
						</section>
					</form>

					<!-- Section 3: Data Portability & Account Deletion -->
					<section
						class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 sm:p-6"
						aria-labelledby="profile-privacy-heading"
					>
						<div class="flex flex-wrap items-center justify-between gap-4">
							<div>
								<h2 id="profile-privacy-heading" class="text-base font-bold">Data &amp; Privacy</h2>
								<p class="mt-0.5 text-xs text-(--ka-ink-secondary)">
									Export a JSON copy of your records or permanently delete your account.
								</p>
							</div>
							<div class="flex flex-wrap items-center gap-2.5">
								<button
									type="button"
									data-testid="export-account-btn"
									disabled={exportingData}
									onclick={() => void handleExportData()}
									class="min-h-9 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3.5 py-2 text-xs font-semibold hover:border-(--ka-border-strong) disabled:opacity-50"
								>
									{exportingData ? 'Preparing Export...' : 'Download My Data (JSON)'}
								</button>
								<button
									type="button"
									data-testid="open-delete-account-btn"
									onclick={() => {
										deleteConfirmOpen = !deleteConfirmOpen;
										deleteError = null;
										deleteHandleInput = '';
									}}
									class="min-h-9 cursor-pointer rounded-lg border border-[#b92b27]/40 bg-(--ka-subtle) px-3.5 py-2 text-xs font-semibold text-(--ka-warn-ink) hover:border-[#b92b27]"
								>
									{deleteConfirmOpen ? 'Cancel Deletion' : 'Delete Account'}
								</button>
							</div>
						</div>

						{#if exportError}
							<p
								role="alert"
								class="mt-3 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-(--ka-warn-ink)"
							>
								{exportError}
							</p>
						{/if}
						{#if exportNotice}
							<p
								role="status"
								class="mt-3 border-l-2 border-(--ka-sage-border) pl-3 text-xs font-medium text-(--ka-sage-ink)"
							>
								{exportNotice}
							</p>
						{/if}

						{#if deleteConfirmOpen}
							<form
								class="mt-4 max-w-lg space-y-3 border-l-2 border-[#b92b27] pl-4"
								onsubmit={handleDeleteAccount}
							>
								<p class="text-xs leading-relaxed text-(--ka-ink-secondary)">
									This permanently removes your profile, leaderboard scores, saves, and support
									history. Type your handle <strong class="text-(--ka-ink)">
										{profile?.handle ?? authState.user.handle}
									</strong> to confirm.
								</p>
								{#if deleteError}
									<p role="alert" class="text-xs font-medium text-(--ka-warn-ink)">
										{deleteError}
									</p>
								{/if}
								<div class="flex flex-wrap gap-2">
									<input
										type="text"
										required
										data-testid="delete-handle-input"
										bind:value={deleteHandleInput}
										placeholder="Confirm player handle"
										class="min-w-44 flex-1 rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2 text-sm focus:border-[#b92b27] focus:outline-none"
									/>
									<button
										type="submit"
										data-testid="confirm-delete-account-btn"
										disabled={deletingAccount}
										class="min-h-10 cursor-pointer rounded-lg bg-[#b92b27] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
									>
										{deletingAccount ? 'Deleting...' : 'Permanently Delete'}
									</button>
								</div>
							</form>
						{/if}
					</section>
				</div>
			</div>
		{/if}
	</main>

	<AuthModal
		open={authOpen}
		onClose={() => (authOpen = false)}
		onAuthenticated={() => {
			authOpen = false;
			void loadProfile();
		}}
	/>

	<SignOutModal
		open={signOutOpen}
		handle={profile?.handle ?? authState.user?.handle ?? ''}
		loading={authState.loading}
		onCancel={() => (signOutOpen = false)}
		onConfirm={() => void confirmLogout()}
	/>
</div>
