import { replayWorkerPlugin } from './scripts/replay-worker-plugin.js';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [replayWorkerPlugin()],
	resolve: {
		alias: {
			'#lib': path.resolve(import.meta.dirname, 'src/lib')
		}
	},
	test: {
		environment: 'node',
		include: ['tests/unit/**/*.test.ts'],
		coverage: {
			provider: 'v8',
			reportsDirectory: './coverage',
			reporter: ['text', 'text-summary'],
			include: [
				'src/lib/server/**/*.ts',
				'src/lib/platform/**/*.ts',
				'src/lib/games/*/{game,physics,ai,track,progression}/*.ts'
			],
			exclude: ['**/*.svelte', '**/*.svelte.ts', '**/*.d.ts'],
			thresholds: {
				lines: 78,
				statements: 75,
				functions: 72,
				branches: 65
			}
		}
	}
});
