import { Container, Graphics, type Sprite } from 'pixi.js';
import type { SkyhookCourseDefinition } from '#lib/games/skyhook/game/courses.js';
import { evalHazardCenter } from '#lib/games/skyhook/game/rules.js';
import type { SkyhookGhostPose } from '#lib/games/skyhook/progression/ghost.js';
import type { SkyhookPhysicsSnapshot } from '#lib/games/skyhook/renderer/rapier-world.js';
import { createLineSprite, positionLineSprite } from '#lib/platform/engine/pixi-line.js';

export const PIXELS_PER_METER = 28;
const STREAKS_PER_UPDRAFT = 6;

export interface SkyhookPalette {
	readonly background: number;
	readonly grid: number;
	readonly anchorFill: number;
	readonly anchorStroke: number;
	readonly boost: number;
	readonly pad: number;
	readonly hazard: number;
	readonly finish: number;
	readonly pod: number;
	readonly podRim: number;
	readonly rope: number;
	readonly reticle: number;
	readonly updraft: number;
	readonly brokenAnchor: number;
}

export const DAY_PALETTE: SkyhookPalette = {
	background: 0xf5f5f2,
	grid: 0xdcdcd6,
	anchorFill: 0xffffff,
	anchorStroke: 0x141413,
	boost: 0x1f6e4a,
	pad: 0x255387,
	hazard: 0xb92b27,
	finish: 0xa95826,
	pod: 0xa95826,
	podRim: 0x141413,
	rope: 0x141413,
	reticle: 0xa95826,
	updraft: 0x1f6e4a,
	brokenAnchor: 0x9b9b93
};

export const NIGHT_PALETTE: SkyhookPalette = {
	background: 0x121211,
	grid: 0x262622,
	anchorFill: 0x1e1e1b,
	anchorStroke: 0xf4f4f1,
	boost: 0x62b38a,
	pad: 0x7caae0,
	hazard: 0xe05a55,
	finish: 0xdb8c5a,
	pod: 0xdb8c5a,
	podRim: 0xf4f4f1,
	rope: 0xf4f4f1,
	reticle: 0xdb8c5a,
	updraft: 0x62b38a,
	brokenAnchor: 0x575753
};

export function lerpRgbColor(a: number, b: number, t: number): number {
	const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
	const ar = (a >> 16) & 0xff;
	const ag = (a >> 8) & 0xff;
	const ab = a & 0xff;
	const br = (b >> 16) & 0xff;
	const bg = (b >> 8) & 0xff;
	const bb = b & 0xff;
	const r = Math.round(ar + (br - ar) * clamped);
	const g = Math.round(ag + (bg - ag) * clamped);
	const bl = Math.round(ab + (bb - ab) * clamped);
	return (r << 16) | (g << 8) | bl;
}

export class SkyhookCourseLayers {
	readonly root = new Container();
	private readonly updraftContainer = new Container();
	private readonly hazardContainer = new Container();
	private readonly breakawayContainer = new Container();
	private readonly ghostPod = new Graphics();
	private readonly updraftBackdrops: Graphics[] = [];
	private readonly updraftStreaks: Sprite[] = [];
	private readonly hazardGraphics: Graphics[] = [];
	private readonly breakawayGraphics: Graphics[] = [];
	private readonly hazardScratch = { x: 0, y: 0 };
	private readonly arcStroke = { width: 3.5, color: 0xffffff, alpha: 0.92 };
	private readonly brokenStroke = { width: 2.5, color: 0x575753, alpha: 0.85 };
	private readonly brokenFill = { color: 0x1e1e1b, alpha: 0.72 };
	private streakPhases = new Float64Array(0);
	private anchorDrawState = new Int32Array(0);
	private palette: SkyhookPalette = DAY_PALETTE;
	private course: SkyhookCourseDefinition | null = null;

	constructor() {
		this.root.addChild(
			this.updraftContainer,
			this.hazardContainer,
			this.breakawayContainer,
			this.ghostPod
		);
		this.ghostPod.visible = false;
	}

