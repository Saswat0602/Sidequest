import { changeResource } from '#lib/platform/engine/runtime-resources.js';
import RAPIER from '@dimforge/rapier2d-compat';
import {
	type SkyhookAnchorNode,
	type SkyhookCourseDefinition
} from '#lib/games/skyhook/game/courses.js';
import {
	evalAnchorPosition,
	evalHazardCenter,
	getHazardPulseState,
	selectBestAnchorCandidate,
	SKYHOOK_MAX_SPEED_MPS,
	SKYHOOK_SWING_PUMP_ACCEL
} from '#lib/games/skyhook/game/rules.js';

const BASE_GRAVITY = 17.5;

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
	inUpdraft: boolean;
	anchorBroke: boolean;
	relicCollected: boolean;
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
	activeAnchorIndex: number;
	candidateAnchor: SkyhookAnchorNode | null;
	ropeLength: number;
	bodyCount: number;
	inUpdraft: boolean;
	gravityScale: number;
	relicMask: number;
	anchorTimers: Float64Array;
	anchorBroken: Uint8Array;
}

export class SkyhookRapierWorld {
	private readonly course: SkyhookCourseDefinition;
	private world: RAPIER.World | null;
	private readonly playerBody: RAPIER.RigidBody;
	private readonly anchorBodies = new Map<string, RAPIER.RigidBody>();
	private readonly anchorTimers: Float64Array;
	private readonly anchorBroken: Uint8Array;
	private readonly anchorPosX: Float64Array;
	private readonly anchorPosY: Float64Array;
	private readonly usedBoostRings: Uint8Array;
	private readonly collectedRelics: Uint8Array;
	private readonly hazardScratch = { x: 0, y: 0 };
	private readonly anchorScratch = { x: 0, y: 0 };
	private relicMask = 0;
	private activeJoint: RAPIER.ImpulseJoint | null = null;
	private activeAnchor: SkyhookAnchorNode | null = null;
	private activeAnchorIndex = -1;
	private ropeLength = 0;
	private prevX: number;
	private prevY: number;
	private currX: number;
	private currY: number;
	private elapsedSeconds = 0;
	private hookChains = 0;
	private boostCooldown = 0;
	private bounceCooldown = 0;
	private inUpdraft = false;
	private gravityScale = 1;
	private lastHookHeld = false;

