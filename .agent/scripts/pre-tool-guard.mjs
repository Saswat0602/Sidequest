import fs from 'node:fs';
import path from 'node:path';

function readStdin() {
	try {
		return JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {
		return null;
	}
}

function respond(decision, reason) {
	const out = reason ? { decision, reason } : { decision };
	process.stdout.write(JSON.stringify(out));
}

function collectWrittenSnippets(args) {
	if (!args || typeof args !== 'object') return [];
	const snippets = [];
	if (typeof args.Content === 'string') snippets.push(args.Content);
	if (typeof args.Replacement === 'string') snippets.push(args.Replacement);
	if (Array.isArray(args.Edits)) {
		for (const item of args.Edits) {
			if (item && typeof item.Replacement === 'string') {
				snippets.push(item.Replacement);
			}
		}
	}
	return snippets;
}

function normalizeRel(targetPath, cwd) {
	if (typeof targetPath !== 'string' || !targetPath) return '';
	const resolved = path.isAbsolute(targetPath)
		? targetPath
		: path.resolve(cwd || process.cwd(), targetPath);
	const root = cwd || process.cwd();
	return path.relative(root, resolved).replace(/\\/g, '/');
}

const payload = readStdin();
const toolName = payload?.toolCall?.name || '';
const args = payload?.toolCall?.args || {};
const cwd = payload?.cwd || process.cwd();

if (toolName === 'run_command') {
	const cmd = String(args.CommandLine || '');
	if (/\bgit\s+add\b[^|;&]*\bdev(\/|\s|$)/i.test(cmd)) {
		respond(
			'deny',
			'Blocked by Side Quest hook: dev/ is untracked and gitignored. Place shippable assets in static/ or src/lib/.'
		);
		process.exit(0);
	}
	if (/\b(npm\s+(install|i|add)|pnpm\s+add|yarn\s+add|bun\s+add)\b/i.test(cmd)) {
		respond(
			'ask',
			'Installing new dependencies requires explaining the benefit and getting user confirmation.'
		);
		process.exit(0);
	}
	if (
		/\b(cat|head|tail|less|more|bat|sed|awk|grep)\b[^|;&\n]*\s\.env(?:\.local|\.production)?(?:\s|$)/i.test(
			cmd
		)
	) {
		respond('ask', 'Reading raw .env secret files requires explicit confirmation.');
		process.exit(0);
	}
	if (/\bgit\s+(reset\s+--hard|push\s+(-f|--force)\b)|\brm\s+-rf\s+\/(\s|$)/i.test(cmd)) {
		respond('ask', 'Destructive git/filesystem operation requires explicit confirmation.');
		process.exit(0);
	}
	respond('allow');
	process.exit(0);
}

if (toolName === 'write_file' || toolName === 'edit_file') {
	const relPath = normalizeRel(args.Path, cwd);

	if (relPath === '.env' || relPath.startsWith('.env.local')) {
		respond('ask', 'Editing environment secrets file (.env) requires confirmation.');
		process.exit(0);
	}

	if (relPath.startsWith('src/') && (relPath.endsWith('.ts') || relPath.endsWith('.svelte'))) {
		const text = collectWrittenSnippets(args).join('\n');

		if (/from\s+['"](react|react-dom|@react-three\/[^'"]+|phaser)['"]/.test(text)) {
			respond(
				'deny',
				`Blocked by Side Quest engine hook on ${relPath}: do not import React, R3F, or Phaser. Use Svelte 5 + Canvas 2D / PixiJS+Rapier2D / Three.js.`
			);
			process.exit(0);
		}
	}

	if (
		(relPath.startsWith('src/') || relPath.startsWith('tests/')) &&
		(relPath.endsWith('.ts') || relPath.endsWith('.svelte'))
	) {
		const text = collectWrittenSnippets(args).join('\n');

		if (/@ts-ignore\b|@ts-nocheck\b|\beslint-disable\b|:\s*any\b|\bas\s+any\b|<any>/.test(text)) {
			respond(
				'deny',
				`Blocked by Side Quest type-safety hook on ${relPath}: zero any, @ts-ignore, or eslint-disable allowed.`
			);
			process.exit(0);
		}

		if (
			/mongodb(?:\+srv)?:\/\/[^/\s<>]+:[^@\s<>]+@[^\s'"]*\.mongodb\.net/i.test(text)
		) {
			respond(
				'deny',
				`Blocked by Side Quest secret hook on ${relPath}: do not place .mongodb.net credential URIs in source or tests. Use RFC 2606 domains (cluster.example.invalid) in synthetic tests.`
			);
			process.exit(0);
		}

		if (/mongodb(?:\+srv)?:\/\/[^/\s<>]+:[^@\s<>]+@[^\s'"]*\.mongodb\.net/i.test(text)) {
			respond(
				'deny',
				`Blocked by Side Quest secret hook on ${relPath}: do not place .mongodb.net credential URIs in source or tests. Use RFC 2606 domains (cluster.example.invalid) in synthetic tests.`
			);
			process.exit(0);
		}
	}

	if (relPath.startsWith('src/lib/') && (relPath.endsWith('.ts') || relPath.endsWith('.svelte'))) {
		const text = collectWrittenSnippets(args).join('\n');

		if (
			/^src\/lib\/games\/[^/]+\/(progression|game|ui)\//.test(relPath) &&
			/\blocalStorage\b/.test(text)
		) {
			respond(
				'deny',
				`Blocked by Side Quest guest-isolation hook on ${relPath}: game state must use sessionStorage via createAccountStateController (never localStorage).`
			);
			process.exit(0);
		}

		if (
			/^src\/lib\/games\/[^/]+\/(game|physics|ai|renderer)\//.test(relPath) &&
			/\bsetInterval\s*\(/.test(text)
		) {
			respond(
				'deny',
				`Blocked by Side Quest game-loop hook on ${relPath}: never use setInterval for gameplay timing; use FixedStepAccumulator + requestAnimationFrame.`
			);
			process.exit(0);
		}

		if (
			relPath === 'src/lib/server/games/registry.ts' &&
			/\$app\/env\/|#lib\/server\/(?:config|db)\//.test(text)
		) {
			respond(
				'deny',
				`Blocked by Side Quest registry-isolation hook on ${relPath}: keep registry.ts static/pure; put env or MongoDB checks in availability.ts.`
			);
			process.exit(0);
		}

		if (
			/^src\/lib\/games\/[^/]+\/(track|physics|ai|game|levels)\//.test(relPath) &&
			!relPath.endsWith('.svelte.ts') &&
			(/from\s+['"](three|pixi\.js|@dimforge\/rapier[^'"]+|svelte)['"]/.test(text) ||
				/\b(window|document|localStorage|sessionStorage)\b|\b(fetch|requestAnimationFrame)\s*\(/.test(
					text
				))
		) {
			respond(
				'deny',
				`Blocked by Side Quest pure-simulation hook on ${relPath}: simulation modules cannot import three/pixi/rapier/svelte or access window/document/storage/fetch/RAF.`
			);
			process.exit(0);
		}
	}
}

respond('allow');
