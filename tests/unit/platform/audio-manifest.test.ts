import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	AUDIO_PACK_CUES,
	resolveAudioPack,
	type AudioPackId
} from '#lib/platform/audio/manifest.js';

interface ManifestJsonEntry {
	readonly src: string;
	readonly loop: boolean;
	readonly volume: number;
	readonly jitter: number;
}

describe('Platform Audio Manifest & Static Assets Parity', () => {
	it('verifies every entry in static/audio/audio_manifest.json exists on disk and matches typed cues', () => {
		const staticRoot = join(process.cwd(), 'static');
		const manifestPath = join(staticRoot, 'audio', 'audio_manifest.json');
		expect(existsSync(manifestPath)).toBe(true);

		const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<
			string,
			Record<string, ManifestJsonEntry>
		>;

		const packIds = Object.keys(AUDIO_PACK_CUES) as AudioPackId[];
		expect(Object.keys(manifest).sort()).toEqual([...packIds].sort());

		let totalFiles = 0;
		let oggBytes = 0;
		for (const packId of packIds) {
			const expectedCues = [...AUDIO_PACK_CUES[packId]].sort();
			const actualPack = manifest[packId] ?? {};
			expect(Object.keys(actualPack).sort()).toEqual(expectedCues);

			for (const cue of expectedCues) {
				const entry = actualPack[cue];
				expect(entry.src.startsWith('/audio/')).toBe(true);
				expect(entry.src.endsWith('.ogg')).toBe(true);
				const oggPath = join(staticRoot, entry.src.replace(/^\/+/, ''));
				const mp3Path = oggPath.replace(/\.ogg$/, '.mp3');
				expect(existsSync(oggPath), `Missing .ogg asset on disk: ${oggPath}`).toBe(true);
				expect(existsSync(mp3Path), `Missing Safari .mp3 fallback on disk: ${mp3Path}`).toBe(true);
				oggBytes += statSync(oggPath).size;
				totalFiles += 1;
			}
		}

		expect(totalFiles).toBe(168);
		expect(oggBytes).toBeLessThanOrEqual(2_500_000);
	});

	it('maps catalog slugs cleanly onto audio packs without cross-contamination', () => {
		expect(resolveAudioPack('ping-pong')).toBe('pingpong');
		expect(resolveAudioPack('neon-dash')).toBe('neon-dash');
		expect(resolveAudioPack('tetris')).toBe('arcade1-10');
		expect(resolveAudioPack('2048')).toBe('arcade11-20');
		expect(resolveAudioPack('kerb-racing')).toBeNull();
		expect(resolveAudioPack('nonexistent-slug')).toBeNull();
	});
});
