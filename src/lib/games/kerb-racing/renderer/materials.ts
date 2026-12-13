import * as THREE from 'three';
import type { TrackPalette } from '#lib/games/kerb-racing/track/types.js';

export interface TrackMaterialOptions {
	readonly anisotropy?: number;
}

export interface TrackMaterialSet {
	readonly asphalt: THREE.MeshStandardMaterial;
	readonly kerbFlat: THREE.MeshStandardMaterial;
	readonly kerbRumble: THREE.MeshStandardMaterial;
	readonly runoff: THREE.MeshStandardMaterial;
	readonly ground: THREE.MeshStandardMaterial;
	readonly barrier: THREE.MeshStandardMaterial;
	readonly gantry: THREE.MeshStandardMaterial;
	readonly checker: THREE.MeshStandardMaterial;
	dispose: () => void;
}

function createCanvasTexture(
	width: number,
	height: number,
	draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
	repeatX = 1,
	repeatY = 1,
	anisotropy = 4
): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		draw(ctx, width, height);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.flipY = false;
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
	texture.wrapT = THREE.RepeatWrapping;
	texture.repeat.set(repeatX, repeatY);
	texture.anisotropy = Math.max(1, anisotropy);
	return texture;
}

function createAsphaltTexture(asphaltHex: string, anisotropy = 4): THREE.CanvasTexture {
	return createCanvasTexture(
		256,
		256,
		(ctx, w, h) => {
			ctx.fillStyle = asphaltHex;
			ctx.fillRect(0, 0, w, h);

			// Subtle deterministic aggregate grain
			for (let y = 0; y < h; y += 4) {
				for (let x = 0; x < w; x += 4) {
					const hash = ((x * 73 + y * 139) % 29) - 14;
					ctx.fillStyle = hash > 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.035)';
					ctx.fillRect(x, y, 3, 3);
				}
			}

			// Rubbered racing groove in center
			const groove = ctx.createLinearGradient(0, 0, w, 0);
			groove.addColorStop(0, 'rgba(0,0,0,0)');
			groove.addColorStop(0.28, 'rgba(0,0,0,0.16)');
			groove.addColorStop(0.5, 'rgba(0,0,0,0.08)');
			groove.addColorStop(0.72, 'rgba(0,0,0,0.16)');
			groove.addColorStop(1, 'rgba(0,0,0,0)');
			ctx.fillStyle = groove;
			ctx.fillRect(0, 0, w, h);

			// White track boundary lines
			ctx.fillStyle = '#e2e8f0';
			ctx.fillRect(4, 0, 5, h);
			ctx.fillRect(w - 9, 0, 5, h);
		},
		1,
		1,
		anisotropy
	);
}

function createStripeTexture(
	primary: string,
	secondary: string,
	anisotropy = 4
): THREE.CanvasTexture {
	return createCanvasTexture(
		64,
		128,
		(ctx, w, h) => {
			ctx.fillStyle = primary;
			ctx.fillRect(0, 0, w, h / 2);
			ctx.fillStyle = secondary;
			ctx.fillRect(0, h / 2, w, h / 2);
		},
		1,
		1,
		anisotropy
	);
}

function createCheckerTexture(anisotropy = 4): THREE.CanvasTexture {
	return createCanvasTexture(
		128,
		32,
		(ctx, w, h) => {
			const cols = 16;
			const rows = 4;
			const cw = w / cols;
			const ch = h / rows;
			for (let r = 0; r < rows; r += 1) {
				for (let c = 0; c < cols; c += 1) {
					ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
					ctx.fillRect(c * cw, r * ch, cw, ch);
				}
			}
		},
		1,
		1,
		anisotropy
	);
}

/** Creates procedural motorsport materials and CanvasTextures for a circuit palette. */
export function createTrackMaterialSet(
	palette: TrackPalette,
	options: TrackMaterialOptions = {}
): TrackMaterialSet {
	const anisotropy = options.anisotropy ?? 4;
	const asphaltTex = createAsphaltTexture(palette.asphalt, anisotropy);
	const kerbTex = createStripeTexture(
		palette.kerbPrimary ?? '#dc2626',
		palette.kerbSecondary ?? '#f8fafc',
		anisotropy
	);
	const barrierTex = createStripeTexture(
		palette.barrierPrimary,
		palette.barrierSecondary,
		anisotropy
	);
	const checkerTex = createCheckerTexture(anisotropy);

	const asphalt = new THREE.MeshStandardMaterial({
		map: asphaltTex,
		roughness: 0.85,
		metalness: 0.05
	});
	const kerbFlat = new THREE.MeshStandardMaterial({
		map: kerbTex,
		roughness: 0.65,
		metalness: 0.05
	});
	const kerbRumble = new THREE.MeshStandardMaterial({
		map: kerbTex,
		roughness: 0.55,
		metalness: 0.08
	});
	const runoff = new THREE.MeshStandardMaterial({
		color: palette.runoff,
		roughness: 0.95,
		metalness: 0.02
	});
	const ground = new THREE.MeshStandardMaterial({
		color: palette.ground,
		roughness: 0.98,
		metalness: 0
	});
	const barrier = new THREE.MeshStandardMaterial({
		map: barrierTex,
		roughness: 0.5,
		metalness: 0.2
	});
	const gantry = new THREE.MeshStandardMaterial({
		color: '#334155',
		roughness: 0.45,
		metalness: 0.55
	});
	const checker = new THREE.MeshStandardMaterial({
		map: checkerTex,
		roughness: 0.5,
		metalness: 0.1
	});

	const textures = [asphaltTex, kerbTex, barrierTex, checkerTex];
	const materials = [asphalt, kerbFlat, kerbRumble, runoff, ground, barrier, gantry, checker];

	return {
		asphalt,
		kerbFlat,
		kerbRumble,
		runoff,
		ground,
		barrier,
		gantry,
		checker,
		dispose: () => {
			for (const tex of textures) tex.dispose();
			for (const mat of materials) mat.dispose();
		}
	};
}
