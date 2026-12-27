export const GRID_COLS = 7;
export const GRID_ROWS = 9;
export const DANGER_ROW = 6;
export const BREACH_ROW = 8;

export const CHAMBER_WIDTH = 420;
export const CHAMBER_HEIGHT = 600;
export const CHAMBER_PAD_TOP = 32;
export const CHAMBER_PAD_BOTTOM = 44;
export const CELL_W = CHAMBER_WIDTH / GRID_COLS;
export const CELL_H = 52;
export const BRICK_GAP = 3;

export const LAUNCH_Y = CHAMBER_HEIGHT - 18;
export const BALL_RADIUS = 7;
export const BALL_SPEED = 700;
export const BALL_EMIT_INTERVAL_SEC = 0.055;
export const STARTING_BALLS = 5;

export const MIN_AIM_ANGLE_RAD = (8 * Math.PI) / 180;
export const CANCEL_AIM_DELTA_Y = -18;
export const HORIZONTAL_STALL_VY_THRESHOLD = 46;
export const HORIZONTAL_STALL_NUDGE_VY = 72;

export const MAX_BALLS = 250;
export const MAX_BRICKS = GRID_COLS * GRID_ROWS;
export const MAX_PICKUPS = 32;
export const MAX_PARTICLES = 180;
export const MAX_POPUPS = 40;
export const MAX_LASER_FLASHES = 6;

export const MIN_MS_PER_TURN = 800;

export function getBrickRect(
	col: number,
	row: number
): { x: number; y: number; w: number; h: number } {
	return {
		x: col * CELL_W + BRICK_GAP,
		y: CHAMBER_PAD_TOP + row * CELL_H + BRICK_GAP,
		w: CELL_W - BRICK_GAP * 2,
		h: CELL_H - BRICK_GAP * 2
	};
}

export function getCellCenter(col: number, row: number): { x: number; y: number } {
	return {
		x: (col + 0.5) * CELL_W,
		y: CHAMBER_PAD_TOP + (row + 0.5) * CELL_H
	};
}
