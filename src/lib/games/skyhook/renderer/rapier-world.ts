import { changeResource } from '#lib/platform/engine/runtime-resources.js';
import RAPIER from '@dimforge/rapier2d-compat';
import {
	type SkyhookAnchorNode,
	type SkyhookCourseDefinition
} from '#lib/games/skyhook/game/courses.js';
import {
	selectBestAnchorCandidate,
	SKYHOOK_MAX_SPEED_MPS,
	SKYHOOK_SWING_PUMP_ACCEL
} from '#lib/games/skyhook/game/rules.js';

let rapierInitPromise: Promise<void> | null = null;

/** Lazily initializes Rapier2D WASM once per browser tab session. */
export async function ensureRapier2dReady(): Promise<void> {
	rapierInitPromise ??= RAPIER.init().catch((err) => {
		rapierInitPromise = null;
		throw err;
	});
	return rapierInitPromise;
}

export interface SkyhookStepEvents {
	latchedAnchorId: string | null;
	releasedHook: boolean;
	boosted: boolean;
	bounced: boolean;
	crashed: boolean;
	finished: boolean;
}

export interface SkyhookPhysicsSnapshot {
	prevX: number;
	prevY: number;
	currX: number;
	currY: number;
	vx: number;
	vy: number;
	speedMps: number;
	elapsedSeconds: number;
	hookChains: number;
	activeAnchor: SkyhookAnchorNode | null;
	candidateAnchor: SkyhookAnchorNode | null;
	ropeLength: number;
	bodyCount: number;
}

export class SkyhookRapierWorld {
	private readonly course: SkyhookCourseDefinition;
	private world: RAPIER.World | null;
	private readonly playerBody: RAPIER.RigidBody;
	private readonly anchorBodies = new Map<string, RAPIER.RigidBody>();
	private activeJoint: RAPIER.ImpulseJoint | null = null;
	private activeAnchor: SkyhookAnchorNode | null = null;
	private ropeLength = 0;
	private prevX: number;
	private prevY: number;
	private currX: number;
	private currY: number;
	private elapsedSeconds = 0;
	private hookChains = 0;
	private boostCooldown = 0;
	private bounceCooldown = 0;
	private usedBoostRings = new Set<string>();
	private lastHookHeld = false;

	constructor(course: SkyhookCourseDefinition) {
		this.course = course;
		this.world = new RAPIER.World({ x: 0, y: 17.5 });
		changeResource('worlds', 1);

		const playerDesc = RAPIER.RigidBodyDesc.dynamic()
			.setTranslation(course.start.x, course.start.y)
			.setLinvel(course.initialVelocity.x, course.initialVelocity.y)
			.setLinearDamping(0.04)
			.setCcdEnabled(true);
		this.playerBody = this.world.createRigidBody(playerDesc);
		this.world.createCollider(
			RAPIER.ColliderDesc.ball(0.48).setRestitution(0.45).setFriction(0.08),
			this.playerBody
		);

		for (const anchor of course.anchors) {
			const body = this.world.createRigidBody(
				RAPIER.RigidBodyDesc.fixed().setTranslation(anchor.x, anchor.y)
			);
			this.anchorBodies.set(anchor.id, body);
		}

		for (const pad of course.bouncePads) {
			const body = this.world.createRigidBody(
				RAPIER.RigidBodyDesc.fixed().setTranslation(pad.x, pad.y)
			);
			this.world.createCollider(
				RAPIER.ColliderDesc.cuboid(pad.halfW, pad.halfH).setRestitution(1.25).setFriction(0),
				body
			);
		}

		this.prevX = course.start.x;
		this.prevY = course.start.y;
		this.currX = course.start.x;
		this.currY = course.start.y;
	}

	private attachToCandidate(): SkyhookAnchorNode | null {
		if (!this.world) return null;
		const pos = this.playerBody.translation();
		const vel = this.playerBody.linvel();
		const pick = selectBestAnchorCandidate(this.course, pos.x, pos.y, vel.x);
		if (!pick) return null;

		const anchorBody = this.anchorBodies.get(pick.anchor.id);
		if (!anchorBody) return null;

		const length = Math.max(2.6, Math.min(this.course.hookRange, pick.distance * 0.96));
		const jointData = RAPIER.JointData.rope(length, { x: 0, y: 0 }, { x: 0, y: 0 });
		this.activeJoint = this.world.createImpulseJoint(jointData, anchorBody, this.playerBody, true);
		this.activeAnchor = pick.anchor;
		this.ropeLength = length;
		this.hookChains += 1;
		return pick.anchor;
	}

	private detachHook(): boolean {
		if (!this.world || !this.activeJoint) return false;
		this.world.removeImpulseJoint(this.activeJoint, true);
		this.activeJoint = null;
		this.activeAnchor = null;
		this.ropeLength = 0;
		return true;
	}

