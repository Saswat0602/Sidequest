import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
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
					'img-src': ['self', 'data:', 'blob:'],
					'media-src': ['self', 'blob:'],
					'font-src': ['self', 'data:'],
					'connect-src': ['self'],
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
});
