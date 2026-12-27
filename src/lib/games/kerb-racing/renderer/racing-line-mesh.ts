import * as THREE from 'three';
import {
	createEmptyRacingLineSample,
	type RacingLineProfile
} from '#lib/games/kerb-racing/ai/racing-line.js';
import { createEmptySplineSample } from '#lib/games/kerb-racing/track/spline.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';

export interface RacingLineMeshHandle {
	readonly mesh: THREE.Mesh;
	updateForSpeed: (playerSpeedMs: number) => void;
	setVisible: (visible: boolean) => void;
	dispose: () => void;
}

const SEGMENTS = 220;
const RIBBON_HALF_WIDTH = 0.44;
// Sit strictly below finish line (0.038), DRS lines (0.032–0.036), skid marks (0.042+), and contact shadow (0.048).
const Y_OFFSET = 0.024;

// Pre-baked RGB colors (0..1) to avoid allocations in the render loop
const ACCEL_R = 0.063;
const ACCEL_G = 0.725;
const ACCEL_B = 0.506; // #10b981 muted emerald

const LIFT_R = 0.961;
const LIFT_G = 0.62;
const LIFT_B = 0.043; // #f59e0b amber

const BRAKE_R = 0.863;
const BRAKE_G = 0.149;
const BRAKE_B = 0.149; // #dc2626 crimson

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function clamp01(value: number): number {
	return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Generates a single pre-allocated, vertex-colored dynamic racing/braking ribbon
 * that shifts colors relative to player speed vs the optimal RacingLineProfile.
 */
export function createRacingLineMesh(
	trackIndex: TrackSpatialIndex,
	racingLine: RacingLineProfile,
	initialVisible = true
): RacingLineMeshHandle {
	const rowCount = SEGMENTS + 1;
	const positions = new Float32Array(rowCount * 2 * 3);
	const colors = new Float32Array(rowCount * 2 * 3);
	const targetSpeeds = new Float32Array(rowCount);
	const indices: number[] = [];

	const splineSample = createEmptySplineSample();
	const lineSample = createEmptyRacingLineSample();

	for (let i = 0; i < rowCount; i += 1) {
		const s = (i % SEGMENTS) / SEGMENTS;
		trackIndex.spline.sampleInto(s, splineSample);
		racingLine.sampleInto(s, lineSample);
		targetSpeeds[i] = lineSample.targetSpeed;

		const cx = splineSample.position.x + splineSample.right.x * lineSample.targetD;
		const cy = splineSample.position.y + Y_OFFSET;
		const cz = splineSample.position.z + splineSample.right.z * lineSample.targetD;

		const base = i * 6;
		positions[base] = cx - splineSample.right.x * RIBBON_HALF_WIDTH;
		positions[base + 1] = cy;
		positions[base + 2] = cz - splineSample.right.z * RIBBON_HALF_WIDTH;

		positions[base + 3] = cx + splineSample.right.x * RIBBON_HALF_WIDTH;
		positions[base + 4] = cy;
		positions[base + 5] = cz + splineSample.right.z * RIBBON_HALF_WIDTH;

		if (i < SEGMENTS) {
			const v0 = i * 2;
			indices.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	const colorAttr = new THREE.BufferAttribute(colors, 3);
	colorAttr.setUsage(THREE.DynamicDrawUsage);
	geometry.setAttribute('color', colorAttr);
	geometry.setIndex(indices);

	const material = new THREE.MeshBasicMaterial({
		vertexColors: true,
		transparent: true,
		opacity: 0.72,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -2,
		side: THREE.DoubleSide
	});

	const mesh = new THREE.Mesh(geometry, material);
	mesh.name = 'dynamic-racing-line';
	mesh.visible = initialVisible;
	mesh.renderOrder = 1;

	let lastSpeedMs = Number.NaN;

	const updateForSpeed = (playerSpeedMs: number): void => {
		if (!mesh.visible) return;
		if (!Number.isNaN(lastSpeedMs) && Math.abs(playerSpeedMs - lastSpeedMs) < 0.35) {
			return;
		}
		lastSpeedMs = playerSpeedMs;

		for (let i = 0; i < rowCount; i += 1) {
			const delta = playerSpeedMs - targetSpeeds[i];
			let r: number;
			let g: number;
			let b: number;

			if (delta <= -3.0) {
				r = ACCEL_R;
				g = ACCEL_G;
				b = ACCEL_B;
			} else if (delta < 3.5) {
				const t = clamp01((delta + 3.0) / 6.5);
				r = lerp(ACCEL_R, LIFT_R, t);
				g = lerp(ACCEL_G, LIFT_G, t);
				b = lerp(ACCEL_B, LIFT_B, t);
			} else {
				const t = clamp01((delta - 3.5) / 5.5);
				r = lerp(LIFT_R, BRAKE_R, t);
				g = lerp(LIFT_G, BRAKE_G, t);
				b = lerp(LIFT_B, BRAKE_B, t);
			}

			const base = i * 6;
			colors[base] = r;
			colors[base + 1] = g;
			colors[base + 2] = b;
			colors[base + 3] = r;
			colors[base + 4] = g;
			colors[base + 5] = b;
		}
		colorAttr.needsUpdate = true;
	};

	updateForSpeed(36);

	return {
		mesh,
		updateForSpeed,
		setVisible: (visible: boolean) => {
			mesh.visible = visible;
			if (visible) {
				lastSpeedMs = Number.NaN;
			}
		},
		dispose: () => {
			geometry.dispose();
			material.dispose();
		}
	};
}
