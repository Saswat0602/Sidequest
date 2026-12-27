export type RicochetPhase = 'title' | 'aiming' | 'firing' | 'recalling' | 'paused' | 'game_over';

export type BrickKind = 'normal' | 'armored' | 'bomb';

export type PickupKind = 'plus_ball' | 'laser_row' | 'laser_col' | 'scatter';

export interface Brick {
	active: boolean;
	col: number;
	row: number;
	hp: number;
	maxHp: number;
	kind: BrickKind;
	hitFlash: number;
	scalePunch: number;
}

export interface Pickup {
	active: boolean;
	col: number;
	row: number;
	kind: PickupKind;
	triggeredThisTurn: boolean;
}

export interface Ball {
	active: boolean;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	wallBounces: number;
	recalling: boolean;
	scatterCooldown: number;
}

export interface Particle {
	active: boolean;
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	life: number;
	maxLife: number;
	colorHex: string;
}

export interface FloatingPopup {
	active: boolean;
	x: number;
	y: number;
	vy: number;
	text: string;
	life: number;
	maxLife: number;
	colorHex: string;
}

export interface LaserFlash {
	active: boolean;
	isRow: boolean;
	index: number;
	life: number;
}

export interface AimRayResult {
	readonly valid: boolean;
	readonly angleRad: number;
	readonly startX: number;
	readonly startY: number;
	readonly midX: number;
	readonly midY: number;
	readonly bounced: boolean;
	readonly endX: number;
	readonly endY: number;
}

export interface RicochetEvents {
	volleyLaunched: boolean;
	ballEmitted: boolean;
	wallBounce: boolean;
	brickHit: boolean;
	armorHit: boolean;
	brickBreak: boolean;
	plusBallPicked: boolean;
	laserTriggered: boolean;
	bombTriggered: boolean;
	scatterTriggered: boolean;
	comboSurge: boolean;
	allClear: boolean;
	rowDescended: boolean;
	dangerEntered: boolean;
	gameOver: boolean;
}

export interface RicochetSnapshot {
	readonly phase: RicochetPhase;
	readonly turn: number;
	readonly score: number;
	readonly ballCount: number;
	readonly maxBalls: number;
	readonly bricksBroken: number;
	readonly turnCombo: number;
	readonly fastForward: boolean;
	readonly dangerActive: boolean;
	readonly nextLaunchX: number | null;
}
