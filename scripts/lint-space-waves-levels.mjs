import fs from 'node:fs';
import path from 'node:path';

/**
 * @typedef {{ id?: string, type: string, x: number, y: number, w?: number, h?: number, count?: number }} Obstacle
 * @typedef {{ id: string, worldId: string, difficulty: string, speedTier: number, allowSafeSlide: boolean, lengthBlocks: number, spawnY: number, obstacles: Obstacle[] }} LevelJson
 * @typedef {{ id: string, widthBlocks: number, entryHalfGap: number, exitHalfGap: number }} ChunkJson
 */

const LEVELS_DIR = path.resolve('src/lib/games/space-waves/levels');
const WORLD_DIRS = ['world1', 'world2', 'world3', 'special'];
/** @type {Record<number, number>} */
const SPEED_TIERS = { 0.5: 8.372, 1: 10.386, 2: 12.914, 3: 15.6, 4: 19.2 };
/** @type {Record<string, number>} */
const MIN_GAP = { green: 2.5, yellow: 1.9, orange: 1.4, red: 0.95, purple: 0.9 };
const FATAL_CORE_D = 0.28;
const WORLD_FLOOR_Y = 0.5;
const WORLD_CEILING_Y = 11.5;

/** @param {string} raw @returns {unknown} */
function parseJson(raw) {
	return JSON.parse(raw);
}

/** @param {LevelJson} level */
function lintOne(level) {
	/** @type {string[]} */
	const errors = [];
	const vx = SPEED_TIERS[level.speedTier];
	if (!vx) errors.push(`invalid speedTier: ${level.speedTier}`);
	if (level.lengthBlocks < 40) errors.push('lengthBlocks < 40');
	if (level.spawnY <= WORLD_FLOOR_Y || level.spawnY >= WORLD_CEILING_Y) {
		errors.push('spawnY out of bounds');
	}
	if (level.worldId === 'world3' && level.allowSafeSlide !== false) {
		errors.push('world3 must disable safe sliding');
	}

	let minGap = WORLD_CEILING_Y - WORLD_FLOOR_Y;
	const solids = level.obstacles.filter((o) => o.type === 'block' || o.type === 'slope45');
	for (let i = 0; i < solids.length; i += 1) {
		const a = solids[i];
		const aMinX = a.x;
		const aMaxX = a.x + (a.w ?? 1);
		const aMinY = a.y;
		const aMaxY = a.y + (a.h ?? 1);
		for (let j = i + 1; j < solids.length; j += 1) {
			const b = solids[j];
			const bMinX = b.x;
			const bMaxX = b.x + (b.w ?? 1);
			if (bMaxX <= aMinX + 0.05 || bMinX >= aMaxX - 0.05) continue;
			const bMinY = b.y;
			const bMaxY = b.y + (b.h ?? 1);
			const gap = Math.max(bMinY - aMaxY, aMinY - bMaxY);
			if (gap > 0 && gap < minGap) minGap = gap;
		}
	}

	const required = MIN_GAP[level.difficulty] ?? 0.9;
	if (minGap < required) {
		errors.push(`minGap ${minGap.toFixed(2)} < ${required.toFixed(2)} for ${level.difficulty}`);
	}

	for (const o of level.obstacles) {
		if (o.type === 'spikeStrip') {
			const c = /** @type {{ count?: number }} */ (o).count ?? 3;
			if (c < 1 || c > 16) errors.push(`spikeStrip ${o.id} invalid count ${c}`);
		}
	}

	const safeVx = vx || 10.386;
	const duration = level.lengthBlocks / safeVx;
	const turnMs = Math.max(0, ((minGap - FATAL_CORE_D * Math.SQRT2) / (2 * safeVx)) * 1000);
	const cps = safeVx / Math.max(0.05, minGap - FATAL_CORE_D);
	return { id: level.id, difficulty: level.difficulty, duration, minGap, turnMs, cps, errors };
}

let totalErrors = 0;
let classicCount = 0;

for (const dir of WORLD_DIRS) {
	const fullDir = path.join(LEVELS_DIR, dir);
	if (!fs.existsSync(fullDir)) continue;
	const files = fs
		.readdirSync(fullDir)
		.filter((f) => f.endsWith('.json'))
		.sort();
	for (const file of files) {
		const level = /** @type {LevelJson} */ (
			parseJson(fs.readFileSync(path.join(fullDir, file), 'utf8'))
		);
		const report = lintOne(level);
		classicCount += 1;
		const status = report.errors.length === 0 ? 'OK' : 'FAIL';
		console.log(
			`[${status}] ${report.id.padEnd(6)} ${report.difficulty.padEnd(6)} dur=${report.duration.toFixed(1)}s gap=${report.minGap.toFixed(2)} turn=${report.turnMs.toFixed(0)}ms cps=${report.cps.toFixed(1)}`
		);
		for (const err of report.errors) {
			totalErrors += 1;
			console.error(`   -> ${err}`);
		}
	}
}

const chunksPath = path.join(LEVELS_DIR, 'endless-chunks.json');
const chunks = /** @type {ChunkJson[]} */ (parseJson(fs.readFileSync(chunksPath, 'utf8')));
for (const c of chunks) {
	if (c.widthBlocks < 16 || c.widthBlocks > 32) {
		totalErrors += 1;
		console.error(`[FAIL] chunk ${c.id}: widthBlocks=${c.widthBlocks} out of [16, 32]`);
	}
	if (c.entryHalfGap < 1.0 || c.exitHalfGap < 1.0) {
		totalErrors += 1;
		console.error(`[FAIL] chunk ${c.id}: halfGap < 1.0`);
	}
}

console.log(
	`\nSpace Waves Lint Summary: ${classicCount} Classic levels, ${chunks.length} Endless chunks, ${totalErrors} error(s).`
);
process.exit(totalErrors === 0 ? 0 : 1);
