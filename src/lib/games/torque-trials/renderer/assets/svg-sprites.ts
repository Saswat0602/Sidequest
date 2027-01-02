import { TORQUE_UI_SVGS } from './sprites-ui.js';
import { TORQUE_VEHICLE_SVGS } from './sprites-vehicles.js';
import { TORQUE_WORLD_SVGS } from './sprites-world.js';

const LEGACY_ONLY_SVGS = {
	bridge_steel_truss:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 40" width="160" height="40"><rect x="2" y="2" width="156" height="9" rx="2" fill="#334155" stroke="#94a3b8" stroke-width="1.5"/><rect x="2" y="29" width="156" height="9" rx="2" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/><polyline points="8,30 32,10 56,30 80,10 104,30 128,10 152,30" fill="none" stroke="#64748b" stroke-width="3.2" stroke-linejoin="round"/><line x1="8" y1="6.5" x2="152" y2="6.5" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="10 8"/></svg>',
	gate_checkpoint:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 128" width="48" height="128"><rect x="18" y="16" width="12" height="110" rx="2" fill="#1e293b" stroke="#64748b" stroke-width="1.8"/><rect x="10" y="6" width="28" height="16" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/><circle cx="24" cy="14" r="4.5" fill="#38bdf8"/><line x1="24" y1="22" x2="24" y2="120" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 6"/></svg>',
	gate_finish_flag:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 140" width="64" height="140"><rect x="8" y="8" width="8" height="130" rx="2" fill="#94a3b8"/><rect x="16" y="12" width="42" height="28" rx="2" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.6"/><rect x="17" y="13" width="10" height="9" fill="#ffffff"/><rect x="37" y="13" width="10" height="9" fill="#ffffff"/><rect x="27" y="22" width="10" height="9" fill="#ffffff"/><rect x="47" y="22" width="10" height="9" fill="#ffffff"/><rect x="17" y="31" width="10" height="8" fill="#ffffff"/><rect x="37" y="31" width="10" height="8" fill="#ffffff"/><line x1="12" y1="40" x2="12" y2="138" stroke="#34d399" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="8 6"/></svg>',
	powerup_eco_fuel:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48"><circle cx="24" cy="24" r="20" fill="#17241d" stroke="#62b38a" stroke-width="2.6"/><path d="M24 11 C31 19 34 24 34 29 A10 10 0 0 1 14 29 C14 24 17 19 24 11 Z" fill="#4d9c75" stroke="#d7f0e2" stroke-width="1.6"/><path d="M21 29 C21 25 24 22 27 20" fill="none" stroke="#e9f7ef" stroke-width="1.8" stroke-linecap="round"/></svg>',
	powerup_shield:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48"><circle cx="24" cy="24" r="20" fill="#18222c" stroke="#7caae0" stroke-width="2.6"/><path d="M24 10 L36 15 V25 C36 32 30.5 36.5 24 39 C17.5 36.5 12 32 12 25 V15 Z" fill="#4f82bd" stroke="#d9e8f8" stroke-width="1.8" stroke-linejoin="round"/></svg>',
	prop_boost_pad:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 22" width="120" height="22"><rect x="2" y="4" width="116" height="14" rx="4" fill="#082f49" stroke="#38bdf8" stroke-width="1.8"/><polyline points="20,7 30,11 20,15" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><polyline points="46,7 56,11 46,15" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><polyline points="72,7 82,11 72,15" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><polyline points="94,7 104,11 94,15" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
	prop_ice_strip:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 20" width="140" height="20"><rect x="2" y="4" width="136" height="12" rx="4" fill="#0c4a6e" stroke="#7dd3fc" stroke-width="1.8"/><line x1="16" y1="8" x2="48" y2="8" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.6" stroke-linecap="round"/><line x1="68" y1="12" x2="114" y2="12" stroke="#bae6fd" stroke-opacity="0.7" stroke-width="1.6" stroke-linecap="round"/></svg>',
	prop_mud_patch:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 24" width="140" height="24"><path d="M4 20 Q26 6 54 14 T106 10 Q126 6 136 20 Z" fill="#451a03" stroke="#92400e" stroke-width="2"/><ellipse cx="42" cy="16" rx="10" ry="2.5" fill="#78350f"/><ellipse cx="96" cy="15" rx="12" ry="2.5" fill="#78350f"/></svg>',
	seesaw_beam:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 26" width="240" height="26"><rect x="3" y="3" width="234" height="20" rx="4" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/><rect x="8" y="5" width="224" height="4" fill="#38bdf8"/><circle cx="120" cy="13" r="6" fill="#0f172a" stroke="#f59e0b" stroke-width="2.4"/><line x1="22" y1="15" x2="98" y2="15" stroke="#475569" stroke-width="2" stroke-dasharray="8 6"/><line x1="142" y1="15" x2="218" y2="15" stroke="#475569" stroke-width="2" stroke-dasharray="8 6"/></svg>',
	seesaw_pivot:
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 56" width="64" height="56"><polygon points="32,8 58,52 6,52" fill="#1e293b" stroke="#64748b" stroke-width="2.2" stroke-linejoin="round"/><circle cx="32" cy="18" r="6.5" fill="#0f172a" stroke="#f59e0b" stroke-width="2.4"/></svg>'
} as const;

