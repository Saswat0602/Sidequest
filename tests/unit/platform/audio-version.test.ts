import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { audioVersion } from '../../../scripts/audio-version.js';
import { AudioManifestBank } from '#lib/platform/audio/manifest-loader.js';

it('rolls pack, fallback manifest and both codecs forward and back with a warm cache', async () => {
	const root = mkdtempSync(join(tmpdir(), 'sq-audio-'));
	const cache = new Map<string, Response>();
	const manifest = { shared: { ui_click: { src: '/audio/shared/click.ogg' } } };
	const seen: string[] = [];
	let deployment = 1;
	const ctx = {
		decodeAudioData: (bytes: ArrayBuffer) => Promise.resolve({ duration: new Uint8Array(bytes)[0] })
	} as unknown as AudioContext;
	vi.stubGlobal('fetch', (url: string) => {
		seen.push(url);
		let response = cache.get(url);
		if (!response) {
			const path = url.split('?')[0];
			if (path.endsWith('audio_manifest.json')) response = Response.json(manifest);
			else if (path.endsWith('.mp3')) response = new Response(new Uint8Array([deployment]));
			else response = new Response(null, { status: 404 });
			cache.set(url, response);
		}
		return Promise.resolve(response.clone());
	});
	try {
		const versions: string[] = [];
		for (deployment of [1, 2, 1]) {
			writeFileSync(join(root, 'click.mp3'), new Uint8Array([deployment]));
			const version = audioVersion(root);
			versions.push(version);
			vi.stubGlobal('__SQ_AUDIO_VERSION__', version);
			seen.length = 0;
			const bank = new AudioManifestBank();
			expect(await bank.initPack('shared')).toBe(true);
			expect((await bank.loadCue(() => ctx, 'shared', 'ui_click'))?.duration).toBe(deployment);
			expect(seen).toEqual(
				['shared/manifest.json', 'audio_manifest.json', 'shared/click.ogg', 'shared/click.mp3'].map(
					(path) => '/audio/' + path + '?v=' + version
				)
			);
		}
		expect(versions[0]).not.toBe(versions[1]);
		expect(versions[2]).toBe(versions[0]);
		expect(cache.size).toBe(8);
		writeFileSync(join(root, 'manifest.json'), '{}');
		expect(audioVersion(root)).not.toBe(versions[0]);
	} finally {
		vi.unstubAllGlobals();
		rmSync(root, { recursive: true, force: true });
	}
});
