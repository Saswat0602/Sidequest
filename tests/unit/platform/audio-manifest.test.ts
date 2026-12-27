import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	ACTIVE_AUDIO_PACKS,
	AUDIO_PACK_CUES,
	resolveAudioPack
} from '#lib/platform/audio/manifest.js';

interface ManifestJsonEntry {
	readonly src: string;
	readonly loop: boolean;
	readonly volume: number;
	readonly jitter: number;
}

describe('Platform Audio Manifest & Static Assets Parity', () => {
	it('ships only active packs in static/audio/ with valid per-pack manifest.json files', () => {
		const staticRoot = join(process.cwd(), 'static');
		const audioRoot = join(staticRoot, 'audio');
		const manifestPath = join(audioRoot, 'audio_manifest.json');
		expect(existsSync(manifestPath)).toBe(true);

		const diskPacks = readdirSync(audioRoot, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.sort();
		expect(diskPacks).toEqual([...ACTIVE_AUDIO_PACKS].sort());

		const combinedManifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<
			string,
			Record<string, ManifestJsonEntry>
		>;
		expect(Object.keys(combinedManifest).sort()).toEqual([...ACTIVE_AUDIO_PACKS].sort());

		const PACK_OGG_BUDGET_BYTES: Readonly<Record<string, number>> = {
			'nebula-dash': 850_000,
			'space-waves': 520_000,
			'stack-tower': 420_000,
			'ricochet-breaker': 360_000,
			'flip-slice': 500_000,
			'torque-trials': 520_000,
			'midnight-apex': 680_000
		};
		const DEFAULT_PACK_OGG_BUDGET_BYTES = 160_000;

		let totalFiles = 0;
		for (const packId of ACTIVE_AUDIO_PACKS) {
			const packManifestPath = join(audioRoot, packId, 'manifest.json');
			expect(existsSync(packManifestPath), `Missing per-pack manifest: ${packManifestPath}`).toBe(
				true
			);
			const packManifest = JSON.parse(readFileSync(packManifestPath, 'utf8')) as Record<
				string,
				ManifestJsonEntry
			>;

			const expectedCues = [...AUDIO_PACK_CUES[packId]].sort();
			expect(Object.keys(packManifest).sort()).toEqual(expectedCues);
			expect(Object.keys(combinedManifest[packId] ?? {}).sort()).toEqual(expectedCues);

			let packOggBytes = 0;
			for (const cue of expectedCues) {
				const entry = packManifest[cue];
				expect(entry).toEqual(combinedManifest[packId]?.[cue]);
				expect(entry.src.startsWith(`/audio/${packId}/`)).toBe(true);
				expect(entry.src.endsWith('.ogg')).toBe(true);
				const oggPath = join(staticRoot, entry.src.replace(/^\/+/, ''));
				const mp3Path = oggPath.replace(/\.ogg$/, '.mp3');
				expect(existsSync(oggPath), `Missing .ogg asset on disk: ${oggPath}`).toBe(true);
				expect(existsSync(mp3Path), `Missing Safari .mp3 fallback on disk: ${mp3Path}`).toBe(true);
				packOggBytes += statSync(oggPath).size;
				totalFiles += 1;
			}
			const packBudget = PACK_OGG_BUDGET_BYTES[packId] ?? DEFAULT_PACK_OGG_BUDGET_BYTES;
			expect(packOggBytes, `${packId} .ogg exceeds budget`).toBeLessThanOrEqual(packBudget);
		}

		expect(totalFiles).toBe(297);
	});

	it('maps catalog slugs cleanly onto audio packs without cross-contamination', () => {
		expect(resolveAudioPack('ping-pong')).toBe('pingpong');
		expect(resolveAudioPack('neon-dash')).toBe('neon-dash');
		expect(resolveAudioPack('pacman')).toBe('pacman');
		expect(resolveAudioPack('shooter')).toBe('shooter');
		expect(resolveAudioPack('nebula-dash')).toBe('nebula-dash');
		expect(resolveAudioPack('space-waves')).toBe('space-waves');
		expect(resolveAudioPack('stack-tower')).toBe('stack-tower');
		expect(resolveAudioPack('ricochet-breaker')).toBe('ricochet-breaker');
		expect(resolveAudioPack('flip-slice')).toBe('flip-slice');
		expect(resolveAudioPack('torque-trials')).toBe('torque-trials');
		expect(resolveAudioPack('midnight-apex')).toBe('midnight-apex');
		expect(resolveAudioPack('treasure-hunt')).toBe('treasure');
		expect(resolveAudioPack('tresure')).toBe('treasure');
		expect(resolveAudioPack('tetris')).toBe('arcade1-10');
		expect(resolveAudioPack('2048')).toBe('arcade11-20');
		expect(resolveAudioPack('kerb-racing')).toBeNull();
		expect(resolveAudioPack('nonexistent-slug')).toBeNull();
	});
});
