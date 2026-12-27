import { Mesh, MeshGeometry, Texture } from 'pixi.js';
import { VIEWPORT_HEIGHT_BLOCKS } from '#lib/games/space-waves/game/constants.js';
import type { SwTrailStyleId } from '#lib/games/space-waves/progression/types.js';

const MAX_ANCHORS = 256;
const UV_PER_BLOCK = 0.52;

/**
 * Zero-allocation zigzag wave trail rendered as a single PixiJS v8 triangle-strip Mesh.
 * Locks a corner anchor only on climb/dive/slide transitions and updates vertices
 * with arc-length UVs + optional taper width in 1 draw call.
 */
export class TrailRibbonMesh {
	public readonly mesh: Mesh<MeshGeometry>;
	private readonly geometry: MeshGeometry;
	private readonly anchorX = new Float32Array(MAX_ANCHORS);
	private readonly anchorY = new Float32Array(MAX_ANCHORS);
	private readonly anchorU = new Float32Array(MAX_ANCHORS);
	private readonly positions = new Float32Array(MAX_ANCHORS * 4);
	private readonly uvs = new Float32Array(MAX_ANCHORS * 4);
	private readonly indices = new Uint32Array(MAX_ANCHORS * 2);

	private count = 0;
	private style: SwTrailStyleId = 'solid';
	private readonly halfWidthBlocks: number;
	private destroyed = false;

	constructor(colorHex = 0x68c3c9, halfWidthBlocks = 0.14) {
		this.halfWidthBlocks = halfWidthBlocks;

		for (let i = 0; i < MAX_ANCHORS * 2; i += 1) {
			this.indices[i] = i;
		}
		for (let i = 0; i < MAX_ANCHORS; i += 1) {
			const u = i / (MAX_ANCHORS - 1);
			const base = i * 4;
			this.uvs[base] = u;
			this.uvs[base + 1] = 0;
			this.uvs[base + 2] = u;
			this.uvs[base + 3] = 1;
		}

		this.geometry = new MeshGeometry({
			positions: this.positions,
			uvs: this.uvs,
			indices: this.indices,
			topology: 'triangle-strip'
		});

		this.mesh = new Mesh({
			geometry: this.geometry,
			texture: Texture.WHITE,
			tint: colorHex
		});
		this.mesh.eventMode = 'none';
	}

	public setColor(colorHex: number): void {
		this.mesh.tint = colorHex;
	}

	public setAlpha(alpha: number): void {
		this.mesh.alpha = alpha;
	}

	public setStyleTexture(
		texture: Texture,
		style: SwTrailStyleId,
		tintHex: number,
		alpha: number
	): void {
		this.style = style;
		this.mesh.texture = texture;
		this.mesh.tint = tintHex;
		this.mesh.alpha = alpha;
	}

	/** Reset trail immediately on restart or Practice checkpoint respawn. */
	public reset(startX: number, startY: number): void {
		this.anchorX[0] = startX;
		this.anchorY[0] = startY;
		this.anchorU[0] = 0;
		this.anchorX[1] = startX;
		this.anchorY[1] = startY;
		this.anchorU[1] = 0;
		this.count = 2;
	}

	/** Lock a crisp corner vertex when climb/dive direction or slide state toggles. */
	public pushCorner(worldX: number, worldY: number): void {
		if (this.count >= MAX_ANCHORS) {
			this.anchorX.copyWithin(0, 1);
			this.anchorY.copyWithin(0, 1);
			this.anchorU.copyWithin(0, 1);
			this.count = MAX_ANCHORS - 1;
		}
		const prevIdx = Math.max(0, this.count - 2);
		const segLen = Math.hypot(worldX - this.anchorX[prevIdx], worldY - this.anchorY[prevIdx]);
		const u = this.anchorU[prevIdx] + segLen * UV_PER_BLOCK;
		this.anchorX[this.count - 1] = worldX;
		this.anchorY[this.count - 1] = worldY;
		this.anchorU[this.count - 1] = u;
		this.anchorX[this.count] = worldX;
		this.anchorY[this.count] = worldY;
		this.anchorU[this.count] = u;
		this.count += 1;
	}

	/** Sync vertices once per frame using interpolated arrow coordinates (zero allocations). */
	public sync(drawX: number, drawY: number, cameraLeftX: number, pixelsPerBlock: number): void {
		if (this.destroyed || this.count < 2) return;

		const headPrev = this.count - 2;
		this.anchorX[this.count - 1] = drawX;
		this.anchorY[this.count - 1] = drawY;
		this.anchorU[this.count - 1] =
			this.anchorU[headPrev] +
			Math.hypot(drawX - this.anchorX[headPrev], drawY - this.anchorY[headPrev]) * UV_PER_BLOCK;

		const cullX = cameraLeftX - 2.0;
		let drop = 0;
		while (drop < this.count - 2 && this.anchorX[drop + 1] < cullX) {
			drop += 1;
		}
		if (drop > 0) {
			this.anchorX.copyWithin(0, drop, this.count);
			this.anchorY.copyWithin(0, drop, this.count);
			this.anchorU.copyWithin(0, drop, this.count);
			this.count -= drop;
		}

		const styleScale =
			this.style === 'neon' || this.style === 'double' || this.style === 'prism'
				? 1.28
				: this.style === 'plasma'
					? 1.38
					: this.style === 'dashed' || this.style === 'dots'
						? 1.15
						: 1.0;
		const baseHalfW = this.halfWidthBlocks * styleScale * pixelsPerBlock;
		const isTapered = this.style === 'tapered';
		const pos = this.positions;
		const uv = this.uvs;
		const denom = Math.max(1, this.count - 1);

		for (let i = 0; i < this.count; i += 1) {
			const px = this.anchorX[i] * pixelsPerBlock;
			const py = (VIEWPORT_HEIGHT_BLOCKS - this.anchorY[i]) * pixelsPerBlock;

			const iPrev = i > 0 ? i - 1 : 0;
			const iNext = i < this.count - 1 ? i + 1 : this.count - 1;
			let tx = (this.anchorX[iNext] - this.anchorX[iPrev]) * pixelsPerBlock;
			let ty = (this.anchorY[iPrev] - this.anchorY[iNext]) * pixelsPerBlock;

			const len = Math.hypot(tx, ty) || 1;
			tx /= len;
			ty /= len;

			const wFactor = isTapered ? 0.14 + 1.18 * (i / denom) : 1;
			const halfW = baseHalfW * wFactor;
			const nx = -ty * halfW;
			const ny = tx * halfW;

			const base = i * 4;
			pos[base] = px + nx;
			pos[base + 1] = py + ny;
			pos[base + 2] = px - nx;
			pos[base + 3] = py - ny;

			const u = this.anchorU[i];
			uv[base] = u;
			uv[base + 1] = 0;
			uv[base + 2] = u;
			uv[base + 3] = 1;
		}

		const lastBase = (this.count - 1) * 4;
		const hx = pos[lastBase];
		const hy = pos[lastBase + 1];
		for (let i = this.count; i < MAX_ANCHORS; i += 1) {
			const base = i * 4;
			pos[base] = hx;
			pos[base + 1] = hy;
			pos[base + 2] = hx;
			pos[base + 3] = hy;
		}

		this.geometry.getBuffer('aPosition').update();
		this.geometry.getBuffer('aUV').update();
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.mesh.destroy({ children: false });
		this.geometry.destroy();
	}
}