	setPalette(palette: SkyhookPalette): void {
		this.palette = palette;
		this.ghostPod
			.clear()
			.circle(0, 0, 12.5)
			.fill({ color: palette.pod, alpha: 0.34 })
			.stroke({ width: 2, color: palette.podRim, alpha: 0.52 });
		for (const streak of this.updraftStreaks) {
			streak.tint = palette.updraft;
		}
		if (this.course) this.rebuildForCourse(this.course);
	}

	setCourse(course: SkyhookCourseDefinition): void {
		this.course = course;
		this.rebuildForCourse(course);
	}

	private rebuildForCourse(course: SkyhookCourseDefinition): void {
		const p = this.palette;

		while (this.updraftBackdrops.length < course.updrafts.length) {
			const g = new Graphics();
			this.updraftBackdrops.push(g);
			this.updraftContainer.addChild(g);
		}
		const neededStreaks = course.updrafts.length * STREAKS_PER_UPDRAFT;
		while (this.updraftStreaks.length < neededStreaks) {
			const s = createLineSprite();
			s.tint = p.updraft;
			this.updraftStreaks.push(s);
			this.updraftContainer.addChild(s);
		}
		if (this.streakPhases.length < neededStreaks) {
			this.streakPhases = new Float64Array(neededStreaks);
		}

		for (let i = 0; i < this.updraftBackdrops.length; i += 1) {
			const bg = this.updraftBackdrops[i];
			if (i >= course.updrafts.length) {
				bg.visible = false;
				continue;
			}
			const zone = course.updrafts[i];
			bg.visible = true;
			bg.position.set(zone.x * PIXELS_PER_METER, zone.y * PIXELS_PER_METER);
			bg.clear()
				.roundRect(
					-zone.halfW * PIXELS_PER_METER,
					-zone.halfH * PIXELS_PER_METER,
					zone.halfW * 2 * PIXELS_PER_METER,
					zone.halfH * 2 * PIXELS_PER_METER,
					8
				)
				.fill({ color: p.updraft, alpha: 0.08 })
				.stroke({ width: 1.5, color: p.updraft, alpha: 0.28 });

			for (let s = 0; s < STREAKS_PER_UPDRAFT; s += 1) {
				this.streakPhases[i * STREAKS_PER_UPDRAFT + s] = s / STREAKS_PER_UPDRAFT;
			}
		}
		for (let i = neededStreaks; i < this.updraftStreaks.length; i += 1) {
			this.updraftStreaks[i].visible = false;
		}

		while (this.hazardGraphics.length < course.hazards.length) {
			const g = new Graphics();
			this.hazardGraphics.push(g);
			this.hazardContainer.addChild(g);
		}
		for (let i = 0; i < this.hazardGraphics.length; i += 1) {
			const hg = this.hazardGraphics[i];
			if (i >= course.hazards.length) {
				hg.visible = false;
				continue;
			}
			const hazard = course.hazards[i];
			hg.visible = true;
			hg.clear()
				.roundRect(
					-hazard.halfW * PIXELS_PER_METER,
					-hazard.halfH * PIXELS_PER_METER,
					hazard.halfW * 2 * PIXELS_PER_METER,
					hazard.halfH * 2 * PIXELS_PER_METER,
					4
				)
				.fill({ color: p.hazard, alpha: 0.88 })
				.stroke({ width: 2, color: p.anchorStroke, alpha: 0.45 });
			hg.position.set(hazard.x * PIXELS_PER_METER, hazard.y * PIXELS_PER_METER);
		}

		while (this.breakawayGraphics.length < course.anchors.length) {
			const g = new Graphics();
			this.breakawayGraphics.push(g);
			this.breakawayContainer.addChild(g);
		}
		if (this.anchorDrawState.length < course.anchors.length) {
			this.anchorDrawState = new Int32Array(course.anchors.length);
		}
		for (let i = 0; i < this.breakawayGraphics.length; i += 1) {
			const bg = this.breakawayGraphics[i];
			if (i >= course.anchors.length || !(course.anchors[i].breakawaySec ?? 0)) {
				bg.visible = false;
				if (i < this.anchorDrawState.length) this.anchorDrawState[i] = -1;
				continue;
			}
			const anchor = course.anchors[i];
			bg.visible = true;
			bg.position.set(anchor.x * PIXELS_PER_METER, anchor.y * PIXELS_PER_METER);
			this.anchorDrawState[i] = -2;
			this.drawBreakawayArc(bg, 1, false, false);
		}
	}