	private applySwingAndSpeedClamp(dt: number): void {
		const pos = this.playerBody.translation();
		const vel = this.playerBody.linvel();
		let vx = vel.x;
		let vy = vel.y;

		if (this.activeAnchor) {
			const dx = this.activeAnchor.x - pos.x;
			const dy = this.activeAnchor.y - pos.y;
			const dist = Math.hypot(dx, dy);
			if (dist > 0.2) {
				// Tangent pointing rightward/forward around the anchor pylon
				const tx = -dy / dist;
				const ty = dx / dist;
				const dir = tx >= 0 ? 1 : -1;
				vx += tx * dir * SKYHOOK_SWING_PUMP_ACCEL * dt;
				vy += ty * dir * SKYHOOK_SWING_PUMP_ACCEL * dt;
			}
			// Gentle forward drive even near apex so momentum never stalls completely
			if (vx < 8) vx += 4.5 * dt;
		} else if (vx < 6.5) {
			vx += 2.2 * dt;
		}

		const speed = Math.hypot(vx, vy);
		if (speed > SKYHOOK_MAX_SPEED_MPS) {
			const scale = SKYHOOK_MAX_SPEED_MPS / speed;
			vx *= scale;
			vy *= scale;
		}
		this.playerBody.setLinvel({ x: vx, y: vy }, true);
	}

	step(dt: number, hookHeld: boolean, eventsOut: SkyhookStepEvents): void {
		eventsOut.latchedAnchorId = null;
		eventsOut.releasedHook = false;
		eventsOut.boosted = false;
		eventsOut.bounced = false;
		eventsOut.crashed = false;
		eventsOut.finished = false;
		if (!this.world) return;

		const posBefore = this.playerBody.translation();
		this.prevX = posBefore.x;
		this.prevY = posBefore.y;
		this.boostCooldown = Math.max(0, this.boostCooldown - dt);
		this.bounceCooldown = Math.max(0, this.bounceCooldown - dt);

		if (hookHeld && !this.lastHookHeld && !this.activeJoint) {
			const attached = this.attachToCandidate();
			if (attached) eventsOut.latchedAnchorId = attached.id;
		} else if (hookHeld && !this.activeJoint && this.lastHookHeld) {
			const attached = this.attachToCandidate();
			if (attached) eventsOut.latchedAnchorId = attached.id;
		} else if (!hookHeld && this.activeJoint) {
			eventsOut.releasedHook = this.detachHook();
		}
		this.lastHookHeld = hookHeld;

		this.applySwingAndSpeedClamp(dt);
		this.world.integrationParameters.dt = dt;
		this.world.step();

		this.elapsedSeconds += dt;
		const pos = this.playerBody.translation();
		const vel = this.playerBody.linvel();
		this.currX = pos.x;
		this.currY = pos.y;

		for (const ring of this.course.boostRings) {
			if (this.usedBoostRings.has(ring.id)) continue;
			if (Math.hypot(pos.x - ring.x, pos.y - ring.y) <= ring.radius + 0.55) {
				this.usedBoostRings.add(ring.id);
				this.boostCooldown = 0.25;
				this.playerBody.setLinvel(
					{
						x: Math.min(SKYHOOK_MAX_SPEED_MPS, vel.x + ring.impulseX),
						y: Math.max(-18, vel.y + ring.impulseY)
					},
					true
				);
				eventsOut.boosted = true;
			}
		}

		for (const pad of this.course.bouncePads) {
			const nearX = Math.abs(pos.x - pad.x) <= pad.halfW + 0.45;
			const nearY = Math.abs(pos.y - pad.y) <= pad.halfH + 0.65;
			if (nearX && nearY && this.bounceCooldown <= 0) {
				this.bounceCooldown = 0.22;
				this.playerBody.setLinvel(
					{
						x: Math.max(vel.x, 9.5),
						y: -pad.bounceSpeed
					},
					true
				);
				eventsOut.bounced = true;
			}
		}

		for (const hazard of this.course.hazards) {
			if (
				Math.abs(pos.x - hazard.x) <= hazard.halfW + 0.42 &&
				Math.abs(pos.y - hazard.y) <= hazard.halfH + 0.42
			) {
				eventsOut.crashed = true;
				return;
			}
		}

		if (pos.y > this.course.floorY || pos.y < this.course.ceilingY) {
			eventsOut.crashed = true;
			return;
		}

		if (
			pos.x >= this.course.finishX - this.course.finishRadius &&
			Math.hypot(pos.x - this.course.finishX, pos.y - this.course.finishY) <=
				this.course.finishRadius + 2.4
		) {
			eventsOut.finished = true;
		}
	}

	readSnapshot(out: SkyhookPhysicsSnapshot): SkyhookPhysicsSnapshot {
		const vel = this.playerBody.linvel();
		const candidate = this.activeAnchor
			? null
			: (selectBestAnchorCandidate(this.course, this.currX, this.currY, vel.x)?.anchor ?? null);
		out.prevX = this.prevX;
		out.prevY = this.prevY;
		out.currX = this.currX;
		out.currY = this.currY;
		out.vx = vel.x;
		out.vy = vel.y;
		out.speedMps = Math.hypot(vel.x, vel.y);
		out.elapsedSeconds = this.elapsedSeconds;
		out.hookChains = this.hookChains;
		out.activeAnchor = this.activeAnchor;
		out.candidateAnchor = candidate;
		out.ropeLength = this.ropeLength;
		out.bodyCount = this.world?.bodies.len() ?? 0;
		return out;
	}

	dispose(): void {
		this.activeJoint = null;
		this.activeAnchor = null;
		this.anchorBodies.clear();
		if (this.world) {
			try {
				this.world.free();
				changeResource('worlds', -1);
			} catch {
				// Ignore already-freed WASM world during abort teardown
			}
			this.world = null;
		}
	}
}
