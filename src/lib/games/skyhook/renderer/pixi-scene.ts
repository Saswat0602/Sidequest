import { Container, Graphics } from 'pixi.js';
import type { SkyhookCourseDefinition } from '#lib/games/skyhook/game/courses.js';
import type { SkyhookPhysicsSnapshot } from '#lib/games/skyhook/renderer/rapier-world.js';
import type { GameRenderMetrics } from '#lib/platform/engine/types.js';
import { PixiHost } from '#lib/platform/engine/pixi-host.js';
import { createLineSprite, positionLineSprite } from '#lib/platform/engine/pixi-line.js';
import {
	observeWebGLContext,
	type WebGLContextCallbacks
} from '#lib/platform/engine/webgl-context.js';

const PIXELS_PER_METER = 28;
const TRAIL_POINTS = 18;
const TRAIL_STRIDE = 2;

interface ThemePalette {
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
}

const DAY_PALETTE: ThemePalette = {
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
	reticle: 0xa95826
};

const NIGHT_PALETTE: ThemePalette = {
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
	reticle: 0xdb8c5a
};

export class SkyhookPixiScene {
	private readonly pixi = new PixiHost();
	private readonly app = this.pixi.app;
	private readonly staticLayer = new Graphics();
	private readonly trailLayer = new Container();
	private readonly trailSegments = Array.from({ length: TRAIL_POINTS - 1 }, createLineSprite);
	private readonly rope = createLineSprite();
	private readonly candidateRing = new Graphics()
		.circle(0, 0, 24)
		.stroke({ width: 2, color: 0xffffff, alpha: 0.85 });
	private readonly anchorRing = new Graphics()
		.circle(0, 0, 20)
		.stroke({ width: 3, color: 0xffffff });
	private readonly burstRing = new Graphics()
		.circle(0, 0, 30)
		.stroke({ width: 3, color: 0xffffff });
	private readonly pod = new Graphics();
	private readonly trailRing = new Float64Array(TRAIL_POINTS * TRAIL_STRIDE);
	private trailHead = 0;
	private trailCount = 0;
	private course: SkyhookCourseDefinition | null = null;
	private palette: ThemePalette = DAY_PALETTE;
	private width = 1280;
	private height = 720;
	private shakeTime = 0;
	private shakeMagnitude = 0;
	private burstTimer = 0;
	private burstX = 0;
	private burstY = 0;
	private burstColor = 0xa95826;
	private initialized = false;
	private webglContext: ReturnType<typeof observeWebGLContext> | null = null;

	constructor() {
		for (const segment of this.trailSegments) this.trailLayer.addChild(segment);
		this.app.stage.addChild(
			this.staticLayer,
			this.trailLayer,
			this.rope,
			this.candidateRing,
			this.anchorRing,
			this.burstRing,
			this.pod
		);
	}

	async init(
		host: HTMLElement,
		isNight: boolean,
		callbacks: WebGLContextCallbacks = {}
	): Promise<void> {
		this.palette = isNight ? NIGHT_PALETTE : DAY_PALETTE;
		const isCoarse =
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(any-pointer: coarse)').matches;
		const maxDpr = isCoarse ? 1.5 : 2;
		const resolution = Math.min(
			typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
			maxDpr
		);

		this.width = Math.max(320, host.clientWidth || 1280);
		this.height = Math.max(240, host.clientHeight || 720);

		const ready = await this.pixi.init({
			width: this.width,
			height: this.height,
			backgroundColor: this.palette.background,
			antialias: true,
			preference: ['webgl', 'canvas'],
			resolution,
			autoDensity: true
		});

		if (!ready || this.pixi.signal.aborted) return;

		this.app.canvas.style.display = 'block';
		this.app.canvas.style.width = '100%';
		this.app.canvas.style.height = '100%';
		this.app.canvas.style.touchAction = 'none';
		this.app.canvas.setAttribute('aria-label', 'Skyhook Physics Arena');

		this.webglContext = observeWebGLContext(this.app.canvas, {
			...callbacks,
			onContextRestored: () => {
				this.resize(this.width, this.height);
				this.redrawStaticCourse();
				callbacks.onContextRestored?.();
			}
		});

		host.appendChild(this.app.canvas);
		this.initialized = true;
		this.applyPalette();
	}

	isContextLost(): boolean {
		return this.webglContext?.isLost() ?? false;
	}

	setTickerActive(active: boolean): void {
		this.pixi.setTickerActive(active);
	}

	setTheme(isNight: boolean): void {
		const palette = isNight ? NIGHT_PALETTE : DAY_PALETTE;
		if (palette === this.palette) return;
		this.palette = palette;
		if (!this.initialized) return;
		this.app.renderer.background.color = this.palette.background;
		this.applyPalette();
		if (this.course) this.redrawStaticCourse();
	}

