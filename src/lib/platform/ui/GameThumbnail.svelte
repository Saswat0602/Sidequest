<script lang="ts">
	import type { GameManifest } from '#lib/platform/game-catalog.js';

	interface Props {
		game: GameManifest;
	}

	let { game }: Props = $props();
</script>

<div
	class="relative aspect-[20/9] w-full overflow-hidden rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)]"
	style={`--thumb-accent: ${game.theme.accent};`}
	aria-hidden="true"
>
	{#if game.slug === 'kerb-racing'}
		<svg viewBox="0 0 400 180" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
			<rect width="400" height="180" fill="var(--ka-subtle)" />
			<!-- Sweeping asphalt turn -->
			<path
				d="M -20 155 Q 160 138 250 80 T 420 20 L 420 110 Q 280 155 180 185 L -20 185 Z"
				fill="var(--ka-ink)"
				opacity="0.9"
			/>
			<!-- Outer red/white apex kerbs -->
			<path d="M 70 152 Q 200 130 288 72 L 302 82 Q 212 142 78 164 Z" fill={game.theme.accent} />
			<path
				d="M 110 144 Q 165 134 218 110 L 226 122 Q 170 146 116 156 Z"
				fill="var(--ka-surface)"
			/>
			<!-- Minimal telemetry grid & apex marker -->
			<circle cx="242" cy="104" r="16" fill="none" stroke={game.theme.accent} stroke-width="2" />
			<circle cx="242" cy="104" r="4" fill={game.theme.accent} />
			<line
				x1="28"
				y1="36"
				x2="132"
				y2="36"
				stroke="var(--ka-border-strong)"
				stroke-width="2"
				stroke-dasharray="6 4"
			/>
		</svg>
	{:else if game.slug === 'ping-pong'}
		<svg viewBox="0 0 400 180" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
			<rect width="400" height="180" fill="#152c25" />
			<rect
				x="22"
				y="18"
				width="356"
				height="144"
				rx="4"
				fill="none"
				stroke="#b8cfb1"
				stroke-width="2"
				opacity="0.7"
			/>
			<line
				x1="200"
				y1="20"
				x2="200"
				y2="160"
				stroke="#b8cfb1"
				stroke-width="2"
				stroke-dasharray="6 6"
				opacity="0.7"
			/>
			<circle
				cx="200"
				cy="90"
				r="34"
				fill="none"
				stroke="#b8cfb1"
				stroke-width="1.5"
				opacity="0.3"
			/>
			<!-- Paddles & smash rally arc -->
			<rect x="44" y="46" width="10" height="52" rx="3" fill="#f8f4e4" />
			<rect x="346" y="74" width="10" height="52" rx="3" fill="#ffad83" />
			<path
				d="M 56 72 Q 195 128 342 96"
				fill="none"
				stroke="#ffbf83"
				stroke-width="2.5"
				stroke-dasharray="5 4"
			/>
			<circle cx="246" cy="106" r="7" fill="#fff0b9" />
		</svg>
	{:else if game.slug === 'neon-dash'}
		<svg viewBox="0 0 400 180" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
			<rect width="400" height="180" fill="#242736" />
			<!-- Beat grid lines -->
			<line x1="0" y1="138" x2="400" y2="138" stroke="#6271a8" stroke-width="2" />
			<line x1="0" y1="42" x2="400" y2="42" stroke="#6271a8" stroke-width="1" opacity="0.45" />
			<!-- Hazards & rhythm platforms -->
			<polygon points="150,138 164,114 178,138" fill="#e8a0b6" />
			<polygon points="180,138 194,114 208,138" fill="#e8a0b6" />
			<rect x="242" y="102" width="64" height="14" rx="2" fill="#8cd6e2" opacity="0.85" />
			<!-- Ring & dash cube -->
			<circle cx="212" cy="76" r="14" fill="none" stroke="#f5c475" stroke-width="3" />
			<rect x="82" y="110" width="26" height="26" rx="3" fill="#8cd6e2" />
			<path
				d="M 112 120 Q 160 66 212 76"
				fill="none"
				stroke="#c0c9ed"
				stroke-width="2"
				stroke-dasharray="4 4"
			/>
		</svg>
	{:else}
		<svg viewBox="0 0 400 180" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
			<rect width="400" height="180" fill="var(--ka-subtle)" />
			<circle cx="200" cy="90" r="44" fill="none" stroke={game.theme.accent} stroke-width="3" />
			<circle cx="200" cy="90" r="10" fill={game.theme.accent} />
		</svg>
	{/if}
</div>
