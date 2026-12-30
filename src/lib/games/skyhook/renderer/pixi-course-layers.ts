import { Container, Graphics, type Sprite } from 'pixi.js';
import type { SkyhookCourseDefinition } from '#lib/games/skyhook/game/courses.js';
import {
	evalAnchorPosition,
	evalHazardCenter,
	getHazardPulseState
} from '#lib/games/skyhook/game/rules.js';
import type { SkyhookGhostPose } from '#lib/games/skyhook/progression/ghost.js';
import {
	getSkyhookBiomePalette,
	type SkyhookPalette
} from '#lib/games/skyhook/renderer/skyhook-biomes.js';
import type { SkyhookPhysicsSnapshot } from '#lib/games/skyhook/renderer/rapier-world.js';
import { createLineSprite, positionLineSprite } from '#lib/platform/engine/pixi-line.js';

export const PIXELS_PER_METER = 28;
const STREAKS_PER_UPDRAFT = 6;

export const DAY_PALETTE: SkyhookPalette = getSkyhookBiomePalette('meadow', false);
export const NIGHT_PALETTE: SkyhookPalette = getSkyhookBiomePalette('meadow', true);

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
	private readonly gravityContainer = new Container();
	private readonly updraftContainer = new Container();
	private readonly hazardContainer = new Container();
	private readonly movingAnchorContainer = new Container();
	private readonly breakawayContainer = new Container();
	private readonly relicContainer = new Container();
	private readonly ghostPod = new Graphics();
	private readonly gravityGraphics: Graphics[] = [];
	private readonly updraftBackdrops: Graphics[] = [];
	private readonly updraftStreaks: Sprite[] = [];
	private readonly hazardGraphics: Graphics[] = [];
	private readonly movingAnchorGraphics: Graphics[] = [];
	private readonly breakawayGraphics: Graphics[] = [];
	private readonly relicGraphics: Graphics[] = [];
	private readonly hazardScratch = { x: 0, y: 0 };
	private readonly anchorScratch = { x: 0, y: 0 };
	private readonly arcStroke = { width: 3.5, color: 0xffffff, alpha: 0.92 };
	private readonly brokenStroke = { width: 2.5, color: 0x575753, alpha: 0.85 };
	private readonly brokenFill = { color: 0x1e1e1b, alpha: 0.72 };
	private streakPhases = new Float64Array(0);
	private anchorDrawState = new Int32Array(0);
	private hazardPulseStates = new Uint8Array(0);
	private palette: SkyhookPalette = DAY_PALETTE;
	private course: SkyhookCourseDefinition | null = null;

	constructor() {
		this.root.addChild(
			this.gravityContainer,
			this.updraftContainer,
			this.hazardContainer,
			this.movingAnchorContainer,
			this.breakawayContainer,
			this.relicContainer,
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
		this.rebuildGravityZones(course);
		this.rebuildUpdrafts(course);
		this.rebuildHazards(course);
		this.rebuildAnchors(course);
		this.rebuildRelics(course);
	}

	private rebuildGravityZones(course: SkyhookCourseDefinition): void {
		const p = this.palette;
		while (this.gravityGraphics.length < course.gravityZones.length) {
			const g = new Graphics();
			this.gravityGraphics.push(g);
			this.gravityContainer.addChild(g);
		}
		for (let i = 0; i < this.gravityGraphics.length; i += 1) {
			const gg = this.gravityGraphics[i];
			if (i >= course.gravityZones.length) {
				gg.visible = false;
				continue;
			}
			const gz = course.gravityZones[i];
			const isLow = gz.gravityScale < 1;
			const color = isLow ? p.gravityLow : p.gravityHigh;
			const hw = gz.halfW * PIXELS_PER_METER;
			const hh = gz.halfH * PIXELS_PER_METER;
			gg.visible = true;
			gg.position.set(gz.x * PIXELS_PER_METER, gz.y * PIXELS_PER_METER);
			gg.clear()
				.roundRect(-hw, -hh, hw * 2, hh * 2, 8)
				.fill({ color, alpha: 0.08 })
				.stroke({ width: 1.5, color, alpha: 0.34 });
			const dir = isLow ? -1 : 1;
			for (let row = -1; row <= 1; row += 1) {
				const cy = row * Math.min(48, hh * 0.5);
				gg.moveTo(-12, cy - dir * 5)
					.lineTo(0, cy + dir * 7)
					.lineTo(12, cy - dir * 5)
					.stroke({ width: 2, color, alpha: 0.42 });
			}
		}
	}

	private rebuildUpdrafts(course: SkyhookCourseDefinition): void {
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
	}

	private rebuildHazards(course: SkyhookCourseDefinition): void {
		while (this.hazardGraphics.length < course.hazards.length) {
			const g = new Graphics();
			this.hazardGraphics.push(g);
			this.hazardContainer.addChild(g);
		}
		if (this.hazardPulseStates.length < course.hazards.length) {
			this.hazardPulseStates = new Uint8Array(course.hazards.length);
		}
		for (let i = 0; i < this.hazardGraphics.length; i += 1) {
			const hg = this.hazardGraphics[i];
			if (i >= course.hazards.length) {
				hg.visible = false;
				continue;
			}
			const hazard = course.hazards[i];
			hg.visible = true;
			this.hazardPulseStates[i] = 255;
			this.drawHazard(hg, hazard.halfW, hazard.halfH, 'active');
			hg.position.set(hazard.x * PIXELS_PER_METER, hazard.y * PIXELS_PER_METER);
		}
	}

	private drawHazard(
		hg: Graphics,
		halfW: number,
		halfH: number,
		state: 'active' | 'warning' | 'off'
	): void {
		const p = this.palette;
		const hw = halfW * PIXELS_PER_METER;
		const hh = halfH * PIXELS_PER_METER;
		hg.clear();
		if (state === 'off') {
			hg.roundRect(-hw, -hh, hw * 2, hh * 2, 4).stroke({
				width: 1.5,
				color: p.hazard,
				alpha: 0.28
			});
			return;
		}
		if (state === 'warning') {
			hg.roundRect(-hw, -hh, hw * 2, hh * 2, 4)
				.fill({ color: p.finish, alpha: 0.26 })
				.stroke({ width: 2.5, color: p.finish, alpha: 0.9 });
			return;
		}
		hg.roundRect(-hw, -hh, hw * 2, hh * 2, 4)
			.fill({ color: p.hazard, alpha: 0.88 })
			.stroke({ width: 2, color: p.anchorStroke, alpha: 0.45 });
	}

	private rebuildAnchors(course: SkyhookCourseDefinition): void {
		const p = this.palette;
		while (this.movingAnchorGraphics.length < course.anchors.length) {
			const g = new Graphics();
			this.movingAnchorGraphics.push(g);
			this.movingAnchorContainer.addChild(g);
		}
		while (this.breakawayGraphics.length < course.anchors.length) {
			const g = new Graphics();
			this.breakawayGraphics.push(g);
			this.breakawayContainer.addChild(g);
		}
		if (this.anchorDrawState.length < course.anchors.length) {
			this.anchorDrawState = new Int32Array(course.anchors.length);
		}
		for (let i = 0; i < this.movingAnchorGraphics.length; i += 1) {
			const mg = this.movingAnchorGraphics[i];
			const anchor = course.anchors[i];
			const isMoving = (anchor?.freqHz ?? 0) > 0;
			const isTurbo = (anchor?.boostMultiplier ?? 1) > 1;
			if (!anchor || (!isMoving && !isTurbo)) {
				mg.visible = false;
				continue;
			}
			mg.visible = true;
			mg.clear();
			if (isTurbo) {
				mg.circle(0, 0, 21).stroke({ width: 2.5, color: p.turboAnchor, alpha: 0.85 });
			}
			if (isMoving) {
				mg.circle(0, 0, 14)
					.fill({ color: p.anchorFill })
					.stroke({ width: 3, color: p.anchorStroke })
					.circle(0, 0, 5)
					.fill({ color: isTurbo ? p.turboAnchor : p.reticle });
			}
			mg.position.set(anchor.x * PIXELS_PER_METER, anchor.y * PIXELS_PER_METER);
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

	private rebuildRelics(course: SkyhookCourseDefinition): void {
		const p = this.palette;
		while (this.relicGraphics.length < course.relics.length) {
			const g = new Graphics();
			this.relicGraphics.push(g);
			this.relicContainer.addChild(g);
		}
		for (let i = 0; i < this.relicGraphics.length; i += 1) {
			const rg = this.relicGraphics[i];
			if (i >= course.relics.length) {
				rg.visible = false;
				continue;
			}
			const relic = course.relics[i];
			rg.visible = true;
			rg.clear()
				.poly([0, -13, 10, 0, 0, 13, -10, 0])
				.fill({ color: p.relic, alpha: 0.9 })
				.stroke({ width: 2, color: p.anchorStroke, alpha: 0.7 })
				.circle(0, 0, 3)
				.fill({ color: 0xffffff, alpha: 0.85 });
			rg.position.set(relic.x * PIXELS_PER_METER, relic.y * PIXELS_PER_METER);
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
			const hg = this.hazardGraphics[i];
			hg.position.set(
				this.hazardScratch.x * PIXELS_PER_METER,
				this.hazardScratch.y * PIXELS_PER_METER
			);
			const pulse = getHazardPulseState(hazard, snap.elapsedSeconds);
			const code = pulse === 'active' ? 2 : pulse === 'warning' ? 1 : 0;
			if (this.hazardPulseStates[i] !== code) {
				this.hazardPulseStates[i] = code;
				this.drawHazard(hg, hazard.halfW, hazard.halfH, pulse);
			}
		}

		for (let i = 0; i < course.updrafts.length; i += 1) {
			const zone = course.updrafts[i];
			const fx = zone.forceX ?? 0;
			const fy = zone.forceY ?? -zone.liftAccel;
			const mag = Math.hypot(fx, fy) || 1;
			const ux = fx / mag;
			const uy = fy / mag;
			const spanX = zone.halfW * 2 * PIXELS_PER_METER;
			const spanY = zone.halfH * 2 * PIXELS_PER_METER;
			for (let s = 0; s < STREAKS_PER_UPDRAFT; s += 1) {
				const idx = i * STREAKS_PER_UPDRAFT + s;
				let phase = this.streakPhases[idx] + dt * 0.85;
				if (phase >= 1) phase -= Math.floor(phase);
				this.streakPhases[idx] = phase;
				const lane = (s + 0.5) / STREAKS_PER_UPDRAFT - 0.5;
				const baseX = zone.x * PIXELS_PER_METER + (Math.abs(ux) < 0.7 ? lane * spanX * 0.8 : 0);
				const baseY = zone.y * PIXELS_PER_METER + (Math.abs(ux) >= 0.7 ? lane * spanY * 0.75 : 0);
				const travel = (phase - 0.5) * Math.min(spanX, spanY) * 0.88;
				const x1 = baseX + ux * travel;
				const y1 = baseY + uy * travel;
				const streak = this.updraftStreaks[idx];
				streak.alpha = Math.sin(phase * Math.PI) * 0.5;
				positionLineSprite(streak, x1, y1, x1 + ux * 24, y1 + uy * 24, 2);
			}
		}

		for (let i = 0; i < course.anchors.length; i += 1) {
			const anchor = course.anchors[i];
			const isMoving = (anchor.freqHz ?? 0) > 0;
			if (isMoving) {
				evalAnchorPosition(anchor, snap.elapsedSeconds, this.anchorScratch);
				this.movingAnchorGraphics[i].position.set(
					this.anchorScratch.x * PIXELS_PER_METER,
					this.anchorScratch.y * PIXELS_PER_METER
				);
			}
			const maxSec = anchor.breakawaySec ?? 0;
			if (maxSec <= 0) continue;
			const bg = this.breakawayGraphics[i];
			if (isMoving) {
				bg.position.set(
					this.anchorScratch.x * PIXELS_PER_METER,
					this.anchorScratch.y * PIXELS_PER_METER
				);
			}
			const broken = snap.anchorBroken[i] === 1;
			const remaining = snap.anchorTimers[i] ?? maxSec;
			const ratio = remaining / maxSec;
			const flashOn = !broken && ratio < 0.38 && Math.floor(snap.elapsedSeconds * 14) % 2 === 0;
			const quantized = broken ? 9999 : Math.round(ratio * 60) * 2 + (flashOn ? 1 : 0);
			if (this.anchorDrawState[i] !== quantized) {
				this.anchorDrawState[i] = quantized;
				this.drawBreakawayArc(bg, ratio, broken, flashOn);
			}
		}

		for (let i = 0; i < course.relics.length; i += 1) {
			const relic = course.relics[i];
			const rg = this.relicGraphics[i];
			const collected = ((snap.relicMask >> relic.bitIndex) & 1) === 1;
			rg.visible = !collected;
			if (!collected) {
				const bob = Math.sin(snap.elapsedSeconds * 3.8 + i) * 6;
				rg.position.set(relic.x * PIXELS_PER_METER, relic.y * PIXELS_PER_METER + bob);
			}
		}

		this.ghostPod.visible = ghostPose.visible;
		if (ghostPose.visible) {
			this.ghostPod.position.set(ghostPose.x * PIXELS_PER_METER, ghostPose.y * PIXELS_PER_METER);
		}
	}
}
