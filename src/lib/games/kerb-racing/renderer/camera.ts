import * as THREE from 'three';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

export type CameraMode = 'chase' | 'hood' | 'elevated';

const CAMERA_MODES: readonly CameraMode[] = ['chase', 'hood', 'elevated'];

function wrapAngleDiff(target: number, current: number): number {
	const diff = target - current;
	return Math.atan2(Math.sin(diff), Math.cos(diff));
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

/**
 * Spring-damped multi-angle camera rig supporting Chase, Hood, and Elevated views,
 * shortest-angle yaw smoothing, speed-linked FOV, and collision impact micro-shake.
 */
export class ChaseCameraRig {
	private mode: CameraMode = 'chase';
	private currentYaw = 0;
	private orbitAngle = 0.4;
	private shakeAmplitude = 0;
	private shakePhase = 0;
	private shakeEnabled = true;
	private reducedMotion = false;
	private initialized = false;
	private readonly desiredPosition = new THREE.Vector3();
	private readonly lookTarget = new THREE.Vector3();

	getMode(): CameraMode {
		return this.mode;
	}

	setMode(mode: CameraMode): void {
		this.mode = mode;
	}

	cycleMode(): CameraMode {
		const idx = CAMERA_MODES.indexOf(this.mode);
		this.mode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
		return this.mode;
	}

	setShakeEnabled(enabled: boolean): void {
		this.shakeEnabled = enabled;
		if (!enabled) {
			this.shakeAmplitude = 0;
		}
	}

	setReducedMotion(reduced: boolean): void {
		this.reducedMotion = reduced;
	}

	triggerShake(intensity = 0.35): void {
		if (!this.shakeEnabled) return;
		this.shakeAmplitude = Math.min(0.65, Math.max(this.shakeAmplitude, intensity));
	}

	snapToVehicle(camera: THREE.PerspectiveCamera, state: VehicleState): void {
		this.currentYaw = state.yaw;
		this.shakeAmplitude = 0;
		this.initialized = true;
		this.applyTransform(camera, state, 1);
	}

	updateOrbit(camera: THREE.PerspectiveCamera, state: VehicleState, frameDt: number): void {
		const dt = clamp(frameDt, 0, 0.1);
		if (!this.reducedMotion) {
			this.orbitAngle += dt * 0.28;
		}
		const radius = 10.6;
		const ox = state.x + Math.cos(this.orbitAngle) * radius;
		const oz = state.z + Math.sin(this.orbitAngle) * radius;

		camera.position.set(ox, state.y + 3.5, oz);
		camera.lookAt(state.x, state.y + 0.85, state.z);

		const fovAlpha = 1 - Math.exp(-6 * dt);
		if (Math.abs(camera.fov - 52) > 0.05) {
			camera.fov += (52 - camera.fov) * fovAlpha;
			camera.updateProjectionMatrix();
		}
	}

	update(camera: THREE.PerspectiveCamera, state: VehicleState, frameDt: number): void {
		if (!this.initialized) {
			this.snapToVehicle(camera, state);
			return;
		}
		const dt = clamp(frameDt, 0, 0.1);
		const yawRate = this.mode === 'hood' ? 18.0 : 8.5;
		const posRate = this.mode === 'hood' ? 28.0 : 12.0;
		const yawAlpha = 1 - Math.exp(-yawRate * dt);
		const posAlpha = this.mode === 'hood' ? 1 : 1 - Math.exp(-posRate * dt);

		this.currentYaw += wrapAngleDiff(state.yaw, this.currentYaw) * yawAlpha;
		if (this.shakeEnabled && this.shakeAmplitude > 0.002) {
			this.shakeAmplitude *= Math.exp(-10.5 * dt);
			this.shakePhase += dt * 52;
		} else {
			this.shakeAmplitude = 0;
		}

		this.applyTransform(camera, state, posAlpha);
	}

	private applyTransform(
		camera: THREE.PerspectiveCamera,
		state: VehicleState,
		posAlpha: number
	): void {
		const speedRatio = clamp(state.speed / 64, 0, 1);
		const yaw = this.mode === 'hood' ? state.yaw : this.currentYaw;
		const fx = -Math.sin(yaw);
		const fz = -Math.cos(yaw);

		let targetFov = 60 + speedRatio * 14;
		const slopeSin = Math.sin(state.roadSlopePitch ?? 0);
		if (this.mode === 'hood') {
			this.desiredPosition.set(
				state.x + fx * 0.25,
				state.y + 1.24 + state.suspensionHeave * 0.25,
				state.z + fz * 0.25
			);
			this.lookTarget.set(
				state.x + fx * 26,
				state.y + 1.08 + slopeSin * 26 + state.suspensionHeave * 0.12,
				state.z + fz * 26
			);
			targetFov = 72 + speedRatio * 10;
		} else if (this.mode === 'elevated') {
			const distance = 13.6 + speedRatio * 1.4;
			const height = 8.4 + speedRatio * 0.7;
			this.desiredPosition.set(
				state.x - fx * distance,
				state.y + height - slopeSin * distance * 0.35,
				state.z - fz * distance
			);
			this.lookTarget.set(
				state.x + fx * 10.5,
				state.y + 0.9 + slopeSin * 10.5,
				state.z + fz * 10.5
			);
			targetFov = 52 + speedRatio * 6;
		} else {
			const distance = 7.4 + speedRatio * 1.15;
			const height = 2.85 + speedRatio * 0.4;
			this.desiredPosition.set(
				state.x - fx * distance,
				state.y + height - slopeSin * distance * 0.55 + state.suspensionHeave * 0.35,
				state.z - fz * distance
			);
			this.lookTarget.set(
				state.x + fx * 6.5,
				state.y + 1.05 + slopeSin * 6.5 + state.suspensionHeave * 0.15,
				state.z + fz * 6.5
			);
		}

		if (this.shakeAmplitude > 0.002) {
			const sx = Math.sin(this.shakePhase) * this.shakeAmplitude;
			const sy = Math.cos(this.shakePhase * 1.37) * this.shakeAmplitude * 0.7;
			this.desiredPosition.x += sx;
			this.desiredPosition.y += sy;
			this.lookTarget.x += sx * 0.5;
			this.lookTarget.y += sy * 0.5;
		}

		if (posAlpha >= 1) {
			camera.position.copy(this.desiredPosition);
		} else {
			camera.position.lerp(this.desiredPosition, posAlpha);
		}

		camera.lookAt(this.lookTarget);

		if (Math.abs(camera.fov - targetFov) > 0.05) {
			camera.fov += (targetFov - camera.fov) * (posAlpha >= 1 ? 0.35 : posAlpha);
			camera.updateProjectionMatrix();
		}
	}

	reset(): void {
		this.initialized = false;
		this.shakeAmplitude = 0;
	}
}