	private applyPalette(): void {
		const palette = this.palette;
		for (const segment of this.trailSegments) segment.tint = palette.pod;
		this.rope.tint = palette.rope;
		this.rope.alpha = 0.92;
		this.candidateRing.tint = palette.reticle;
		this.anchorRing.tint = palette.finish;
		this.pod
			.clear()
			.circle(0, 0, 13.5)
			.fill({ color: palette.pod })
			.stroke({ width: 3, color: palette.podRim })
			.circle(3, -2, 4)
			.fill({ color: 0xffffff, alpha: 0.9 });
	}

	setCourse(course: SkyhookCourseDefinition): void {
		this.course = course;
		this.resetTrail();
		if (this.initialized) this.redrawStaticCourse();
	}

	resetTrail(): void {
		this.trailHead = 0;
		this.trailCount = 0;
		this.burstTimer = 0;
	}

	sampleTrail(x: number, y: number): void {
		const index = this.trailHead * TRAIL_STRIDE;
		this.trailRing[index] = x * PIXELS_PER_METER;
		this.trailRing[index + 1] = y * PIXELS_PER_METER;
		this.trailHead = (this.trailHead + 1) % TRAIL_POINTS;
		this.trailCount = Math.min(TRAIL_POINTS, this.trailCount + 1);
	}

	triggerShake(magnitude: number, durationSec = 0.16): void {
		this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
		this.shakeTime = Math.max(this.shakeTime, durationSec);
	}

	triggerBurst(x: number, y: number, kind: 'boost' | 'bounce' | 'latch' | 'crash'): void {
		this.burstX = x;
		this.burstY = y;
		this.burstTimer = 0.24;
		this.burstColor =
			kind === 'boost'
				? this.palette.boost
				: kind === 'bounce'
					? this.palette.pad
					: kind === 'crash'
						? this.palette.hazard
						: this.palette.reticle;
	}

	resize(width: number, height: number): void {
		this.width = Math.max(320, Math.round(width));
		this.height = Math.max(240, Math.round(height));
		if (this.initialized && !this.isContextLost()) {
			this.app.renderer.resize(this.width, this.height);
		}
	}

	private redrawStaticCourse(): void {
		const course = this.course;
		if (!course) return;
		const g = this.staticLayer;
		const p = this.palette;
		g.clear();

		const minX = -10 * PIXELS_PER_METER;
		const maxX = (course.finishX + 35) * PIXELS_PER_METER;
		const minY = (course.ceilingY - 4) * PIXELS_PER_METER;
		const maxY = (course.floorY + 6) * PIXELS_PER_METER;

		for (let x = minX; x <= maxX; x += PIXELS_PER_METER * 5) {
			g.moveTo(x, minY).lineTo(x, maxY);
		}
		for (let y = minY; y <= maxY; y += PIXELS_PER_METER * 5) {
			g.moveTo(minX, y).lineTo(maxX, y);
		}
		g.stroke({ width: 1, color: p.grid, alpha: 0.7 });

		// Safety floor hazard strip
		g.moveTo(minX, course.floorY * PIXELS_PER_METER)
			.lineTo(maxX, course.floorY * PIXELS_PER_METER)
			.stroke({ width: 3, color: p.hazard, alpha: 0.65 });

		for (const pad of course.bouncePads) {
			g.roundRect(
				(pad.x - pad.halfW) * PIXELS_PER_METER,
				(pad.y - pad.halfH) * PIXELS_PER_METER,
				pad.halfW * 2 * PIXELS_PER_METER,
				pad.halfH * 2 * PIXELS_PER_METER,
				6
			).fill({ color: p.pad });
		}

		for (const hazard of course.hazards) {
			g.roundRect(
				(hazard.x - hazard.halfW) * PIXELS_PER_METER,
				(hazard.y - hazard.halfH) * PIXELS_PER_METER,
				hazard.halfW * 2 * PIXELS_PER_METER,
				hazard.halfH * 2 * PIXELS_PER_METER,
				4
			)
				.fill({ color: p.hazard, alpha: 0.88 })
				.stroke({ width: 2, color: p.anchorStroke, alpha: 0.45 });
		}

		for (const ring of course.boostRings) {
			g.circle(
				ring.x * PIXELS_PER_METER,
				ring.y * PIXELS_PER_METER,
				ring.radius * PIXELS_PER_METER
			).stroke({ width: 4, color: p.boost, alpha: 0.88 });
		}

		for (const anchor of course.anchors) {
			const ax = anchor.x * PIXELS_PER_METER;
			const ay = anchor.y * PIXELS_PER_METER;
			g.moveTo(ax, minY).lineTo(ax, ay).stroke({ width: 2, color: p.grid });
			g.circle(ax, ay, 14)
				.fill({ color: p.anchorFill })
				.stroke({ width: 3, color: p.anchorStroke });
			g.circle(ax, ay, 5).fill({ color: p.reticle });
		}

		const fx = course.finishX * PIXELS_PER_METER;
		const fy = course.finishY * PIXELS_PER_METER;
		const fr = course.finishRadius * PIXELS_PER_METER;
		g.circle(fx, fy, fr)
			.fill({ color: p.finish, alpha: 0.16 })
			.stroke({ width: 4, color: p.finish });
		g.circle(fx, fy, fr * 0.45).fill({ color: p.finish, alpha: 0.85 });
	}

