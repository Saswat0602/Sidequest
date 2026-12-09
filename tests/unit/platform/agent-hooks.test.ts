import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const AGENT_DIR = join(ROOT, '.agent');

function runHook(scriptRelative: string, payload: unknown): Record<string, unknown> {
	const raw = execFileSync('node', [scriptRelative], {
		cwd: AGENT_DIR,
		input: JSON.stringify(payload),
		encoding: 'utf8'
	});
	return JSON.parse(raw) as Record<string, unknown>;
}

describe('.agent PreToolUse and PostToolUse hooks', () => {
	it('parses hooks.json cleanly and enforces Side Quest pre-tool safety invariants', () => {
		const hooksConfig = JSON.parse(readFileSync(join(AGENT_DIR, 'hooks.json'), 'utf8')) as Record<
			string,
			unknown
		>;
		expect(hooksConfig['sidequest-pre-tool-guard']).toBeDefined();
		expect(hooksConfig['sidequest-post-tool-audit']).toBeDefined();

		const phaserStmt = ['import Phaser', 'from "phaser";'].join(' ');
		expect(
			runHook('./scripts/pre-tool-guard.mjs', {
				cwd: ROOT,
				toolCall: {
					name: 'write_file',
					args: { Path: 'src/lib/games/angrybird/ui/Game.svelte', Content: phaserStmt }
				}
			}).decision
		).toBe('deny');

		expect(
			runHook('./scripts/pre-tool-guard.mjs', {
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
			runHook('./scripts/pre-tool-guard.mjs', {
				cwd: ROOT,
				toolCall: { name: 'run_command', args: { CommandLine: installCmd } }
			}).decision
		).toBe('ask');

		expect(
			runHook('./scripts/pre-tool-guard.mjs', {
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
			runHook('./scripts/pre-tool-guard.mjs', {
				cwd: ROOT,
				toolCall: { name: 'run_command', args: { CommandLine: gitStageDev } }
			}).decision
		).toBe('deny');

		expect(
			runHook('./scripts/pre-tool-guard.mjs', {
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
	});

	it('runs PostToolUse audit cleanly without warnings on compliant src/ modules', () => {
		const res = runHook('./scripts/post-tool-audit.mjs', {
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
