import * as THREE from 'three';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

function wrapAngleDiff(target: number, current: number): number {
	const diff = target - current;
	return Math.atan2(Math.sin(diff), Math.cos(diff));
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

/**
 * Spring-damped chase camera rig with shortest-angle yaw smoothing,
 * speed-linked FOV expansion, and subtle kerb vibration.
 */
export class ChaseCameraRig {
	private currentYaw = 0;
	private orbitAngle = 0.4;
	private initialized = false;
	private readonly desiredPosition = new THREE.Vector3();
	private readonly lookTarget = new THREE.Vector3();

	snapToVehicle(camera: THREE.PerspectiveCamera, state: VehicleState): void {
		this.currentYaw = state.yaw;
		this.initialized = true;
		this.applyTransform(camera, state, 1);
	}

	updateOrbit(camera: THREE.PerspectiveCamera, state: VehicleState, frameDt: number): void {
		const dt = clamp(frameDt, 0, 0.1);
		this.orbitAngle += dt * 0.28;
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
		const yawAlpha = 1 - Math.exp(-8.5 * dt);
		const posAlpha = 1 - Math.exp(-12 * dt);

		this.currentYaw += wrapAngleDiff(state.yaw, this.currentYaw) * yawAlpha;
		this.applyTransform(camera, state, posAlpha);
	}

	private applyTransform(
		camera: THREE.PerspectiveCamera,
		state: VehicleState,
		posAlpha: number
	): void {
		const speedRatio = clamp(state.speed / 64, 0, 1);
		const distance = 7.4 + speedRatio * 1.15;
		const height = 2.85 + speedRatio * 0.4;

		const fx = -Math.sin(this.currentYaw);
		const fz = -Math.cos(this.currentYaw);

		this.desiredPosition.set(
			state.x - fx * distance,
			state.y + height + state.suspensionHeave * 0.35,
			state.z - fz * distance
		);

		if (posAlpha >= 1) {
			camera.position.copy(this.desiredPosition);
		} else {
			camera.position.lerp(this.desiredPosition, posAlpha);
		}

		this.lookTarget.set(
			state.x + fx * 6.5,
			state.y + 1.05 + state.suspensionHeave * 0.15,
			state.z + fz * 6.5
		);
		camera.lookAt(this.lookTarget);

		const targetFov = 60 + speedRatio * 14;
		if (Math.abs(camera.fov - targetFov) > 0.05) {
			camera.fov += (targetFov - camera.fov) * posAlpha;
			camera.updateProjectionMatrix();
		}
	}

	reset(): void {
		this.initialized = false;
	}
}
