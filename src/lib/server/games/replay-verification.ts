import { Worker } from 'node:worker_threads';
import source from 'virtual:sidequest-replay-worker';
import type { StageId } from '#lib/games/neon-dash/game/stages.js';

export interface ReplayJob {
	readonly version: number;
	readonly seed: string;
	readonly stage: StageId;
	readonly events: readonly number[];
}

const entry = new URL('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
let active = 0;

export async function runReplayJob(job: ReplayJob, timeoutMs = 500): Promise<number | null> {
	if (active >= 2) throw new Error('Replay workers busy');
	active++;
	try {
		const worker = new Worker(entry, {
			workerData: job,
			execArgv: [],
			resourceLimits: { maxOldGenerationSizeMb: 32 }
		});
		let timer: ReturnType<typeof setTimeout> | undefined;
		try {
			return await new Promise<number | null>((resolve, reject) => {
				timer = setTimeout(() => reject(new Error('Replay worker timeout')), timeoutMs);
				worker.once('error', reject);
				worker.once('exit', () => reject(new Error('Replay worker stopped')));
				worker.once('message', (value: unknown) =>
					resolve(typeof value === 'number' ? value : null)
				);
			});
		} finally {
			clearTimeout(timer);
			await worker.terminate();
		}
	} finally {
		active--;
	}
}
