import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const AGENT_DIR = join(ROOT, '.agent');

interface HookEntryConfig {
	readonly hooks?: ReadonlyArray<{ readonly command?: string }>;
}

interface HooksFileConfig {
	readonly 'sidequest-pre-tool-guard'?: { readonly PreToolUse?: readonly HookEntryConfig[] };
	readonly 'sidequest-post-tool-audit'?: { readonly PostToolUse?: readonly HookEntryConfig[] };
}

function readHooksConfig(): HooksFileConfig {
	return JSON.parse(readFileSync(join(AGENT_DIR, 'hooks.json'), 'utf8')) as HooksFileConfig;
}

function runConfiguredHook(command: string, payload: unknown): Record<string, unknown> {
	const parts = command.trim().split(/\s+/);
	const [bin, ...args] = parts;
	if (!bin || args.length === 0) {
		throw new Error(`Invalid hook command: ${command}`);
	}
	const raw = execFileSync(bin, args, {
		cwd: ROOT,
		input: JSON.stringify(payload),
		encoding: 'utf8'
	});
	return JSON.parse(raw) as Record<string, unknown>;
}

describe('.agent PreToolUse and PostToolUse hooks', () => {
	it('parses hooks.json cleanly and enforces Side Quest pre-tool safety invariants from repo root', () => {
		const hooksConfig = readHooksConfig();
		const preCmd = hooksConfig['sidequest-pre-tool-guard']?.PreToolUse?.[0]?.hooks?.[0]?.command;
		const postCmd = hooksConfig['sidequest-post-tool-audit']?.PostToolUse?.[0]?.hooks?.[0]?.command;
		expect(preCmd).toBe('node .agent/scripts/pre-tool-guard.mjs');
		expect(postCmd).toBe('node .agent/scripts/post-tool-audit.mjs');
		if (!preCmd || !postCmd) throw new Error('Expected pre and post hook commands');

		const phaserStmt = ['import Phaser', 'from "phaser";'].join(' ');
		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: { Path: 'src/lib/games/angrybird/ui/Game.svelte', Content: phaserStmt }
				}
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'edit_file',
					args: {
						Path: 'src/lib/games/pacman/game/loop.ts',
						Replacement: 'setInterval(() => {}, 16);'
					}
				}
			}).decision
		).toBe('deny');

		const installCmd = ['npm', 'install', 'phaser'].join(' ');
		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: { name: 'run_command', args: { CommandLine: installCmd } }
			}).decision
		).toBe('ask');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: {
						Path: 'src/lib/games/pacman/progression/save.ts',
						Content: 'window.localStorage.setItem("a", "b");'
					}
				}
			}).decision
		).toBe('deny');

		const gitStageDev = ['git', 'add', 'dev/'].join(' ');
		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: { name: 'run_command', args: { CommandLine: gitStageDev } }
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: {
						Path: 'src/lib/games/pacman/game/state.ts',
						Content: 'export const x: number = 1;'
					}
				}
			}).decision
		).toBe('allow');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: {
						Path: 'src/routes/api/demo/+server.ts',
						Content: 'export function GET(x: any) { return x; }'
					}
				}
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: {
						Path: 'tests/unit/demo.test.ts',
						Content: 'const y = {} as any;'
					}
				}
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: {
						Path: 'src/lib/games/pacman/levels/stage1.ts',
						Content: 'import RAPIER from "@dimforge/rapier2d-compat"; void RAPIER;'
					}
				}
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: {
						Path: 'src/lib/games/pacman/game/sim.ts',
						Content: 'export function tick() { void fetch("/api/cheat"); }'
					}
				}
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'edit_file',
					args: {
						Path: 'src/lib/server/games/registry.ts',
						Replacement: "import { getServerConfig } from '#lib/server/config/env.js';"
					}
				}
			}).decision
		).toBe('deny');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: { name: 'run_command', args: { CommandLine: 'cat .env' } }
			}).decision
		).toBe('ask');

		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: { name: 'run_command', args: { CommandLine: 'cat .env.example' } }
			}).decision
		).toBe('allow');

		const sampleAtlasUri = ['mongodb+srv://', 'u', ':', 'p', '@c.mongodb.net/db'].join('');
		expect(
			runConfiguredHook(preCmd, {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: { Path: 'tests/unit/demo.test.ts', Content: `const u = "${sampleAtlasUri}";` }
				}
			}).decision
		).toBe('deny');
	});

	it('runs PostToolUse audit cleanly without warnings on compliant src/ modules', () => {
		const postCmd =
			readHooksConfig()['sidequest-post-tool-audit']?.PostToolUse?.[0]?.hooks?.[0]?.command;
		expect(postCmd).toBe('node .agent/scripts/post-tool-audit.mjs');
		if (!postCmd) throw new Error('Expected post hook command');
		const res = runConfiguredHook(postCmd, {
			cwd: ROOT,
			toolCall: {
				name: 'edit_file',
				args: { Path: 'src/lib/platform/audio/audio-engine.ts' }
			}
		});
		expect(res).toEqual({});
	});

	it('maintains complete .agent rules, skills, templates, and memory structure', () => {
		const requiredFiles = [
			'README.md',
			'hooks.json',
			'rules/00-core-behavior.md',
			'rules/01-tech-stack-and-architecture.md',
			'rules/02-game-loop-and-lifecycle.md',
			'rules/03-performance-and-memory.md',
			'rules/04-canvas2d.md',
			'rules/05-pixi-rapier2d.md',
			'rules/06-threejs.md',
			'rules/07-svelte-ui.md',
			'rules/08-input-audio-mobile.md',
			'rules/09-code-quality-typescript.md',
			'rules/10-security-and-scores.md',
			'rules/11-assets.md',
			'rules/12-testing-and-release.md',
			'rules/13-database-serverless.md',
			'rules/14-security-and-secrets.md',
			'skills/add-sidequest-game/SKILL.md',
			'skills/integrate-game-audio/SKILL.md',
			'skills/performance-audit/SKILL.md',
			'skills/fix-jitter-lag/SKILL.md',
			'skills/add-dependency/SKILL.md',
			'skills/optimize-assets/SKILL.md',
			'skills/new-game/SKILL.md',
			'skills/fix-bug/SKILL.md',
			'skills/release/SKILL.md',
			'templates/fixed-loop.ts',
			'templates/object-pool.ts',
			'templates/game-module.ts',
			'memory/decisions.md',
			'memory/known-issues.md'
		];
		for (const file of requiredFiles) {
			expect(existsSync(join(AGENT_DIR, file)), `Missing .agent/${file}`).toBe(true);
		}
	});
});
