import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { extractKerbMetrics } from '#lib/games/kerb-racing/progression/storage.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { dashSaveDescriptor, extractDashMetrics } from '#lib/games/neon-dash/progression/save.js';
import { extractPongMetrics, parseSave } from '#lib/games/ping-pong/progression/state.js';
import {
	computeCanvasViewport,
	getCappedDevicePixelRatio,
	mapClientToLogical,
	resolveMaxCanvasDpr
} from '#lib/platform/display/canvas-viewport.js';
import { getNextPlayableGame, getRandomOtherGame } from '#lib/platform/game-catalog.js';
import { DecayShake2D, HitstopTimer } from '#lib/platform/juice/effects.js';
import { createSeededRng, getDailySeedKey, getDailySeedNumber } from '#lib/platform/seed.js';

describe('Platform viewport scaling, juice, seed & unified metrics', () => {
	it('computes capped HiDPI letterboxing metrics and clamps pointer coords accurately', () => {
		const view = computeCanvasViewport(1200, 800, { logicalWidth: 1000, logicalHeight: 620 }, 4);
		expect(view.dpr).toBe(2);
		expect(view.scaleX).toBeCloseTo(1.2, 5);
		expect(view.scaleY).toBeCloseTo(1.2, 5);
		expect(view.offsetX).toBeCloseTo(0, 5);
		expect(view.offsetY).toBeCloseTo((800 - 620 * 1.2) / 2, 5);

		const bounds = { left: 0, top: 0 } as DOMRect;
		expect(
			mapClientToLogical(-50, -50, bounds, view, { logicalWidth: 1000, logicalHeight: 620 })
		).toEqual({
			x: 0,
			y: 0
		});
		const center = mapClientToLogical(600, 400, bounds, view, {
			logicalWidth: 1000,
			logicalHeight: 620
		});
		expect(center.x).toBeCloseTo(500, 4);
		expect(center.y).toBeCloseTo(310, 4);
	});

	it('manages HitstopTimer and DecayShake2D cleanly and honors disabled toggle', () => {
		const hitstop = new HitstopTimer();
		expect(hitstop.consume(0.016)).toBe(false);
		hitstop.trigger(0.04);
		expect(hitstop.consume(0.016)).toBe(true);
		expect(hitstop.consume(0.03)).toBe(false);

		const shake = new DecayShake2D();
		shake.trigger(8);
		shake.step(0.016, true);
		expect(Math.hypot(shake.offsetX, shake.offsetY)).toBeGreaterThan(0);

		shake.step(0.016, false);
		expect(shake.offsetX).toBe(0);
		expect(shake.offsetY).toBe(0);
	});

	it('produces deterministic daily seeds per UTC date and rotates Play Next / Random games', () => {
		const date = new Date('2026-12-09T11:00:00Z');
		expect(getDailySeedKey(date)).toBe('2026-12-09');
		const s1 = getDailySeedNumber('neon-dash', date);
		const s2 = getDailySeedNumber('neon-dash', date);
		expect(s1).toBe(s2);

		const rA = createSeededRng(s1);
		const rB = createSeededRng(s1);
		expect([rA(), rA(), rA()]).toEqual([rB(), rB(), rB()]);

		const next = getNextPlayableGame('kerb-racing');
		expect(next?.slug).toBe('ping-pong');
		const rand = getRandomOtherGame('ping-pong', () => 0.99);
		expect(rand?.slug).not.toBe('ping-pong');
	});

	it('extracts unified metrics consistently across Kerb Racing, Neon Dash & Ping Pong', () => {
		const baseKerb = createDefaultCareerSave(TRACK_CATALOG);
		const kerb = {
			...baseKerb,
			records: {
				...baseKerb.records,
				'club-circuit': {
					bestLapSeconds: 42.125,
					medal: 'gold' as const,
					completedLaps: 4
				}
			}
		};
		expect(extractKerbMetrics(kerb, TRACK_CATALOG)).toEqual({
			bestScore: '00:42.125',
			stars: 3,
			unlockedLevel: 2,
			plays: 4,
			lastPlayed: null
		});

		const dash = dashSaveDescriptor.parse({
			records: { 'neon-pulse': 100, 'gravity-shift': 60 }
		});
		expect(extractDashMetrics(dash)).toEqual({
			bestScore: '100%',
			stars: 5,
			unlockedLevel: 2,
			plays: 2,
			lastPlayed: null
		});

		const pong = parseSave({
			bestRally: 19,
			winIds: ['0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210']
		});
		expect(extractPongMetrics(pong)).toEqual({
			bestScore: '19 rally',
			stars: 2,
			unlockedLevel: 1,
			plays: 2,
			lastPlayed: null
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('caps mobile DPR at <= 1.5 across portrait/landscape vs <= 2 desktop and supports matchCssSize', () => {
		vi.stubGlobal('window', {
			innerWidth: 390,
			innerHeight: 844,
			devicePixelRatio: 3,
			matchMedia: (q: string) => ({ matches: q.includes('pointer: coarse') })
		});
		expect(resolveMaxCanvasDpr()).toBe(1.5);
		expect(getCappedDevicePixelRatio()).toBe(1.5);

		vi.stubGlobal('window', {
			innerWidth: 844,
			innerHeight: 390,
			devicePixelRatio: 3,
			matchMedia: () => ({ matches: false })
		});
		expect(resolveMaxCanvasDpr()).toBe(1.5);
		expect(getCappedDevicePixelRatio()).toBe(1.5);

		vi.stubGlobal('window', {
			innerWidth: 1280,
			innerHeight: 720,
			devicePixelRatio: 3,
			matchMedia: () => ({ matches: false })
		});
		expect(resolveMaxCanvasDpr()).toBe(2);
		expect(getCappedDevicePixelRatio()).toBe(2);

		const cssView = computeCanvasViewport(
			780,
			340,
			{ logicalWidth: 960, logicalHeight: 540, matchCssSize: true },
			3
		);
		expect(cssView).toEqual({
			cssWidth: 780,
			cssHeight: 340,
			dpr: 2,
			scaleX: 1,
			scaleY: 1,
			offsetX: 0,
			offsetY: 0
		});
	});

	it('keeps Day/Night --ka-ink-muted contrast >= 4.5:1 and aligns app.html CSP script hash with vite.config.ts', () => {
		const srgb = (c: number): number => {
			const v = c / 255;
			return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
		};
		const luminance = (hex: string): number => {
			const n = Number.parseInt(hex.slice(1), 16);
			return (
				0.2126 * srgb((n >> 16) & 255) + 0.7152 * srgb((n >> 8) & 255) + 0.0722 * srgb(n & 255)
			);
		};
		const contrastRatio = (fg: string, bg: string): number => {
			const a = luminance(fg);
			const b = luminance(bg);
			return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
		};

		const css = readFileSync(resolve(process.cwd(), 'src/routes/layout.css'), 'utf8');
		const mutedMatches = [...css.matchAll(/--ka-ink-muted:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]);
		expect(mutedMatches).toHaveLength(2);
		const [dayMuted, nightMuted] = mutedMatches;
		expect(contrastRatio(dayMuted, '#ecece8')).toBeGreaterThanOrEqual(4.5);
		expect(contrastRatio(dayMuted, '#f5f5f2')).toBeGreaterThanOrEqual(4.5);
		expect(contrastRatio(nightMuted, '#242421')).toBeGreaterThanOrEqual(4.5);
		expect(contrastRatio(nightMuted, '#121211')).toBeGreaterThanOrEqual(4.5);

		const html = readFileSync(resolve(process.cwd(), 'src/app.html'), 'utf8');
		const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
		expect(scriptMatch).not.toBeNull();
		const expectedHash = `sha256-${createHash('sha256').update(scriptMatch![1]).digest('base64')}`;
		const viteCfg = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
		expect(viteCfg).toContain(expectedHash);
	});
});
