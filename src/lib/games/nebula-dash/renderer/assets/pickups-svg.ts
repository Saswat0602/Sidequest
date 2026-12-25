import type { RawSvgEntry } from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';

export const NEBULA_PICKUP_SVGS = {
	pu_overdrive: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" fill="#4c1d95" stroke="#e0c6db" stroke-width="2.4"/><polygon points="30,9 15,29 26,29 22,45 39,24 28,24" fill="#dfc36c" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/></svg>`
	},
	pu_beam: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><defs><linearGradient id="nd_pu_beam_pu3_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a98cc9"/><stop offset="100%" stop-color="#4338ca"/></linearGradient></defs><polygon points="27,3 48,15 48,39 27,51 6,39 6,15" fill="url(#nd_pu_beam_pu3_g)" stroke="#9edbe0" stroke-width="2.4" stroke-linejoin="round"/><text x="27" y="34" text-anchor="middle" font-family="Orbitron, sans-serif" font-weight="800" font-size="22" fill="#ffffff">L</text></svg>`
	},
	pu_shield: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" fill="#083344" stroke="#5fb4ad" stroke-width="2.5"/><path d="M27 11 L40 17 V28 C40 36 34 41 27 44 C20 41 14 36 14 28 V17 Z" fill="#2f8a8e" stroke="#ecfeff" stroke-width="2" stroke-linejoin="round"/><path d="M27 15 V40" stroke="#cffafe" stroke-width="1.6" opacity="0.7"/></svg>`
	},
	pu_repair: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><rect x="5" y="5" width="44" height="44" rx="12" fill="#296e4c" stroke="#a7f3d0" stroke-width="2.4"/><rect x="22" y="13" width="10" height="28" rx="2.5" fill="#ffffff"/><rect x="13" y="22" width="28" height="10" rx="2.5" fill="#ffffff"/></svg>`
	},
	pu_star_crystal: {
		w: 48,
		h: 48,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="nd_pu_star_crystal_pu10_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e8d79e"/><stop offset="50%" stop-color="#68c3c9"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs><polygon points="24,3 41,18 24,45 7,18" fill="url(#nd_pu_star_crystal_pu10_g)" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/><polygon points="24,8 33,18 24,36 15,18" fill="#ffffff" opacity="0.45"/></svg>`
	},
	pu_weapon_power: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><defs><linearGradient id="nd_pu_weapon_power_pu1_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e3969b"/><stop offset="100%" stop-color="#8f2220"/></linearGradient></defs><polygon points="27,3 48,15 48,39 27,51 6,39 6,15" fill="url(#nd_pu_weapon_power_pu1_g)" stroke="#dfc36c" stroke-width="2.4" stroke-linejoin="round"/><text x="27" y="34" text-anchor="middle" font-family="Orbitron, sans-serif" font-weight="800" font-size="22" fill="#ffffff">P</text></svg>`
	},
	pu_mega_nuke: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" fill="#242522" stroke="#d4ab4e" stroke-width="2.6"/><circle cx="27" cy="29" r="11" fill="#c9433e" stroke="#e8d79e" stroke-width="2"/><rect x="24" y="12" width="6" height="7" rx="1.5" fill="#d4ab4e"/><text x="27" y="34" text-anchor="middle" font-family="Orbitron, sans-serif" font-weight="800" font-size="14" fill="#ffffff">B</text></svg>`
	},
	pu_magnet: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" fill="#181816" stroke="#68c3c9" stroke-width="2.4"/><path d="M17 16 V29 A10 10 0 0 0 37 29 V16" fill="none" stroke="#c9433e" stroke-width="6" stroke-linecap="round"/><rect x="14" y="13" width="6" height="6" rx="1" fill="#dfdfda"/><rect x="34" y="13" width="6" height="6" rx="1" fill="#dfdfda"/></svg>`
	},
	pu_spread_shot: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><defs><linearGradient id="nd_pu_spread_shot_pu2_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dfb062"/><stop offset="100%" stop-color="#c2410c"/></linearGradient></defs><polygon points="27,3 48,15 48,39 27,51 6,39 6,15" fill="url(#nd_pu_spread_shot_pu2_g)" stroke="#e8d79e" stroke-width="2.4" stroke-linejoin="round"/><text x="27" y="34" text-anchor="middle" font-family="Orbitron, sans-serif" font-weight="800" font-size="22" fill="#ffffff">S</text></svg>`
	},
	pu_missile_pod: {
		w: 54,
		h: 54,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54"><defs><linearGradient id="nd_pu_missile_pod_pu4_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#68c3c9"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient></defs><polygon points="27,3 48,15 48,39 27,51 6,39 6,15" fill="url(#nd_pu_missile_pod_pu4_g)" stroke="#b8dde0" stroke-width="2.4" stroke-linejoin="round"/><text x="27" y="34" text-anchor="middle" font-family="Orbitron, sans-serif" font-weight="800" font-size="21" fill="#ffffff">M</text></svg>`
	},
	pu_wingmen: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#12241d" stroke="#62b38a" stroke-width="3.5"/><polygon points="32,14 40,34 32,30 24,34" fill="#9ed8ba"/><polygon points="20,28 27,46 20,42 13,46" fill="#62b38a"/><polygon points="44,28 51,46 44,42 37,46" fill="#62b38a"/></svg>`
	},
	pu_chrono: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#20172b" stroke="#a98cc9" stroke-width="3.5"/><circle cx="32" cy="32" r="15" fill="none" stroke="#e4d6f0" stroke-width="3"/><path d="M32 22 V32 L40 37" stroke="#a98cc9" stroke-width="3.5" stroke-linecap="round" fill="none"/></svg>`
	}
} as const satisfies Readonly<Record<string, RawSvgEntry>>;
