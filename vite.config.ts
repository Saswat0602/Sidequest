import { audioVersion } from './scripts/audio-version.js';
import { replayWorkerPlugin } from './scripts/replay-worker-plugin.js';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';

type CdnPort = '' | `:${number}`;
type CdnOrigin =
	| `https://${string}.${string}${CdnPort}`
	| `http://${string}.${string}${CdnPort}`
	| `https://localhost${CdnPort}`
	| `http://localhost${CdnPort}`;

function resolveAllowedCdnOrigin(rawUrl: string | undefined): CdnOrigin | null {
	const trimmed = rawUrl?.trim();
	if (!trimmed) return null;
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
		const portNum = parsed.port ? Number(parsed.port) : null;
		if (portNum !== null && (!Number.isInteger(portNum) || portNum <= 0)) return null;
		const port: CdnPort = portNum === null ? '' : `:${portNum}`;
		if (parsed.hostname === 'localhost') {
			return parsed.protocol === 'https:' ? `https://localhost${port}` : `http://localhost${port}`;
		}
		const dot = parsed.hostname.indexOf('.');
		if (dot <= 0 || dot >= parsed.hostname.length - 1) return null;
		const left = parsed.hostname.slice(0, dot);
		const right = parsed.hostname.slice(dot + 1);
		return parsed.protocol === 'https:'
			? `https://${left}.${right}${port}`
			: `http://${left}.${right}${port}`;
	} catch {
		return null;
	}
}

function serveRapierWasm(): Plugin {
	return {
		name: 'sidequest-rapier-wasm',
		enforce: 'pre',
		// Dev dependency prebundling would hide the original package entry from the transform.
		config: () => ({ optimizeDeps: { exclude: ['@dimforge/rapier2d-compat'] } }),
		transform(code, id) {
			const [filename] = id.split('?');
			if (!filename?.endsWith('/@dimforge/rapier2d-compat/dist/rapier.mjs')) return;
			// The compat entry sends embedded bytes to wasm-bindgen, which also accepts a URL.
			const embeddedWasm = /module_or_path:\w+\.toByteArray\("AGFzbQ[A-Za-z0-9+/]+=*"\)\.buffer/g;
			if ([...code.matchAll(embeddedWasm)].length !== 1) {
				this.error('Rapier changed its WASM initializer. Review the separate WASM build.');
			}
			return {
				code:
					'import rapierWasmUrl from "./rapier_wasm2d_bg.wasm?url";\n' +
					code.replace(embeddedWasm, 'module_or_path:rapierWasmUrl'),
				map: null
			};
		}
	};
}

function externalizeThreeDraco(): Plugin {
	return {
		name: 'sidequest-externalize-three-draco',
		enforce: 'pre',
		transform(code, id) {
			const [filename] = id.split('?');
			if (!filename?.endsWith('/three/examples/jsm/loaders/DRACOLoader.js')) return;
			// DRACOLoader embeds top-level new URL(...) references that duplicate ~1.5 MB into _app/immutable/assets/.
			// Redirect them to static/draco/gltf/ so decoders load lazily only when a Draco .glb is fetched.
			const replaced = code
				.replaceAll(
					"new URL( '../libs/draco/draco_decoder.wasm', import.meta.url ).toString()",
					"'/draco/gltf/draco_decoder.wasm'"
				)
				.replaceAll(
					"new URL( '../libs/draco/draco_wasm_wrapper.js', import.meta.url ).toString()",
					"'/draco/gltf/draco_wasm_wrapper.js'"
				)
				.replaceAll(
					"new URL( '../libs/draco/draco_decoder.js', import.meta.url ).toString()",
					"'/draco/gltf/draco_decoder.js'"
				)
				.replaceAll(
					"new URL( '../libs/draco/gltf/draco_wasm_wrapper.js', import.meta.url ).toString()",
					"'/draco/gltf/draco_wasm_wrapper.js'"
				)
				.replaceAll(
					"new URL( '../libs/draco/gltf/draco_decoder.wasm', import.meta.url ).toString()",
					"'/draco/gltf/draco_decoder.wasm'"
				);
			if (replaced === code) {
				this.error(
					'Three.js DRACOLoader changed its decoder URL layout. Review externalizeThreeDraco().'
				);
			}
			return { code: replaced, map: null };
		}
	};
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), 'VITE_');
	const carModelsOrigin = resolveAllowedCdnOrigin(
		env.VITE_CAR_MODELS_URL || process.env.VITE_CAR_MODELS_URL
	);
	const extraOrigins = carModelsOrigin ? [carModelsOrigin] : [];

	return {
		define: { __SQ_AUDIO_VERSION__: JSON.stringify(audioVersion('static/audio')) },
		plugins: [
			serveRapierWasm(),
			externalizeThreeDraco(),
			replayWorkerPlugin(),
			tailwindcss(),
			sveltekit({
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},

				// Pin Node 24 serverless functions in iad1 so MongoDB TCP pooling and SMTP stay co-located.
				adapter: adapter({
					runtime: 'nodejs24.x',
					regions: ['iad1']
				}),

				csp: {
					mode: 'auto',
					directives: {
						'default-src': ['self'],
						'script-src': [
							'self',
							'wasm-unsafe-eval',
							'sha256-lxY1VcMLP8jX0qeckh6OnYO3uV3LEtVx+99ITyhlskI='
						],
						'style-src': ['self', 'unsafe-inline'],
						'img-src': ['self', 'data:', 'blob:', ...extraOrigins],
						'media-src': ['self', 'blob:'],
						'font-src': ['self', 'data:'],
						'connect-src': ['self', 'blob:', ...extraOrigins],
						'worker-src': ['self', 'blob:'],
						'object-src': ['none'],
						'base-uri': ['self'],
						'form-action': ['self', 'https://accounts.google.com'],
						'frame-ancestors': ['none']
					}
				}
			})
		],
		build: {
			rolldownOptions: {
				output: {
					codeSplitting: {
						groups: [
							{
								name: 'vendor-three-core',
								test: /[\\/]node_modules[\\/]three[\\/]build[\\/]/,
								maxSize: 380_000,
								priority: 20
							},
							{
								name: 'vendor-three',
								test: /[\\/]node_modules[\\/]three[\\/]/,
								maxSize: 380_000,
								priority: 10
							},
							{
								name: 'vendor-rapier2d',
								test: /[\\/]node_modules[\\/]@dimforge[\\/]rapier2d-compat[\\/]/,
								priority: 25
							}
						]
					}
				}
			}
		}
	};
});
