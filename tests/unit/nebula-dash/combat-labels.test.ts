import { afterEach, expect, it, vi } from 'vitest';

const font = vi.hoisted(() => ({ install: vi.fn(), uninstall: vi.fn() }));

vi.mock('pixi.js', () => ({
	BitmapFont: font,
	BitmapText: class {
		text = '';
		tint = 0xffffff;
		visible = false;
		alpha = 1;
		anchor = { set: vi.fn() };
		scale = { set: vi.fn() };
		position = { set: vi.fn() };
	},
	Container: class {
		readonly children: unknown[] = [];
		addChild(child: unknown): void {
			this.children.push(child);
		}
	}
}));

import { BitmapText } from 'pixi.js';
import {
	acquireCombatLabelFont,
	COMBAT_LABEL_CHARS,
	NebulaCombatLabels
} from '#lib/games/nebula-dash/renderer/pixi-labels.js';

afterEach(() => vi.clearAllMocks());

it('renders simultaneous labels with individual tints and reuses their styling after activation', () => {
	const labels = new NebulaCombatLabels();
	const [first, second] = labels.layer.children;
	if (!(first instanceof BitmapText) || !(second instanceof BitmapText)) {
		throw new Error('Expected pooled bitmap labels.');
	}
	const scaleFirst = vi.spyOn(first.scale, 'set');
	const scaleSecond = vi.spyOn(second.scale, 'set');
	const baseline = {
		active: true,
		x: 12,
		y: 18,
		prevY: 20,
		vy: -44,
		life: 0.8,
		maxLife: 0.85,
		scale: 1.3
	};
	const score = { ...baseline, color: '#d49a4c', text: '+50' };
	const shield = { ...baseline, color: '#7caae0', text: 'SHIELD DOWN' };
	labels.update([score, shield], 0.5);
	labels.update([{ ...score, y: 15, life: 0.3 }, shield], 0.5);
	expect(first).toMatchObject({ text: '+50', tint: 0xd49a4c, visible: true });
	expect(second).toMatchObject({ text: 'SHIELD DOWN', tint: 0x7caae0, visible: true });
	expect(scaleFirst).toHaveBeenCalledExactlyOnceWith(1.3);
	expect(scaleSecond).toHaveBeenCalledExactlyOnceWith(1.3);
	labels.update([{ ...score, active: false }, shield], 1);
	expect(first.visible).toBe(false);
	expect(second.tint).toBe(0x7caae0);
});

it('keeps the font installed until its last scene releases it', () => {
	const releaseFirst = acquireCombatLabelFont();
	const releaseSecond = acquireCombatLabelFont();
	try {
		expect(font.install).toHaveBeenCalledOnce();
		releaseFirst();
		releaseFirst();
		expect(font.uninstall).not.toHaveBeenCalled();
	} finally {
		releaseFirst();
		releaseSecond();
	}
	expect(font.uninstall).toHaveBeenCalledExactlyOnceWith('NebulaCombatLabels');
});

it('includes glyphs required for GRAZE!, PARRY!, crits, and SHD pickups', () => {
	for (const ch of ['!', '◈', '+', '-', '×', '%', ' ']) {
		expect(COMBAT_LABEL_CHARS).toContain(ch);
	}
});
