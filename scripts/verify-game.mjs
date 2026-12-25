import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * @param {string | undefined} slug
 * @param {(p: string) => boolean} [exists]
 * @returns {{ slug: string; gameDir: string; unitTargets: string[]; e2eTargets: string[]; lintTargets: string[] }}
 */
export function resolveGameVerifyTargets(slug, exists = fs.existsSync) {
	if (!slug || !SLUG_PATTERN.test(slug)) {
		throw new Error(
			`Invalid game slug "${slug ?? ''}". Use lowercase kebab-case (e.g., nebula-dash).`
		);
	}
	const gameDir = path.join('src/lib/games', slug);
	if (!exists(gameDir)) {
		throw new Error(`Game directory not found: ${gameDir}`);
	}
	/** @type {string[]} */
	const unitTargets = [];
	const gameUnitDir = path.join('tests/unit', slug);
	if (exists(gameUnitDir)) unitTargets.push(gameUnitDir);
	const pluginUnitTest = path.join('tests/unit/server', `${slug}-plugin.test.ts`);
	if (exists(pluginUnitTest)) unitTargets.push(pluginUnitTest);

	/** @type {string[]} */
	const e2eTargets = [];
	const gameE2eDir = path.join('tests/e2e', slug);
	if (exists(gameE2eDir)) e2eTargets.push(gameE2eDir);

	const lintTargets = [gameDir, ...unitTargets, ...e2eTargets];
	const pluginFile = path.join('src/lib/server/games', `${slug}-plugin.ts`);
	if (exists(pluginFile)) lintTargets.push(pluginFile);

	return { slug, gameDir, unitTargets, e2eTargets, lintTargets };
}

/**
 * @param {string} label
 * @param {string} command
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} [env]
 */
function runStep(label, command, args, env = process.env) {
	console.log(`\n[verify:game] ${label}`);
	const result = spawnSync(command, args, {
		stdio: 'inherit',
		shell: false,
		env
	});
	if (result.status !== 0) {
		process.exit(result.status ?? 1);
	}
}

function main() {
	const rawArgs = process.argv.slice(2);
	const flags = new Set(rawArgs.filter((a) => a.startsWith('--')));
	const slug = rawArgs.find((a) => !a.startsWith('--'));
	const allBrowsers = flags.has('--all-browsers');
	const withHub = flags.has('--with-hub');
	const unitOnly = flags.has('--unit-only');
	const skipE2e = flags.has('--skip-e2e') || unitOnly;

	if (!slug || flags.has('--help')) {
		console.log(
			'Usage: npm run verify:game -- <slug> [--all-browsers] [--with-hub] [--skip-e2e] [--unit-only]'
		);
		process.exit(slug ? 0 : 1);
	}

	const targets = resolveGameVerifyTargets(slug);
	/** @type {NodeJS.ProcessEnv} */
	const guestEnv = {
		...process.env,
		TEST_MONGODB_URI: '',
		MONGODB_URI: '',
		SMTP_HOST: '',
		DISABLED_GAMES: '',
		REQUIRE_MONGO_INTEGRATION: ''
	};

	runStep('svelte-check', 'npm', ['run', 'check']);
	runStep('prettier (scoped)', 'npx', ['prettier', '--check', ...targets.lintTargets]);
	runStep('eslint (scoped)', 'npx', ['eslint', ...targets.lintTargets]);

	if (targets.unitTargets.length > 0) {
		runStep(`vitest (${slug})`, 'npx', ['vitest', 'run', ...targets.unitTargets]);
	}

	if (!skipE2e && targets.e2eTargets.length > 0) {
		const pwTargets = withHub
			? [...targets.e2eTargets, 'tests/e2e/hub.spec.ts']
			: targets.e2eTargets;
		const pwArgs = ['playwright', 'test', ...pwTargets];
		if (!allBrowsers) pwArgs.push('--project=chromium');
		runStep(
			`playwright (${slug}${allBrowsers ? ', all browsers' : ', chromium'})`,
			'npx',
			pwArgs,
			guestEnv
		);
		runStep('check:chunks', 'npm', ['run', 'check:chunks']);
	} else if (!unitOnly) {
		runStep('build', 'npm', ['run', 'build']);
		runStep('check:chunks', 'npm', ['run', 'check:chunks']);
	}

	console.log(`\n[verify:game] Passed for "${slug}".`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
	main();
}
