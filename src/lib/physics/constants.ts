export const GRAVITY = 9.81;

export const VEHICLE_CONSTANTS = {
	wheelbase: 2.75,
	wheelRadius: 0.34,
	carHalfWidth: 0.95,
	maxSteerLowSpeed: 0.52,
	maxSteerHighSpeed: 0.16,
	steerSpeedTransition: 55,
	engineAccel: 19.5,
	brakeDecel: 27.0,
	reverseAccel: 10.5,
	maxReverseSpeed: 14.0,
	aeroDrag: 0.0038,
	rollingDrag: 0.016,
	cornerStiffness: 9.2,
	maxLateralAccel: 21.5,
	handbrakeGripScale: 0.38,
	yawResponseRate: 11.5,
	maxYawRate: 2.45,
	barrierRestitution: 0.22,
	barrierTangentialRetention: 0.86,
	kerbRumbleFrequency: 11.5,
	idleRpm: 2200,
	maxRpm: 8800,
	gearTopSpeeds: [14, 24, 34, 44, 54, 66] as readonly number[]
} as const;
