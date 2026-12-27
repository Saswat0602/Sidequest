export type StackTowerMode = 'classic' | 'rush';

export type StackTowerPhase = 'title' | 'playing' | 'paused' | 'game_over';

export type StackPaletteId = 'dawn' | 'harbor' | 'amber' | 'nocturne';

export type GlideAxis = 'x' | 'z';

export interface PlacedSlab {
	x: number;
	z: number;
	w: number;
	d: number;
	level: number;
	colorHex: number;
	perfect: boolean;
}

export interface MovingSlab {
	x: number;
	z: number;
	w: number;
	d: number;
	level: number;
	axis: GlideAxis;
	dir: 1 | -1;
	speed: number;
	colorHex: number;
}

export interface DebrisSlab {
	active: boolean;
	x: number;
	y: number;
	z: number;
	w: number;
	d: number;
	vx: number;
	vy: number;
	vz: number;
	rx: number;
	ry: number;
	rz: number;
	vrx: number;
	vrz: number;
	alpha: number;
	colorHex: number;
}

export interface DropEvent {
	readonly placed: boolean;
	readonly missed: boolean;
	readonly perfect: boolean;
	readonly expanded: boolean;
	readonly enteredFever: boolean;
	readonly milestone10: boolean;
	readonly dangerThin: boolean;
	readonly passedBest: boolean;
	readonly level: number;
	readonly combo: number;
	readonly delta: number;
}

export interface StackTowerSnapshot {
	readonly phase: StackTowerPhase;
	readonly mode: StackTowerMode;
	readonly height: number;
	readonly score: number;
	readonly combo: number;
	readonly maxCombo: number;
	readonly perfectCount: number;
	readonly rushTimeLeftSec: number;
	readonly feverActive: boolean;
	readonly widthRatio: number;
	readonly passedBest: boolean;
	readonly rushExpired: boolean;
	readonly paletteId: StackPaletteId;
}
