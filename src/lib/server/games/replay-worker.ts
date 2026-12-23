import { parentPort, workerData } from 'node:worker_threads';
import { replayDashRun } from '#lib/games/neon-dash/game/run.js';
import type { ReplayJob } from './replay-verification.js';

const job = workerData as ReplayJob;
// Version 1 uses fixed stages. The signed seed identifies this attempt without changing stage geometry.
const run = job.version === 1 && job.seed ? replayDashRun(job.stage, job.events) : null;
parentPort?.postMessage(run && run.status !== 'running' ? run.percent : null);