	constructor(course: SkyhookCourseDefinition) {
		this.course = course;
		this.world = new RAPIER.World({ x: 0, y: BASE_GRAVITY });
		changeResource('worlds', 1);

		this.anchorTimers = new Float64Array(course.anchors.length);
		this.anchorBroken = new Uint8Array(course.anchors.length);
		this.anchorPosX = new Float64Array(course.anchors.length);
		this.anchorPosY = new Float64Array(course.anchors.length);
		this.usedBoostRings = new Uint8Array(course.boostRings.length);
		this.collectedRelics = new Uint8Array(course.relics.length);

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

		for (let i = 0; i < course.anchors.length; i += 1) {
			const anchor = course.anchors[i];
			this.anchorTimers[i] = anchor.breakawaySec ?? 0;
			evalAnchorPosition(anchor, 0, this.anchorScratch);
			this.anchorPosX[i] = this.anchorScratch.x;
			this.anchorPosY[i] = this.anchorScratch.y;
			const body = this.world.createRigidBody(
				RAPIER.RigidBodyDesc.fixed().setTranslation(this.anchorScratch.x, this.anchorScratch.y)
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
		const pick = selectBestAnchorCandidate(
			this.course,
			pos.x,
			pos.y,
			vel.x,
			this.anchorBroken,
			this.elapsedSeconds
		);
		if (!pick) return null;

		const anchorBody = this.anchorBodies.get(pick.anchor.id);
		if (!anchorBody) return null;

		const length = Math.max(2.6, Math.min(this.course.hookRange, pick.distance * 0.96));
		const jointData = RAPIER.JointData.rope(length, { x: 0, y: 0 }, { x: 0, y: 0 });
		this.activeJoint = this.world.createImpulseJoint(jointData, anchorBody, this.playerBody, true);
		this.activeAnchor = pick.anchor;
		this.activeAnchorIndex = pick.index;
		this.ropeLength = length;
		this.hookChains += 1;
		return pick.anchor;
	}

	private detachHook(applyReleaseBoost = false): boolean {
		if (!this.world || !this.activeJoint) return false;
		const boost = applyReleaseBoost ? (this.activeAnchor?.boostMultiplier ?? 1) : 1;
		this.world.removeImpulseJoint(this.activeJoint, true);
		if (boost > 1) {
			const vel = this.playerBody.linvel();
			let vx = vel.x * boost;
			let vy = vel.y * (1 + (boost - 1) * 0.5);
			const speed = Math.hypot(vx, vy);
			if (speed > SKYHOOK_MAX_SPEED_MPS) {
				const scale = SKYHOOK_MAX_SPEED_MPS / speed;
				vx *= scale;
				vy *= scale;
			}
			this.playerBody.setLinvel({ x: vx, y: vy }, true);
		}
		this.activeJoint = null;
		this.activeAnchor = null;
		this.activeAnchorIndex = -1;
		this.ropeLength = 0;
		return true;
	}

	private updateMovingAnchors(): void {
		for (let i = 0; i < this.course.anchors.length; i += 1) {
			const anchor = this.course.anchors[i];
			if (!((anchor.freqHz ?? 0) > 0)) continue;
			evalAnchorPosition(anchor, this.elapsedSeconds, this.anchorScratch);
			this.anchorPosX[i] = this.anchorScratch.x;
			this.anchorPosY[i] = this.anchorScratch.y;
			const body = this.anchorBodies.get(anchor.id);
			body?.setTranslation({ x: this.anchorScratch.x, y: this.anchorScratch.y }, true);
		}
	}

	private applySwingAndSpeedClamp(dt: number): void {
		const pos = this.playerBody.translation();
		const vel = this.playerBody.linvel();
		let vx = vel.x;
		let vy = vel.y;

		if (this.activeAnchor && this.activeAnchorIndex >= 0) {
			const ax = this.anchorPosX[this.activeAnchorIndex];
			const ay = this.anchorPosY[this.activeAnchorIndex];
			const dx = ax - pos.x;
			const dy = ay - pos.y;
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

		let inUpdraft = false;
		for (let i = 0; i < this.course.updrafts.length; i += 1) {
			const zone = this.course.updrafts[i];
			if (Math.abs(pos.x - zone.x) <= zone.halfW && Math.abs(pos.y - zone.y) <= zone.halfH) {
				const fx = zone.forceX ?? 0;
				const fy = zone.forceY ?? -zone.liftAccel;
				vx += fx * dt;
				vy += fy * dt;
				inUpdraft = true;
			}
		}
		this.inUpdraft = inUpdraft;

		let gravityScale = 1;
		for (let i = 0; i < this.course.gravityZones.length; i += 1) {
			const gz = this.course.gravityZones[i];
			if (Math.abs(pos.x - gz.x) <= gz.halfW && Math.abs(pos.y - gz.y) <= gz.halfH) {
				gravityScale = gz.gravityScale;
				break;
			}
		}
		this.gravityScale = gravityScale;
		if (gravityScale !== 1) {
			vy += (gravityScale - 1) * BASE_GRAVITY * dt;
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
		eventsOut.inUpdraft = false;
		eventsOut.anchorBroke = false;
		eventsOut.relicCollected = false;
		eventsOut.crashed = false;
		eventsOut.finished = false;
		if (!this.world) return;

		const posBefore = this.playerBody.translation();
		this.prevX = posBefore.x;
		this.prevY = posBefore.y;
		this.boostCooldown = Math.max(0, this.boostCooldown - dt);
		this.bounceCooldown = Math.max(0, this.bounceCooldown - dt);

		this.updateMovingAnchors();

		if (hookHeld && !this.activeJoint) {
			const attached = this.attachToCandidate();
			if (attached) eventsOut.latchedAnchorId = attached.id;
		} else if (!hookHeld && this.activeJoint) {
			eventsOut.releasedHook = this.detachHook(true);
		}
		this.lastHookHeld = hookHeld;

		if (
			this.activeAnchor &&
			this.activeAnchorIndex >= 0 &&
			(this.activeAnchor.breakawaySec ?? 0) > 0
		) {
			this.anchorTimers[this.activeAnchorIndex] -= dt;
			if (this.anchorTimers[this.activeAnchorIndex] <= 0) {
				this.anchorTimers[this.activeAnchorIndex] = 0;
				this.anchorBroken[this.activeAnchorIndex] = 1;
				this.detachHook();
				eventsOut.anchorBroke = true;
			}
		}

		this.applySwingAndSpeedClamp(dt);
		eventsOut.inUpdraft = this.inUpdraft;
		this.world.integrationParameters.dt = dt;
		this.world.step();

		this.elapsedSeconds += dt;
		const pos = this.playerBody.translation();
		const vel = this.playerBody.linvel();
		this.currX = pos.x;
		this.currY = pos.y;

		for (let i = 0; i < this.course.boostRings.length; i += 1) {
			if (this.usedBoostRings[i] === 1) continue;
			const ring = this.course.boostRings[i];
			if (Math.hypot(pos.x - ring.x, pos.y - ring.y) <= ring.radius + 0.55) {
				this.usedBoostRings[i] = 1;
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

		for (let i = 0; i < this.course.bouncePads.length; i += 1) {
			const pad = this.course.bouncePads[i];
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

		for (let i = 0; i < this.course.relics.length; i += 1) {
			if (this.collectedRelics[i] === 1) continue;
			const relic = this.course.relics[i];
			if (Math.hypot(pos.x - relic.x, pos.y - relic.y) <= 1.25) {
				this.collectedRelics[i] = 1;
				this.relicMask |= 1 << relic.bitIndex;
				eventsOut.relicCollected = true;
			}
		}

		for (let i = 0; i < this.course.hazards.length; i += 1) {
			const hazard = this.course.hazards[i];
			if (getHazardPulseState(hazard, this.elapsedSeconds) !== 'active') continue;
			evalHazardCenter(hazard, this.elapsedSeconds, this.hazardScratch);
			if (
				Math.abs(pos.x - this.hazardScratch.x) <= hazard.halfW + 0.42 &&
				Math.abs(pos.y - this.hazardScratch.y) <= hazard.halfH + 0.42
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
		if (!this.world) {
			out.prevX = this.prevX;
			out.prevY = this.prevY;
			out.currX = this.currX;
			out.currY = this.currY;
			out.vx = 0;
			out.vy = 0;
			out.speedMps = 0;
			out.elapsedSeconds = this.elapsedSeconds;
			out.hookChains = this.hookChains;
			out.activeAnchor = null;
			out.activeAnchorIndex = -1;
			out.candidateAnchor = null;
			out.ropeLength = 0;
			out.bodyCount = 0;
			out.inUpdraft = false;
			out.gravityScale = 1;
			out.relicMask = this.relicMask;
			out.anchorTimers = this.anchorTimers;
			out.anchorBroken = this.anchorBroken;
			return out;
		}
		const vel = this.playerBody.linvel();
		const candidate = this.activeAnchor
			? null
			: (selectBestAnchorCandidate(
					this.course,
					this.currX,
					this.currY,
					vel.x,
					this.anchorBroken,
					this.elapsedSeconds
				)?.anchor ?? null);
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
		out.activeAnchorIndex = this.activeAnchorIndex;
		out.candidateAnchor = candidate;
		out.ropeLength = this.ropeLength;
		out.bodyCount = this.world?.bodies.len() ?? 0;
		out.inUpdraft = this.inUpdraft;
		out.gravityScale = this.gravityScale;
		out.relicMask = this.relicMask;
		out.anchorTimers = this.anchorTimers;
		out.anchorBroken = this.anchorBroken;
		return out;
	}

	dispose(): void {
		this.activeJoint = null;
		this.activeAnchor = null;
		this.activeAnchorIndex = -1;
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
