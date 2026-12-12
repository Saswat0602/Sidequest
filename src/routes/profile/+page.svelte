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

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader currentPath="/profile" />

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-8 sm:py-12">
		{#if loading}
			<p class="text-sm text-[var(--ka-ink-secondary)]">Loading player profile...</p>
		{:else if !authState.user}
			<section class="py-12">
				<p class="text-xs font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
					Account Required
				</p>
				<h1 class="mt-2 text-2xl font-bold tracking-tight">Sign in to view your profile</h1>
				<p class="mt-2 max-w-md text-sm text-[var(--ka-ink-secondary)]">
					Guest runs stay in the current tab only. Sign in with your handle or Google to save game
					progress and preferences across sessions.
				</p>
				<div class="mt-6 flex flex-wrap gap-3">
					<button
						type="button"
						onclick={() => (authOpen = true)}
						class="cursor-pointer rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase hover:bg-[var(--ka-cta-hover)]"
					>
						Sign In
					</button>
					<a
						href={resolve('/')}
						class="rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
					>
						Back to Hub
					</a>
				</div>
			</section>
		{:else}
			<!-- Flat Identity Summary Header -->
			<section class="flex flex-wrap items-center justify-between gap-4 pb-8">
				<div class="flex items-center gap-4">
					<AvatarEmblem emblem={avatarEmblem} accent={accentPreset} size="lg" />
					<div>
						<p
							class="text-[11px] font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase"
						>
							{profile?.authProvider === 'google' ? 'Google Linked' : 'Local Account'}
							{#if profile?.emailVerified}
								· Verified Email
							{/if}
						</p>
						<h1 class="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl">
							{profile?.handle ?? authState.user.handle}
						</h1>
						{#if profile?.bio}
							<p class="mt-1 text-sm text-[var(--ka-ink-secondary)]">{profile.bio}</p>
						{/if}
					</div>
				</div>

				<div class="flex items-center gap-4 text-right">
					<div>
						<p
							class="text-[11px] font-semibold tracking-wider text-[var(--ka-ink-muted)] uppercase"
						>
							Arcade Points
						</p>
						<p class="font-mono text-xl font-bold tabular-nums">{authState.globalPoints}</p>
					</div>
					<button
						type="button"
						data-testid="profile-signout-btn"
						onclick={() => (signOutOpen = true)}
						class="cursor-pointer rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
					>
						Sign Out
					</button>
				</div>
			</section>

			{#if profileError}
				<p
					role="alert"
					class="mb-6 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-[var(--ka-warn-ink)]"
				>
					{profileError}
				</p>
			{/if}
			{#if profileNotice}
				<p
					role="status"
					class="mb-6 border-l-2 border-[var(--ka-sage-border)] pl-3 text-xs font-medium text-[var(--ka-sage-ink)]"
				>
					{profileNotice}
				</p>
			{/if}

			<form
				class="divide-y divide-[var(--ka-border)] border-t border-[var(--ka-border)]"
				onsubmit={handleSaveProfile}
			>
				<!-- Section 1: Identity & Recovery Email -->
				<section class="space-y-5 py-8" aria-labelledby="profile-identity-heading">
					<h2 id="profile-identity-heading" class="text-base font-bold">Identity &amp; Contact</h2>

					<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
						<div>
							<label for="profile-handle" class="block text-xs font-semibold">Player Handle</label>
							<input
								id="profile-handle"
								type="text"
								required
								minlength={3}
								maxlength={20}
								bind:value={handleInput}
								class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
							/>
						</div>

						<div>
							<div class="flex items-center justify-between">
								<label for="profile-email" class="block text-xs font-semibold">
									Recovery Email
								</label>
								{#if profile?.hasEmail}
									<span class="text-[11px] font-medium text-[var(--ka-ink-muted)]">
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
									class="w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
								/>
								{#if profile?.hasEmail && !profile.emailVerified}
									<button
										type="button"
										disabled={verifying}
										onclick={() => void handleResendVerification()}
										class="shrink-0 cursor-pointer rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-xs font-semibold hover:border-[var(--ka-border-strong)] disabled:opacity-50"
									>
										{verifying ? 'Sending...' : 'Verify'}
									</button>
								{/if}
							</div>
						</div>
					</div>

					<div>
						<label for="profile-bio" class="block text-xs font-semibold">Short Bio</label>
						<textarea
							id="profile-bio"
							rows={2}
							maxlength={160}
							bind:value={bioInput}
							placeholder="Favorite circuit, lap goal, or arcade motto..."
							class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
						></textarea>
					</div>

					<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
						<div>
							<p class="text-xs font-semibold">Emblem</p>
							<div class="mt-2 flex flex-wrap gap-2">
								{#each AVATAR_EMBLEM_OPTIONS as item (item.id)}
									<button
										type="button"
										aria-pressed={avatarEmblem === item.id}
										onclick={() => (avatarEmblem = item.id)}
										class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
											avatarEmblem === item.id
												? 'border-[var(--ka-ink)] bg-[var(--ka-subtle)] text-[var(--ka-ink)]'
												: 'border-[var(--ka-border)] bg-[var(--ka-surface)] text-[var(--ka-ink-secondary)] hover:border-[var(--ka-border-strong)]'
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
												? 'scale-110 border-[var(--ka-ink)]'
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
				<section class="py-8" aria-labelledby="profile-prefs-heading">
					<h2 id="profile-prefs-heading" class="text-base font-bold">
						Display, Audio &amp; Control Preferences
					</h2>
					<p class="mt-1 text-xs text-[var(--ka-ink-secondary)]">
						Synced automatically whenever you sign in across devices.
					</p>

					<div class="mt-5 divide-y divide-[var(--ka-border)] border-t border-[var(--ka-border)]">
						<div class="flex flex-wrap items-center justify-between gap-3 py-3.5">
							<div>
								<p class="text-sm font-semibold">Appearance Theme</p>
								<p class="text-xs text-[var(--ka-ink-secondary)]">Default hub and HUD contrast.</p>
							</div>
							<div class="flex gap-1.5">
								{#each ['day', 'night'] as mode (mode)}
									<button
										type="button"
										aria-pressed={prefs.theme === mode}
										onclick={() => (prefs = { ...prefs, theme: mode as 'day' | 'night' })}
										class={`cursor-pointer rounded-md border px-3 py-1 text-xs font-semibold capitalize ${
											prefs.theme === mode
												? 'border-[var(--ka-ink)] bg-[var(--ka-ink)] text-[var(--ka-canvas)]'
												: 'border-[var(--ka-border)] bg-[var(--ka-surface)] text-[var(--ka-ink-secondary)]'
										}`}
									>
										{mode}
									</button>
								{/each}
							</div>
						</div>

						<div class="flex items-center justify-between gap-3 py-3.5">
							<div>
								<p class="text-sm font-semibold">Screen Shake</p>
								<p class="text-xs text-[var(--ka-ink-secondary)]">
									Impact micro-shake during crashes and smashes.
								</p>
							</div>
							<button
								type="button"
								aria-pressed={prefs.screenShake}
								onclick={() => (prefs = { ...prefs, screenShake: !prefs.screenShake })}
								class="cursor-pointer rounded-md border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
							>
								{prefs.screenShake ? 'Enabled' : 'Disabled'}
							</button>
						</div>

						<div class="flex items-center justify-between gap-3 py-3.5">
							<div>
								<p class="text-sm font-semibold">Control Hints</p>
								<p class="text-xs text-[var(--ka-ink-secondary)]">
									Show keycap prompts on game start screens.
								</p>
							</div>
							<button
								type="button"
								aria-pressed={prefs.controlHints}
								onclick={() => (prefs = { ...prefs, controlHints: !prefs.controlHints })}
								class="cursor-pointer rounded-md border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
							>
								{prefs.controlHints ? 'Shown' : 'Hidden'}
							</button>
						</div>

						<div class="flex flex-wrap items-center justify-between gap-3 py-3.5">
							<div>
								<p class="text-sm font-semibold">On-Screen Touch Controls</p>
								<p class="text-xs text-[var(--ka-ink-secondary)]">
									Auto-detect mobile devices or force display.
								</p>
							</div>
							<div class="flex gap-1.5">
								{#each ['auto', 'always', 'off'] as tc (tc)}
									<button
										type="button"
										aria-pressed={prefs.touchControls === tc}
										onclick={() => (prefs = { ...prefs, touchControls: tc as TouchControlMode })}
										class={`cursor-pointer rounded-md border px-3 py-1 text-xs font-semibold capitalize ${
											prefs.touchControls === tc
												? 'border-[var(--ka-ink)] bg-[var(--ka-ink)] text-[var(--ka-canvas)]'
												: 'border-[var(--ka-border)] bg-[var(--ka-surface)] text-[var(--ka-ink-secondary)]'
										}`}
									>
										{tc}
									</button>
								{/each}
							</div>
						</div>

						<div class="space-y-3 py-3.5">
							<div class="flex items-center justify-between">
								<div>
									<p class="text-sm font-semibold">Audio &amp; Mix</p>
									<p class="text-xs text-[var(--ka-ink-secondary)]">
										Master mute and channel gain.
									</p>
								</div>
								<button
									type="button"
									aria-pressed={prefs.audioMuted}
									onclick={() => (prefs = { ...prefs, audioMuted: !prefs.audioMuted })}
									class="cursor-pointer rounded-md border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
								>
									{prefs.audioMuted ? 'Muted' : 'Audio On'}
								</button>
							</div>

							<div class="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
								<label class="block text-xs text-[var(--ka-ink-secondary)]">
									<span class="flex justify-between font-semibold text-[var(--ka-ink)]">
										<span>Music (BGM)</span>
										<span class="font-mono">{Math.round(prefs.bgmVolume * 100)}%</span>
									</span>
									<input
										type="range"
										min="0"
										max="1"
										step="0.05"
										bind:value={prefs.bgmVolume}
										class="mt-1.5 w-full accent-[#141413]"
									/>
								</label>

								<label class="block text-xs text-[var(--ka-ink-secondary)]">
									<span class="flex justify-between font-semibold text-[var(--ka-ink)]">
										<span>Sound Effects</span>
										<span class="font-mono">{Math.round(prefs.sfxVolume * 100)}%</span>
									</span>
									<input
										type="range"
										min="0"
										max="1"
										step="0.05"
										bind:value={prefs.sfxVolume}
										class="mt-1.5 w-full accent-[#141413]"
									/>
								</label>
							</div>
						</div>
					</div>

					<div class="pt-5">
						<button
							type="submit"
							data-testid="save-profile-btn"
							disabled={saving}
							class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase hover:bg-[var(--ka-cta-hover)] disabled:opacity-50"
						>
							{saving ? 'Saving...' : 'Save Profile & Preferences'}
						</button>
					</div>
				</section>
			</form>

			<!-- Section 3: Password Security -->
			<section
				class="border-t border-[var(--ka-border)] py-8"
				aria-labelledby="profile-security-heading"
			>
				<h2 id="profile-security-heading" class="text-base font-bold">Password &amp; Security</h2>
				<p class="mt-1 text-xs text-[var(--ka-ink-secondary)]">
					{profile?.authProvider === 'google'
						? 'You signed in with Google. You may also set a handle password below.'
						: 'Update your sign-in password (minimum 8 characters).'}
				</p>

				{#if passwordError}
					<p
						role="alert"
						class="mt-3 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-[var(--ka-warn-ink)]"
					>
						{passwordError}
					</p>
				{/if}
				{#if passwordNotice}
					<p
						role="status"
						class="mt-3 border-l-2 border-[var(--ka-sage-border)] pl-3 text-xs font-medium text-[var(--ka-sage-ink)]"
					>
						{passwordNotice}
					</p>
				{/if}

				<form
					class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
					onsubmit={handleSavePassword}
				>
					{#if profile?.authProvider === 'local'}
						<div class="flex-1">
							<label for="current-password" class="block text-xs font-semibold">
								Current Password
							</label>
							<input
								id="current-password"
								type="password"
								required
								bind:value={currentPassword}
								class="mt-1 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
							/>
						</div>
					{/if}
					<div class="flex-1">
						<label for="new-password" class="block text-xs font-semibold">New Password</label>
						<input
							id="new-password"
							type="password"
							required
							minlength={8}
							bind:value={newPassword}
							class="mt-1 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
						/>
					</div>
					<button
						type="submit"
						disabled={savingPassword}
						class="min-h-10 shrink-0 cursor-pointer rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-2 text-xs font-semibold hover:border-[var(--ka-border-strong)] disabled:opacity-50"
					>
						{savingPassword ? 'Updating...' : 'Update Password'}
					</button>
				</form>
			</section>

			<!-- Section 4: Career Progress Summary -->
			<section
				class="border-t border-[var(--ka-border)] py-8"
				aria-labelledby="profile-games-heading"
			>
				<h2 id="profile-games-heading" class="text-base font-bold">Saved Game Progress</h2>
				<ul class="mt-4 divide-y divide-[var(--ka-border)] border-t border-[var(--ka-border)]">
					{#each getPlayableCatalog() as game (game.slug)}
						{@const summary = authState.summaries[game.slug]?.resumeSummary}
						<li class="flex flex-wrap items-center justify-between gap-3 py-3.5">
							<div>
								<p class="text-sm font-semibold">{game.title}</p>
								<p class="font-mono text-xs text-[var(--ka-ink-secondary)]">
									{summary ?? 'No cloud save synced yet'}
								</p>
							</div>
							<a
								href={resolve('/games/[slug]', { slug: game.slug })}
								class="text-xs font-semibold text-[var(--ka-ink)] underline underline-offset-4 hover:opacity-75"
							>
								Play {game.title} →
							</a>
						</li>
					{/each}
				</ul>
			</section>

			<!-- Section 5: Data Portability & Account Deletion -->
			<section
				class="border-t border-[var(--ka-border)] py-8"
				aria-labelledby="profile-privacy-heading"
			>
				<h2 id="profile-privacy-heading" class="text-base font-bold">Data &amp; Privacy</h2>
				<p class="mt-1 text-xs text-[var(--ka-ink-secondary)]">
					Download a complete JSON copy of your account records or permanently delete your account
					and saved cloud progress.
				</p>

				{#if exportError}
					<p
						role="alert"
						class="mt-3 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-[var(--ka-warn-ink)]"
					>
						{exportError}
					</p>
				{/if}
				{#if exportNotice}
					<p
						role="status"
						class="mt-3 border-l-2 border-[var(--ka-sage-border)] pl-3 text-xs font-medium text-[var(--ka-sage-ink)]"
					>
						{exportNotice}
					</p>
				{/if}

				<div class="mt-4 flex flex-wrap items-center gap-3">
					<button
						type="button"
						data-testid="export-account-btn"
						disabled={exportingData}
						onclick={() => void handleExportData()}
						class="min-h-10 cursor-pointer rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-2 text-xs font-semibold hover:border-[var(--ka-border-strong)] disabled:opacity-50"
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
						class="min-h-10 cursor-pointer rounded-lg border border-[#b92b27]/40 bg-[var(--ka-surface)] px-4 py-2 text-xs font-semibold text-[#b92b27] hover:border-[#b92b27]"
					>
						{deleteConfirmOpen ? 'Cancel Deletion' : 'Delete Account'}
					</button>
				</div>

				{#if deleteConfirmOpen}
					<form
						class="mt-4 max-w-md space-y-3 border-l-2 border-[#b92b27] pl-4"
						onsubmit={handleDeleteAccount}
					>
						<p class="text-xs leading-relaxed text-[var(--ka-ink-secondary)]">
							This permanently removes your profile, leaderboard scores, saves, and support history.
							Type your handle <strong class="text-[var(--ka-ink)]">
								{profile?.handle ?? authState.user.handle}
							</strong> to confirm.
						</p>
						{#if deleteError}
							<p role="alert" class="text-xs font-medium text-[var(--ka-warn-ink)]">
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
								class="min-w-44 flex-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[#b92b27] focus:outline-none"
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
