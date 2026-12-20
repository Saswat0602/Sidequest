export interface TouchInputOverride {
	throttle: number;
	brake: number;
	steer: number;
	handbrake: boolean;
}

export interface InputFrame {
	throttle: number;
	brake: number;
	steer: number;
	handbrake: boolean;
	rewindHeld: boolean;
	resetPressed: boolean;
	pausePressed: boolean;
	cameraPressed: boolean;
	mutePressed: boolean;
	shiftUpPressed?: boolean;
	shiftDownPressed?: boolean;
}

export function createEmptyInputFrame(): InputFrame {
	return {
		throttle: 0,
		brake: 0,
		steer: 0,
		handbrake: false,
		rewindHeld: false,
		resetPressed: false,
		pausePressed: false,
		cameraPressed: false,
		mutePressed: false,
		shiftUpPressed: false,
		shiftDownPressed: false
	};
}