export const TORQUE_SVG_SOURCES = {
	...TORQUE_VEHICLE_SVGS,
	...TORQUE_WORLD_SVGS,
	...TORQUE_UI_SVGS,
	...LEGACY_ONLY_SVGS
} as const;

type BaseSpriteKey = keyof typeof TORQUE_SVG_SOURCES;

const LEGACY_SPRITE_ALIASES = {
	bridge_plank_wood: 'prop_bridge_plank',
	chassis_apex_rally: 'chassis_rally',
	chassis_buggy_mk1: 'chassis_dunebuggy',
	chassis_crawler_titan: 'chassis_diesel',
	chassis_monster_rig: 'chassis_monster',
	driver_helmet: 'driver_helmet_racing',
	fx_dust_puff: 'fx_dust_cloud',
	fx_exhaust_flame: 'fx_thruster_flame',
	fx_explosion_ring: 'fx_explosion',
	pickup_coin_bronze: 'coin_5',
	pickup_coin_gem: 'coin_500',
	pickup_coin_gold: 'coin_100',
	pickup_coin_silver: 'coin_25',
	pickup_fuel_can: 'pickup_fuel',
	powerup_magnet: 'pu_magnet',
	powerup_turbo: 'pu_turbo',
	prop_crush_crate: 'prop_crate_wood',
	prop_mine_barrel: 'prop_barrel_explosive',
	ramp_launch: 'prop_wooden_ramp',
	suspension_strut: 'suspension_spring',
	ui_pedal_brake: 'ctrl_brake',
	ui_pedal_gas: 'ctrl_gas',
	ui_star_medal: 'ui_star_rating',
	wheel_tread_heavy: 'tire_tractor',
	wheel_tread_slick: 'tire_slick',
	wheel_tread_standard: 'tire_offroad'
} as const satisfies Record<string, BaseSpriteKey>;

export type TorqueLegacyAliasKey = keyof typeof LEGACY_SPRITE_ALIASES;
export type TorqueSpriteKey = BaseSpriteKey | TorqueLegacyAliasKey;

export interface BakedTorqueSprites {
	readonly bitmaps: Readonly<Record<TorqueSpriteKey, HTMLCanvasElement>>;
	dispose(): void;
}

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Failed to decode Torque Trials SVG sprite'));
		};
		img.src = url;
	});
}

function rasterizeImage(img: HTMLImageElement, scale = 2): HTMLCanvasElement {
	const w = Math.max(16, Math.round((img.naturalWidth || 96) * scale));
	const h = Math.max(16, Math.round((img.naturalHeight || 96) * scale));
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (ctx) ctx.drawImage(img, 0, 0, w, h);
	return canvas;
}

function clearCanvases(list: readonly HTMLCanvasElement[]): void {
	for (let i = 0; i < list.length; i += 1) {
		list[i].width = 0;
		list[i].height = 0;
	}
}

export async function bakeTorqueSprites(isAborted?: () => boolean): Promise<BakedTorqueSprites> {
	const baseKeys = Object.keys(TORQUE_SVG_SOURCES) as BaseSpriteKey[];
	const bitmaps = {} as Record<TorqueSpriteKey, HTMLCanvasElement>;
	const uniqueCanvases: HTMLCanvasElement[] = [];

	for (let i = 0; i < baseKeys.length; i += 1) {
		if (isAborted?.()) {
			clearCanvases(uniqueCanvases);
			throw new DOMException('Sprite baking aborted', 'AbortError');
		}
		const key = baseKeys[i];
		const img = await loadSvgImage(TORQUE_SVG_SOURCES[key]);
		const canvas = rasterizeImage(img, 2);
		bitmaps[key] = canvas;
		uniqueCanvases.push(canvas);
	}

	const aliasKeys = Object.keys(LEGACY_SPRITE_ALIASES) as TorqueLegacyAliasKey[];
	for (let i = 0; i < aliasKeys.length; i += 1) {
		const alias = aliasKeys[i];
		bitmaps[alias] = bitmaps[LEGACY_SPRITE_ALIASES[alias]];
	}

	return {
		bitmaps,
		dispose(): void {
			clearCanvases(uniqueCanvases);
		}
	};
}
