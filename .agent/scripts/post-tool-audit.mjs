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

if (/public\/audio\//.test(contents)) {
	warnings.push('Use /audio/... served from static/audio/ instead of public/audio/.');
}

if (
	relPath.endsWith('.svelte') &&
	/\brequestAnimationFrame\s*\(/.test(contents) &&
	!/\bcancelAnimationFrame\s*\(/.test(contents)
) {
	warnings.push('requestAnimationFrame detected without cancelAnimationFrame cleanup on unmount.');
}

if (
	/\bsetPixelRatio\s*\(\s*(?:window\.)?devicePixelRatio/.test(contents) &&
	!/Math\.min\s*\([^)]*devicePixelRatio/.test(contents)
) {
	warnings.push('Cap devicePixelRatio at <= 2 with Math.min(window.devicePixelRatio || 1, 2).');
}

if (/\bnew\s+THREE\.WebGLRenderer\s*\(/.test(contents) && !/\.dispose\s*\(\)/.test(contents)) {
	warnings.push('THREE.WebGLRenderer detected without dispose() cleanup.');
}

if (
	/window\.addEventListener\s*\(/.test(contents) &&
	!/window\.removeEventListener\s*\(/.test(contents)
) {
	warnings.push('window.addEventListener detected without matching removeEventListener cleanup.');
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
