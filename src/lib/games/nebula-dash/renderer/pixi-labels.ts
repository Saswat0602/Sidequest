import { BitmapFont, BitmapText, Container } from 'pixi.js';
import { FLOATING_TEXT_CAP } from '#lib/games/nebula-dash/game/pools.js';
import type { FloatingTextSlot } from '#lib/games/nebula-dash/game/types.js';
import { hexToPixiColor } from '#lib/games/nebula-dash/renderer/palette.js';
import { lerpNum } from '#lib/games/nebula-dash/renderer/pixi-fx.js';

const LABEL_FONT = 'NebulaCombatLabels';
const LABEL_SIZE = 15;
let fontUsers = 0;

export const COMBAT_LABEL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 +-!◈·/:%.×';

export function acquireCombatLabelFont(): () => void {
	if (fontUsers === 0) {
		BitmapFont.install({
			name: LABEL_FONT,
			chars: COMBAT_LABEL_CHARS,
			resolution: 2,
			skipKerning: true,
			style: {
				fontFamily: 'system-ui, -apple-system, sans-serif',
				fontSize: LABEL_SIZE,
				fontWeight: '700',
				fill: 0xffffff,
				stroke: { color: 0x0b0e11, width: 3 }
			}
		});
	}
	fontUsers += 1;
	let released = false;
	return () => {
		if (released) return;
		released = true;
		fontUsers -= 1;
		if (fontUsers === 0) BitmapFont.uninstall(LABEL_FONT);
	};
}

export class NebulaCombatLabels {
	readonly layer = new Container();
	private readonly labels = Array.from({ length: FLOATING_TEXT_CAP }, () => {
		const node = new BitmapText({
			text: '',
			style: { fontFamily: LABEL_FONT, fontSize: LABEL_SIZE }
		});
		node.anchor.set(0.5);
		node.visible = false;
		this.layer.addChild(node);
		return { node, color: '', scale: 1 };
	});

	update(slots: readonly FloatingTextSlot[], alpha: number): void {
		for (let i = 0; i < slots.length; i += 1) {
			const slot = slots[i];
			const label = this.labels[i];
			const node = label.node;
			node.visible = slot.active;
			if (!slot.active) continue;
			if (node.text !== slot.text) node.text = slot.text;
			if (label.color !== slot.color) {
				label.color = slot.color;
				node.tint = hexToPixiColor(slot.color);
			}
			if (label.scale !== slot.scale) {
				label.scale = slot.scale;
				node.scale.set(slot.scale);
			}
			node.position.set(slot.x, lerpNum(slot.prevY, slot.y, alpha));
			node.alpha = Math.min(1, Math.max(0, (slot.life / Math.max(0.01, slot.maxLife)) * 1.4));
		}
	}
}
