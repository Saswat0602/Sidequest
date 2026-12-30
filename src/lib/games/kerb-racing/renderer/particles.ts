import * as THREE from 'three';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

export const PARTICLE_CAP = 80;
export const SKID_CAP = 160;

export interface RaceFxPoolHandle {
	emitFromVehicle: (state: VehicleState, hitBarrierEdge: boolean, dt: number) => void;
	update: (dt: number) => void;
	clear: () => void;
	dispose: () => void;
}

/**
 * Pre-allocated InstancedMesh pool for tyre smoke, kerb dust, collision sparks,
 * and persistent asphalt skid marks with zero per-frame heap allocations.
 */
export function createRaceFxPool(scene: THREE.Scene): RaceFxPoolHandle {
	const pPosX = new Float32Array(PARTICLE_CAP);
	const pPosY = new Float32Array(PARTICLE_CAP);
	const pPosZ = new Float32Array(PARTICLE_CAP);
	const pVelX = new Float32Array(PARTICLE_CAP);
	const pVelY = new Float32Array(PARTICLE_CAP);
	const pVelZ = new Float32Array(PARTICLE_CAP);
	const pAge = new Float32Array(PARTICLE_CAP);
	const pLife = new Float32Array(PARTICLE_CAP);
	const pBaseScale = new Float32Array(PARTICLE_CAP);
	const pGrow = new Float32Array(PARTICLE_CAP);
	let particleCursor = 0;
	let skidCursor = 0;
	let emitAccum = 0;
	let skidAccum = 0;

	const particleGeo = new THREE.IcosahedronGeometry(0.28, 0);
	const particleMat = new THREE.MeshBasicMaterial({
		color: '#ffffff',
		transparent: true,
		opacity: 0.56,
		depthWrite: false
	});
	const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_CAP);
	particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	particleMesh.frustumCulled = false;

	const skidGeo = new THREE.PlaneGeometry(0.32, 1.05);
	skidGeo.rotateX(-Math.PI / 2);
	const skidMat = new THREE.MeshBasicMaterial({
		color: '#141413',
		transparent: true,
		opacity: 0.42,
		depthWrite: false
	});
	const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, SKID_CAP);
	skidMesh.frustumCulled = false;
	skidMesh.renderOrder = 3;

	const dummy = new THREE.Object3D();
	const tmpColor = new THREE.Color();

	const hideUnusedInstances = (): void => {
		dummy.position.set(0, -9999, 0);
		dummy.rotation.set(0, 0, 0);
		dummy.scale.set(0.0001, 0.0001, 0.0001);
		dummy.updateMatrix();
		for (let i = 0; i < PARTICLE_CAP; i += 1) {
			pLife[i] = 0;
			pAge[i] = 0;
			particleMesh.setMatrixAt(i, dummy.matrix);
			particleMesh.setColorAt(i, tmpColor.setHex(0xe5e5e0));
		}
		for (let i = 0; i < SKID_CAP; i += 1) {
			skidMesh.setMatrixAt(i, dummy.matrix);
		}
		particleMesh.instanceMatrix.needsUpdate = true;
		if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
		skidMesh.instanceMatrix.needsUpdate = true;
	};

	hideUnusedInstances();
	scene.add(particleMesh, skidMesh);

	const spawnParticle = (
		x: number,
		y: number,
		z: number,
		vx: number,
		vy: number,
		vz: number,
		hex: number,
		life: number,
		baseScale: number,
		grow: number
	): void => {
		const idx = particleCursor;
		particleCursor = (particleCursor + 1) % PARTICLE_CAP;
		pPosX[idx] = x;
		pPosY[idx] = y;
		pPosZ[idx] = z;
		pVelX[idx] = vx;
		pVelY[idx] = vy;
		pVelZ[idx] = vz;
		pAge[idx] = 0;
		pLife[idx] = life;
		pBaseScale[idx] = baseScale;
		pGrow[idx] = grow;
		particleMesh.setColorAt(idx, tmpColor.setHex(hex));
		if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
	};

	const spawnSkidPair = (state: VehicleState): void => {
		const fx = -Math.sin(state.yaw);
		const fz = -Math.cos(state.yaw);
		const rx = Math.cos(state.yaw);
		const rz = -Math.sin(state.yaw);
		const rearX = state.x - fx * 1.36;
		const rearZ = state.z - fz * 1.36;
		const slopePitch = state.roadSlopePitch ?? 0;
		const decalOffset =
			state.surface === 'kerb_rumble' ? 0.105 : state.surface === 'kerb_flat' ? 0.048 : 0.042;
		const rearY = state.y - Math.sin(slopePitch) * 1.36 + decalOffset;

		for (let side = -1; side <= 1; side += 2) {
			const idx = skidCursor;
			skidCursor = (skidCursor + 1) % SKID_CAP;
			dummy.position.set(rearX + rx * 0.94 * side, rearY, rearZ + rz * 0.94 * side);
			dummy.rotation.order = 'YXZ';
			dummy.rotation.set(slopePitch, state.yaw, 0);
			dummy.scale.set(1, 1, 1);
			dummy.updateMatrix();
			skidMesh.setMatrixAt(idx, dummy.matrix);
		}
		skidMesh.instanceMatrix.needsUpdate = true;
	};

	const emitFromVehicle = (state: VehicleState, hitBarrierEdge: boolean, dt: number): void => {
		const fx = -Math.sin(state.yaw);
		const fz = -Math.cos(state.yaw);
		const rx = Math.cos(state.yaw);
		const rz = -Math.sin(state.yaw);

		if (hitBarrierEdge && state.speed > 4) {
			for (let s = -2; s <= 2; s += 1) {
				spawnParticle(
					state.x + rx * s * 0.35,
					state.y + 0.45,
					state.z + rz * s * 0.35,
					-fx * 4 + rx * s * 2.5,
					2.2 + Math.abs(s) * 0.6,
					-fz * 4 + rz * s * 2.5,
					0xf59e0b,
					0.36,
					0.55,
					0.4
				);
			}
		}

		const absSlip = Math.abs(state.slipAngle);
		const isOffRoad = state.surface === 'grass' || state.surface === 'gravel';
		const isOverheated = state.tyreHeat > 0.62 && absSlip > 0.1;
		const isSkidding =
			state.speed > 7 &&
			(absSlip > 0.14 ||
				isOverheated ||
				(state.brakeApplied > 0.35 && state.speed > 16) ||
				isOffRoad);

		if (state.onKerb && state.speed > 12 && !isSkidding) {
			emitAccum += dt;
			if (emitAccum >= 0.055) {
				emitAccum = 0;
				const side = state.trackD >= 0 ? 1 : -1;
				spawnParticle(
					state.x - fx * 1.1 + rx * 0.92 * side,
					state.y + 0.18,
					state.z - fz * 1.1 + rz * 0.92 * side,
					-fx * 2.4 + rx * side * 1.2,
					1.35,
					-fz * 2.4 + rz * side * 1.2,
					0xf59e0b,
					0.24,
					0.32,
					0.5
				);
			}
		} else if (isSkidding) {
			emitAccum += dt;
			if (emitAccum >= (isOverheated ? 0.032 : 0.045)) {
				emitAccum = 0;
				const color =
					state.surface === 'gravel'
						? 0xc4a982
						: state.surface === 'grass'
							? 0x6b7c52
							: isOverheated
								? 0xf4f4f1
								: 0xdcdcd6;
				const baseScale = state.surface === 'gravel' ? 0.92 : isOverheated ? 0.88 : 0.72;
				const liftY = state.surface === 'gravel' ? 1.45 : isOverheated ? 1.1 : 0.85;
				const life = state.surface === 'gravel' ? 0.44 : isOverheated ? 0.64 : 0.5;
				for (let side = -1; side <= 1; side += 2) {
					spawnParticle(
						state.x - fx * 1.4 + rx * 0.92 * side,
						state.y + 0.22,
						state.z - fz * 1.4 + rz * 0.92 * side,
						-fx * 1.2 + rx * side * (state.surface === 'gravel' ? 0.9 : 0.45),
						liftY,
						-fz * 1.2 + rz * side * (state.surface === 'gravel' ? 0.9 : 0.45),
						color,
						life,
						baseScale,
						isOverheated ? 2.4 : 2.0
					);
				}
			}

			if (!isOffRoad) {
				skidAccum += dt;
				if (skidAccum >= 0.035) {
					skidAccum = 0;
					spawnSkidPair(state);
				}
			}
		}
	};

	const update = (dt: number): void => {
		let dirty = false;
		for (let i = 0; i < PARTICLE_CAP; i += 1) {
			const life = pLife[i];
			if (life <= 0) continue;

			dirty = true;
			pAge[i] += dt;
			if (pAge[i] >= life) {
				pLife[i] = 0;
				dummy.position.set(0, -9999, 0);
				dummy.scale.set(0.0001, 0.0001, 0.0001);
				dummy.updateMatrix();
				particleMesh.setMatrixAt(i, dummy.matrix);
				continue;
			}

			pPosX[i] += pVelX[i] * dt;
			pPosY[i] += pVelY[i] * dt;
			pPosZ[i] += pVelZ[i] * dt;
			const dampXZ = Math.exp(-3.08 * dt);
			const dampY = Math.exp(-2.45 * dt);
			pVelX[i] *= dampXZ;
			pVelY[i] *= dampY;
			pVelZ[i] *= dampXZ;

			const progress = pAge[i] / life;
			const scale = pBaseScale[i] * (1 + progress * pGrow[i]) * (1 - progress * 0.35);
			dummy.position.set(pPosX[i], pPosY[i], pPosZ[i]);
			dummy.rotation.set(0, 0, 0);
			dummy.scale.set(scale, scale, scale);
			dummy.updateMatrix();
			particleMesh.setMatrixAt(i, dummy.matrix);
		}
		if (dirty) {
			particleMesh.instanceMatrix.needsUpdate = true;
		}
	};

	const clear = (): void => {
		particleCursor = 0;
		skidCursor = 0;
		emitAccum = 0;
		skidAccum = 0;
		hideUnusedInstances();
	};

	const dispose = (): void => {
		scene.remove(particleMesh, skidMesh);
		particleMesh.dispose();
		skidMesh.dispose();
		particleGeo.dispose();
		particleMat.dispose();
		skidGeo.dispose();
		skidMat.dispose();
	};

	return { emitFromVehicle, update, clear, dispose };
}
