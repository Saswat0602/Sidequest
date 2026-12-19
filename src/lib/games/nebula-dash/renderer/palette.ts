export interface NebulaPalette {
	readonly background: number;
	readonly surround: number;
	readonly corridorBg: number;
	readonly corridorBorder: number;
	readonly gridLine: number;
	readonly nebulaInner: number;
	readonly nebulaChrono: number;
	readonly starColors: readonly number[];
	readonly shieldRing: number;
	readonly shieldSurge: number;
	readonly grazeRing: number;
	readonly telegraph: number;
	readonly bossBarBg: number;
	readonly bossTurretAlive: number;
	readonly bossTurretDead: number;
	readonly arcCore: number;
	readonly scrapColor: number;
}

export const NIGHT_NEBULA_PALETTE: NebulaPalette = {
	background: 0x0b0e11,
	surround: 0x080a0d,
	corridorBg: 0x0d1216,
	corridorBorder: 0x24343b,
	gridLine: 0x162126,
	nebulaInner: 0x136f75,
	nebulaChrono: 0x5c3e78,
	starColors: [0xf4f4f1, 0xa8dce0, 0xc8b8de, 0xe8cb80, 0xd9a0a8],
	shieldRing: 0x68c3c9,
	shieldSurge: 0x7caae0,
	grazeRing: 0x62b38a,
	telegraph: 0xd4ab4e,
	bossBarBg: 0x1c1c1a,
	bossTurretAlive: 0xd66970,
	bossTurretDead: 0x262623,
	arcCore: 0xf4e3a6,
	scrapColor: 0xd49a4c
};

export const DAY_NEBULA_PALETTE: NebulaPalette = {
	background: 0x161f26,
	surround: 0x11181e,
	corridorBg: 0x1a262e,
	corridorBorder: 0x3a525c,
	gridLine: 0x24343d,
	nebulaInner: 0x1c848b,
	nebulaChrono: 0x6c4c8a,
	starColors: [0xf7f8f6, 0xbce6ea, 0xd6cae6, 0xedd598, 0xe4b4bc],
	shieldRing: 0x72cdd3,
	shieldSurge: 0x8bb6e8,
	grazeRing: 0x70c298,
	telegraph: 0xe0ba60,
	bossBarBg: 0x222a30,
	bossTurretAlive: 0xe0757c,
	bossTurretDead: 0x303a40,
	arcCore: 0xf8ebc0,
	scrapColor: 0xe0a958
};

export function hexToPixiColor(hex: string): number {
	const cleaned = hex.startsWith('#') ? hex.slice(1) : hex;
	const parsed = Number.parseInt(cleaned, 16);
	return Number.isFinite(parsed) ? parsed : 0x68c3c9;
}