	private drawBreakawayArc(g: Graphics, ratio: number, broken: boolean, flashWarn: boolean): void {
		const p = this.palette;
		g.clear();
		if (broken) {
			this.brokenFill.color = p.background;
			this.brokenStroke.color = p.brokenAnchor;
			g.circle(0, 0, 15)
				.fill(this.brokenFill)
				.stroke(this.brokenStroke)
				.moveTo(-6, -6)
				.lineTo(6, 6)
				.moveTo(6, -6)
				.lineTo(-6, 6)
				.stroke(this.brokenStroke);
			return;
		}
		const clamped = ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio;
		if (clamped <= 0) return;
		this.arcStroke.color = flashWarn ? p.hazard : p.finish;
		this.arcStroke.alpha = flashWarn ? 0.96 : 0.9;
		const startAngle = -Math.PI * 0.5;
		const endAngle = startAngle + Math.PI * 2 * clamped;
		g.arc(0, 0, 26, startAngle, endAngle).stroke(this.arcStroke);
	}

	update(
		course: SkyhookCourseDefinition | null,
		snap: SkyhookPhysicsSnapshot,
		dt: number,
		ghostPose: SkyhookGhostPose
	): void {
		if (!course) return;

		for (let i = 0; i < course.hazards.length; i += 1) {
			const hazard = course.hazards[i];
			evalHazardCenter(hazard, snap.elapsedSeconds, this.hazardScratch);
			this.hazardGraphics[i].position.set(
				this.hazardScratch.x * PIXELS_PER_METER,
				this.hazardScratch.y * PIXELS_PER_METER
			);
		}

		for (let i = 0; i < course.updrafts.length; i += 1) {
			const zone = course.updrafts[i];
			const bottomY = (zone.y + zone.halfH) * PIXELS_PER_METER;
			const heightPx = zone.halfH * 2 * PIXELS_PER_METER;
			const widthPx = zone.halfW * 2 * PIXELS_PER_METER;
			for (let s = 0; s < STREAKS_PER_UPDRAFT; s += 1) {
				const idx = i * STREAKS_PER_UPDRAFT + s;
				let phase = this.streakPhases[idx] + dt * 0.85;
				if (phase >= 1) phase -= Math.floor(phase);
				this.streakPhases[idx] = phase;
				const laneFrac = (s + 0.5) / STREAKS_PER_UPDRAFT - 0.5;
				const x = zone.x * PIXELS_PER_METER + laneFrac * widthPx * 0.8;
				const y1 = bottomY - phase * heightPx;
				const y2 = y1 - Math.min(26, heightPx * 0.16);
				const streak = this.updraftStreaks[idx];
				streak.alpha = Math.sin(phase * Math.PI) * 0.48;
				positionLineSprite(streak, x, y1, x, y2, 2);
			}
		}

		for (let i = 0; i < course.anchors.length; i += 1) {
			const maxSec = course.anchors[i].breakawaySec ?? 0;
			if (maxSec <= 0) continue;
			const broken = snap.anchorBroken[i] === 1;
			const remaining = snap.anchorTimers[i] ?? maxSec;
			const ratio = remaining / maxSec;
			const flashOn = !broken && ratio < 0.38 && Math.floor(snap.elapsedSeconds * 14) % 2 === 0;
			const quantized = broken ? 9999 : Math.round(ratio * 60) * 2 + (flashOn ? 1 : 0);
			if (this.anchorDrawState[i] !== quantized) {
				this.anchorDrawState[i] = quantized;
				this.drawBreakawayArc(this.breakawayGraphics[i], ratio, broken, flashOn);
			}
		}

		this.ghostPod.visible = ghostPose.visible;
		if (ghostPose.visible) {
			this.ghostPod.position.set(ghostPose.x * PIXELS_PER_METER, ghostPose.y * PIXELS_PER_METER);
		}
	}
}
