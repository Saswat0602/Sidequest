import fs from 'node:fs';
import path from 'node:path';

function readStdin() {
	try {
		return JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {
		return null;
	}
}

const payload = readStdin();
const args = payload?.toolCall?.args || {};
const cwd = payload?.cwd || process.cwd();
const targetPath = args.Path;

if (!payload || payload.error || typeof targetPath !== 'string' || !targetPath) {
	process.stdout.write('{}');
	process.exit(0);
}

const resolved = path.isAbsolute(targetPath) ? targetPath : path.resolve(cwd, targetPath);
const relPath = path.relative(cwd, resolved).replace(/\\/g, '/');

if (!relPath.startsWith('src/') || !(relPath.endsWith('.ts') || relPath.endsWith('.svelte'))) {
	process.stdout.write('{}');
	process.exit(0);
}

let contents = '';
try {
	contents = fs.readFileSync(resolved, 'utf8');
} catch {
	process.stdout.write('{}');
	process.exit(0);
}

const warnings = [];
const gameSource = relPath.startsWith('src/lib/games/');
const playSurfaceSource = gameSource || relPath === 'src/lib/platform/display/canvas-viewport.ts';

if (/public\/audio\//.test(contents)) {
	warnings.push('Use /audio/... served from static/audio/ instead of public/audio/.');
}

if (/from\s+['"]\$env\/dynamic\/private['"]/.test(contents)) {
	warnings.push(
		'Import server env from $app/env/private defined in src/env.ts instead of $env/dynamic/private. See .agent/rules/09-code-quality-typescript.md.'
	);
}

if (relPath !== 'src/lib/server/db/index-specs.js' && /\.createIndex\s*\(/.test(contents)) {
	warnings.push(
		'Runtime createIndex() inside src/ is forbidden; add index specs in src/lib/server/db/index-specs.js only. See .agent/rules/13-database-serverless.md.'
	);
}

if (
	(gameSource || relPath.endsWith('.svelte')) &&
	/\brequestAnimationFrame\s*\(/.test(contents) &&
	!/\bcancelAnimationFrame\s*\(/.test(contents)
) {
	warnings.push('requestAnimationFrame detected without cancelAnimationFrame cleanup on unmount.');
}

if (/\bsetPixelRatio\s*\(\s*(?:window\.)?devicePixelRatio\b/.test(contents)) {
	warnings.push(
		'Cap renderer DPR at 2 on desktop and 1.5 on mobile. See .agent/rules/04-canvas2d.md.'
	);
}

if (
	playSurfaceSource &&
	/\bMath\.min\s*\(\s*(?:window\.)?devicePixelRatio(?:\s*\|\|\s*1)?\s*,\s*2\s*\)/.test(contents)
) {
	warnings.push(
		'Check that the desktop DPR limit has a separate mobile limit of 1 to 1.5. See .agent/rules/04-canvas2d.md.'
	);
}

if (
	gameSource &&
	relPath.endsWith('.svelte') &&
	/\(pointer:\s*coarse\)|\b(?:ontouchstart|maxTouchPoints)\b/.test(contents) &&
	!/\bpointerType\b/.test(contents)
) {
	warnings.push(
		'If capability detection controls touch UI, switch automatic reveal to a real touch pointer event. See .agent/rules/08-input-audio-mobile.md.'
	);
}

if (/\bnew\s+(?:THREE\.)?WebGLRenderer\s*\(/.test(contents) && !/\.dispose\s*\(\)/.test(contents)) {
	warnings.push('WebGLRenderer detected without dispose() cleanup.');
}

if (
	/window\.addEventListener\s*\(/.test(contents) &&
	!/window\.removeEventListener\s*\(/.test(contents) &&
	!/\.abort\s*\(/.test(contents)
) {
	warnings.push('window.addEventListener detected without matching removeEventListener cleanup.');
}

if (
	/document\.addEventListener\s*\(/.test(contents) &&
	!/document\.removeEventListener\s*\(/.test(contents) &&
	!/\.abort\s*\(/.test(contents)
) {
	warnings.push('document.addEventListener detected without matching removeEventListener cleanup.');
}

if (warnings.length === 0) {
	process.stdout.write('{}');
	process.exit(0);
}

process.stdout.write(
	JSON.stringify({
		overwriteResult: `Updated ${relPath}. [PostToolUse Audit Warning]: ${warnings.join(' | ')}`
	})
);
