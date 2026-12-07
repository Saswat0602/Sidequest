export interface InputFrame {
	throttle: number;
	brake: number;
	steer: number;
	handbrake: boolean;
	resetPressed: boolean;
	pausePressed: boolean;
	cameraPressed: boolean;
	mutePressed: boolean;
}

export function createEmptyInputFrame(): InputFrame {
	return {
		throttle: 0,
		brake: 0,
		steer: 0,
		handbrake: false,
		resetPressed: false,
		pausePressed: false,
		cameraPressed: false,
		mutePressed: false
	};
}
