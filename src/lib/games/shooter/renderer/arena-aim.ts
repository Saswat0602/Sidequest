interface Point {
	x: number;
	y: number;
}
interface Size {
	width: number;
	height: number;
}

/** The arena stage translates (including shake) and scales around the origin. */
export function mapArenaAim(
	clientX: number,
	clientY: number,
	rect: Size & { left: number; top: number },
	screen: Size,
	stage: { position: Point; scale: Point },
	out: Point
): void {
	if (!rect.width || !rect.height) return;
	out.x = (((clientX - rect.left) * screen.width) / rect.width - stage.position.x) / stage.scale.x;
	out.y = (((clientY - rect.top) * screen.height) / rect.height - stage.position.y) / stage.scale.y;
}
