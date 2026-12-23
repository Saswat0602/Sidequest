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
		include: ['tests/integration/**/*.test.ts'],
		testTimeout: 30_000,
		hookTimeout: 30_000
	}
});