	render(snap: SkyhookPhysicsSnapshot, alpha: number, dt: number, shakeAllowed: boolean): void {
		if (!this.initialized || this.isContextLost()) return;
		const px = (snap.prevX + (snap.currX - snap.prevX) * alpha) * PIXELS_PER_METER;
		const py = (snap.prevY + (snap.currY - snap.prevY) * alpha) * PIXELS_PER_METER;

		let shakeX = 0;
		let shakeY = 0;
		if (this.shakeTime > 0) {
			this.shakeTime = Math.max(0, this.shakeTime - dt);
			if (shakeAllowed) {
				const intensity = this.shakeMagnitude * (this.shakeTime / 0.16);
				shakeX = (Math.random() * 2 - 1) * intensity;
				shakeY = (Math.random() * 2 - 1) * intensity;
			}
			if (this.shakeTime === 0) this.shakeMagnitude = 0;
		}

		const camX = px - this.width * 0.34 + shakeX;
		const camY = py - this.height * 0.5 + shakeY;
		this.app.stage.position.set(-camX, -camY);
		this.updateTrail(px, py);
		this.updateGrapple(snap, px, py);
		this.updateBurst(dt);
		this.pod.position.set(px, py);
		this.app.render();
	}

	private updateTrail(px: number, py: number): void {
		let x = px;
		let y = py;
		for (let i = 0; i < this.trailSegments.length; i += 1) {
			const segment = this.trailSegments[i];
			if (i + 1 >= this.trailCount) {
				segment.visible = false;
				continue;
			}
			const offset = ((this.trailHead - 2 - i + TRAIL_POINTS) % TRAIL_POINTS) * TRAIL_STRIDE;
			const nextX = this.trailRing[offset];
			const nextY = this.trailRing[offset + 1];
			const fade = 1 - (i + 1) / this.trailCount;
			segment.alpha = fade * 0.45;
			positionLineSprite(segment, x, y, nextX, nextY, Math.max(1.5, fade * 6));
			x = nextX;
			y = nextY;
		}
	}

	private updateGrapple(snap: SkyhookPhysicsSnapshot, x: number, y: number): void {
		const anchor = snap.activeAnchor;
		const candidate = anchor ? null : snap.candidateAnchor;
		this.candidateRing.visible = Boolean(candidate);
		if (candidate) {
			this.candidateRing.position.set(
				candidate.x * PIXELS_PER_METER,
				candidate.y * PIXELS_PER_METER
			);
		}
		this.rope.visible = this.anchorRing.visible = Boolean(anchor);
		if (!anchor) return;
		const anchorX = anchor.x * PIXELS_PER_METER;
		const anchorY = anchor.y * PIXELS_PER_METER;
		positionLineSprite(this.rope, x, y, anchorX, anchorY, 3);
		this.anchorRing.position.set(anchorX, anchorY);
	}

	private updateBurst(dt: number): void {
		this.burstTimer = Math.max(0, this.burstTimer - dt);
		this.burstRing.visible = this.burstTimer > 0;
		if (!this.burstRing.visible) return;
		const remaining = this.burstTimer / 0.24;
		this.burstRing.position.set(this.burstX * PIXELS_PER_METER, this.burstY * PIXELS_PER_METER);
		this.burstRing.scale.set((14 + (1 - remaining) * 38) / 30);
		this.burstRing.tint = this.burstColor;
		this.burstRing.alpha = remaining * 0.85;
	}

	getMetrics(bodyCount: number): GameRenderMetrics {
		return {
			drawCalls: 2,
			geometries: bodyCount,
			textures: this.trailCount
		};
	}

	destroy(): void {
		this.initialized = false;
		this.webglContext?.dispose();
		this.webglContext = null;
		this.pixi.dispose();
	}
}
