<script lang="ts">
	import type { OpponentDotSnapshot } from '#lib/games/kerb-racing/game/session.js';
	import { ClosedSpline } from '#lib/games/kerb-racing/track/spline.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import { themeState } from '#lib/platform/theme.svelte.js';

	interface Props {
		track: TrackDefinition;
		playerX: number;
		playerZ: number;
		opponents?: readonly OpponentDotSnapshot[];
	}

	let { track, playerX, playerZ, opponents = [] }: Props = $props();

	const VIEW_SIZE = 128;
	const PADDING = 14;

	const mapGeometry = $derived.by(() => {
		const spline = new ClosedSpline(track.controlPoints);
		const samples = 96;
		const pts: Array<{ x: number; z: number }> = [];
		let minX = Infinity;
		let maxX = -Infinity;
		let minZ = Infinity;
		let maxZ = -Infinity;

		for (let i = 0; i < samples; i += 1) {
			const s = spline.sampleAt(i / samples);
			pts.push({ x: s.position.x, z: s.position.z });
			minX = Math.min(minX, s.position.x);
			maxX = Math.max(maxX, s.position.x);
			minZ = Math.min(minZ, s.position.z);
			maxZ = Math.max(maxZ, s.position.z);
		}

		const spanX = Math.max(1, maxX - minX);
		const spanZ = Math.max(1, maxZ - minZ);
		const scale = (VIEW_SIZE - PADDING * 2) / Math.max(spanX, spanZ);
		const offsetX = (VIEW_SIZE - spanX * scale) / 2 - minX * scale;
		const offsetY = (VIEW_SIZE - spanZ * scale) / 2 - minZ * scale;

		const svgPts = pts.map(
			(p) => `${(p.x * scale + offsetX).toFixed(1)},${(p.z * scale + offsetY).toFixed(1)}`
		);
		const pathData = `M ${svgPts.join(' L ')} Z`;

		const startSample = spline.sampleAt(0);
		const startX = startSample.position.x * scale + offsetX;
		const startY = startSample.position.z * scale + offsetY;

		return { pathData, scale, offsetX, offsetY, startX, startY };
	});

	const playerDot = $derived({
		x: playerX * mapGeometry.scale + mapGeometry.offsetX,
		y: playerZ * mapGeometry.scale + mapGeometry.offsetY
	});

	const aiDots = $derived(
		opponents.map((opp) => ({
			x: opp.x * mapGeometry.scale + mapGeometry.offsetX,
			y: opp.z * mapGeometry.scale + mapGeometry.offsetY,
			hex: opp.liveryHex
		}))
	);

	const isNight = $derived(themeState.mode === 'night');
</script>

<div
	class="pointer-events-none rounded-xl border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] p-2 backdrop-blur-md"
	aria-label="Circuit Minimap"
>
	<svg
		viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
		class="h-24 w-24 sm:h-32 sm:w-32"
		role="img"
		aria-label={`${track.name} minimap`}
	>
		<path
			d={mapGeometry.pathData}
			fill="none"
			stroke={isNight ? 'rgba(255,255,255,0.2)' : 'rgba(20,20,19,0.18)'}
			stroke-width="8"
			stroke-linejoin="round"
		/>
		<path
			d={mapGeometry.pathData}
			fill="none"
			stroke={isNight ? '#f4f4f1' : '#141413'}
			stroke-width="3"
			stroke-linejoin="round"
		/>
		<circle cx={mapGeometry.startX} cy={mapGeometry.startY} r="3.5" fill="#b8862d" />
		{#each aiDots as dot, idx (idx)}
			<circle
				cx={dot.x}
				cy={dot.y}
				r="3.4"
				fill={dot.hex}
				stroke={isNight ? '#141413' : '#ffffff'}
				stroke-width="1"
			/>
		{/each}
		<circle
			cx={playerDot.x}
			cy={playerDot.y}
			r="5"
			fill="#b92b27"
			stroke="#ffffff"
			stroke-width="1.8"
			data-testid="minimap-player-dot"
		/>
	</svg>
</div>
