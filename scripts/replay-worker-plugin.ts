import path from 'node:path';
import { build, type Plugin } from 'vite';

// Embed the same pure simulation in Node workers in dev, Vitest and the serverless bundle.
export function replayWorkerPlugin(): Plugin {
	const id = 'virtual:sidequest-replay-worker';
	return {
		name: 'sidequest-replay-worker',
		resolveId(source) {
			if (source === id) return '\0' + id;
		},
		async load(source) {
			if (source !== '\0' + id) return;
			const result = await build({
				configFile: false,
				logLevel: 'error',
				publicDir: false,
				resolve: { alias: { '#lib': path.resolve('src/lib') } },
				build: {
					ssr: path.resolve('src/lib/server/games/replay-worker.ts'),
					write: false,
					minify: false
				}
			});
			if ('close' in result) throw new Error('Unexpected worker watch build.');
			const output = Array.isArray(result) ? result[0] : result;
			const chunk = output.output[0];
			if (chunk.type !== 'chunk' || output.output.length !== 1)
				throw new Error('Expected one replay worker chunk.');
			for (const file of chunk.moduleIds) this.addWatchFile(file);
			return 'export default ' + JSON.stringify(chunk.code);
		}
	};
}
