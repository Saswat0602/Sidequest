import type { InputFrame } from '#lib/input/types.js';
import type { VehicleState } from '#lib/physics/types.js';
import { createVehicleState, resetVehicleToCenterline, stepVehicle } from '#lib/physics/vehicle.js';
import { createEmptyTrackProjection, TrackSpatialIndex } from '#lib/track/surface.js';
import type { SurfaceType, TrackDefinition, TrackProjection } from '#lib/track/types.js';

export interface TelemetrySnapshot {
	speedKmh: number;
	gear: number;
	rpmNormalized: number;
	surface: SurfaceType;
	onKerb: boolean;
	hitBarrier: boolean;
}

/**
 * Pure simulation session managing a drivable circuit run without Three.js or DOM dependencies.
 */
export class FreeDriveSession {
	readonly definition: TrackDefinition;
	readonly trackIndex: TrackSpatialIndex;
	readonly vehicle: VehicleState;
	private readonly scratchProjection: TrackProjection;

	constructor(definition: TrackDefinition) {
		this.definition = definition;
		this.trackIndex = new TrackSpatialIndex(definition);
		this.vehicle = createVehicleState(this.trackIndex, 0, 0);
		this.scratchProjection = createEmptyTrackProjection();
	}

	step(dt: number, input: InputFrame): void {
		if (input.resetPressed) {
			resetVehicleToCenterline(this.vehicle, this.trackIndex);
			return;
		}
		stepVehicle(this.vehicle, input, this.trackIndex, dt, this.scratchProjection);
	}

	readTelemetry(out: TelemetrySnapshot): TelemetrySnapshot {
		out.speedKmh = Math.round(this.vehicle.speed * 3.6);
		out.gear = this.vehicle.gear;
		out.rpmNormalized = Math.max(0, Math.min(1, (this.vehicle.rpm - 2200) / (8800 - 2200)));
		out.surface = this.vehicle.surface;
		out.onKerb = this.vehicle.onKerb;
		out.hitBarrier = this.vehicle.hitBarrier;
		return out;
	}
}
