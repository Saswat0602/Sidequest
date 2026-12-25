import type { RawSvgEntry } from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';

export const NEBULA_PROJECTILE_SVGS = {
	wpn_vulcan_bolt: {
		w: 24,
		h: 52,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 52"><defs><linearGradient id="nd_wpn_vulcan_bolt_w1_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#dfc36c"/><stop offset="100%" stop-color="#d98c5a" stop-opacity="0"/></linearGradient></defs><rect x="6" y="4" width="12" height="44" rx="6" fill="url(#nd_wpn_vulcan_bolt_w1_g)"/><rect x="9.5" y="6" width="5" height="24" rx="2.5" fill="#ffffff"/></svg>`
	},
	wpn_twin_plasma: {
		w: 44,
		h: 56,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 56"><defs><linearGradient id="nd_wpn_twin_plasma_w2_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#68c3c9"/><stop offset="100%" stop-color="#1c6d73" stop-opacity="0"/></linearGradient></defs><rect x="5" y="4" width="11" height="48" rx="5.5" fill="url(#nd_wpn_twin_plasma_w2_g)"/><rect x="8" y="6" width="5" height="24" rx="2.5" fill="#ffffff"/><rect x="28" y="4" width="11" height="48" rx="5.5" fill="url(#nd_wpn_twin_plasma_w2_g)"/><rect x="31" y="6" width="5" height="24" rx="2.5" fill="#ffffff"/></svg>`
	},
	wpn_spread_shard: {
		w: 32,
		h: 46,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 46"><defs><linearGradient id="nd_wpn_spread_shard_w3_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e8d79e"/><stop offset="45%" stop-color="#d98c5a"/><stop offset="100%" stop-color="#a8322e" stop-opacity="0.1"/></linearGradient></defs><polygon points="16,3 28,18 16,43 4,18" fill="url(#nd_wpn_spread_shard_w3_g)" stroke="#dfc36c" stroke-width="1.4"/><polygon points="16,8 22,18 16,30 10,18" fill="#ffffff"/></svg>`
	},
	wpn_homing_missile: {
		w: 34,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 64"><defs><linearGradient id="nd_wpn_homing_missile_w4_jet" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e8d79e"/><stop offset="50%" stop-color="#d98c5a"/><stop offset="100%" stop-color="#a8322e" stop-opacity="0"/></linearGradient></defs><path d="M12 42 L17 62 L22 42 Z" fill="url(#nd_wpn_homing_missile_w4_jet)"/><path d="M10 34 L4 44 L12 42 Z M24 34 L30 44 L22 42 Z" fill="#c9433e"/><path d="M17 4 C22 10 23 18 23 42 L11 42 C11 18 12 10 17 4 Z" fill="#f1f5f9" stroke="#a1a199" stroke-width="1.2"/><path d="M17 4 C21 9 22 14 22.5 18 L11.5 18 C12 14 13 9 17 4 Z" fill="#b92b27"/><rect x="11" y="27" width="12" height="4" fill="#383935"/></svg>`
	},
	wpn_railgun_beam: {
		w: 36,
		h: 96,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 96"><defs><linearGradient id="nd_wpn_railgun_beam_w5_g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#8465a8" stop-opacity="0"/><stop offset="30%" stop-color="#a98cc9" stop-opacity="0.9"/><stop offset="50%" stop-color="#ffffff"/><stop offset="70%" stop-color="#68c3c9" stop-opacity="0.9"/><stop offset="100%" stop-color="#68c3c9" stop-opacity="0"/></linearGradient></defs><rect x="4" y="2" width="28" height="92" rx="14" fill="url(#nd_wpn_railgun_beam_w5_g)"/><rect x="14" y="4" width="8" height="88" rx="4" fill="#ffffff"/></svg>`
	},
	wpn_sonic_wave: {
		w: 76,
		h: 40,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 40"><defs><linearGradient id="nd_wpn_sonic_wave_w6_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#62b38a"/><stop offset="100%" stop-color="#296e4c" stop-opacity="0"/></linearGradient></defs><path d="M6 34 Q38 -6 70 34 Q38 14 6 34 Z" fill="url(#nd_wpn_sonic_wave_w6_g)"/><path d="M12 28 Q38 4 64 28" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/></svg>`
	},
	wpn_nova_orb: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="nd_wpn_nova_orb_w7_g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#68c3c9"/><stop offset="75%" stop-color="#6366f1" stop-opacity="0.8"/><stop offset="100%" stop-color="#312e81" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="29" fill="url(#nd_wpn_nova_orb_w7_g)"/><ellipse cx="32" cy="32" rx="25" ry="9" transform="rotate(-30 32 32)" fill="none" stroke="#e8d79e" stroke-width="2"/><ellipse cx="32" cy="32" rx="25" ry="9" transform="rotate(30 32 32)" fill="none" stroke="#9edbe0" stroke-width="2"/><circle cx="32" cy="32" r="10" fill="#ffffff"/></svg>`
	},
	wpn_nuke_torpedo: {
		w: 44,
		h: 72,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 72"><path d="M12 46 L4 62 L15 56 Z M32 46 L40 62 L29 56 Z" fill="#d4ab4e" stroke="#854d0e" stroke-width="1.2"/><path d="M22 4 C30 12 32 24 32 54 L12 54 C12 24 14 12 22 4 Z" fill="#242522" stroke="#d4ab4e" stroke-width="1.8"/><rect x="13" y="24" width="18" height="7" fill="#d4ab4e"/><circle cx="22" cy="40" r="6" fill="#68c3c9" stroke="#ffffff" stroke-width="1.4"/><path d="M16 54 L22 70 L28 54 Z" fill="#68c3c9"/></svg>`
	},
	wpn_cryo_shard: {
		w: 38,
		h: 68,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 38 68"><defs><linearGradient id="nd_wpn_cryo_shard_w13_ice" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#b8dde0"/><stop offset="75%" stop-color="#3a9aa1"/><stop offset="100%" stop-color="#154e52" stop-opacity="0"/></linearGradient></defs><polygon points="19,3 29,22 23,54 19,65 15,54 9,22" fill="url(#nd_wpn_cryo_shard_w13_ice)" stroke="#dcecee" stroke-width="1.5" stroke-linejoin="round"/><polygon points="19,8 24,23 19,44 14,23" fill="#ffffff" opacity="0.9"/><path d="M5 24 L13 28 L8 35 Z M33 24 L25 28 L30 35 Z" fill="#7dd3fc"/></svg>`
	},
	wpn_gravity_well: {
		w: 76,
		h: 76,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><defs><radialGradient id="nd_wpn_gravity_well_w14_bh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#020617"/><stop offset="36%" stop-color="#181816"/><stop offset="52%" stop-color="#c48cb8"/><stop offset="76%" stop-color="#6366f1" stop-opacity="0.7"/><stop offset="100%" stop-color="#68c3c9" stop-opacity="0"/></radialGradient></defs><circle cx="38" cy="38" r="35" fill="url(#nd_wpn_gravity_well_w14_bh)"/><ellipse cx="38" cy="38" rx="32" ry="11" transform="rotate(-24 38 38)" fill="none" stroke="#9edbe0" stroke-width="2.4" opacity="0.9"/><ellipse cx="38" cy="38" rx="26" ry="9" transform="rotate(24 38 38)" fill="none" stroke="#e0c6db" stroke-width="1.8" opacity="0.8"/><circle cx="38" cy="38" r="13" fill="#020617" stroke="#ffffff" stroke-width="1.6"/></svg>`
	},
	wpn_tesla_coil: {
		w: 46,
		h: 58,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 58"><defs><radialGradient id="nd_wpn_tesla_coil_w15_core" cx="50%" cy="45%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#9edbe0"/><stop offset="80%" stop-color="#3b82f6" stop-opacity="0.75"/><stop offset="100%" stop-color="#1d4ed8" stop-opacity="0"/></radialGradient></defs><circle cx="23" cy="26" r="20" fill="url(#nd_wpn_tesla_coil_w15_core)"/><polyline points="23,2 16,14 25,18 14,34 24,36 18,54" fill="none" stroke="#dcecee" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><polyline points="8,18 17,24 11,34" fill="none" stroke="#68c3c9" stroke-width="1.8" stroke-linecap="round"/><polyline points="38,18 29,24 35,34" fill="none" stroke="#68c3c9" stroke-width="1.8" stroke-linecap="round"/><circle cx="23" cy="24" r="6" fill="#ffffff"/></svg>`
	},
	wpn_hyper_beam: {
		w: 54,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 120"><defs><linearGradient id="nd_wpn_hyper_beam_w16_beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#68c3c9" stop-opacity="0"/><stop offset="22%" stop-color="#8465a8" stop-opacity="0.85"/><stop offset="50%" stop-color="#ffffff"/><stop offset="78%" stop-color="#5fb4ad" stop-opacity="0.85"/><stop offset="100%" stop-color="#68c3c9" stop-opacity="0"/></linearGradient></defs><rect x="2" y="0" width="50" height="120" fill="url(#nd_wpn_hyper_beam_w16_beam)"/><rect x="21" y="0" width="12" height="120" fill="#ffffff" opacity="0.95"/><ellipse cx="27" cy="28" rx="18" ry="4" fill="none" stroke="#dcecee" stroke-width="1.6" opacity="0.85"/><ellipse cx="27" cy="64" rx="20" ry="4.5" fill="none" stroke="#e0c6db" stroke-width="1.8" opacity="0.85"/><ellipse cx="27" cy="98" rx="17" ry="4" fill="none" stroke="#9edbe0" stroke-width="1.6" opacity="0.85"/></svg>`
	},
	wpn_enemy_orb: {
		w: 32,
		h: 32,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><radialGradient id="nd_wpn_enemy_orb_w9_g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#e3969b"/><stop offset="80%" stop-color="#b92b27"/><stop offset="100%" stop-color="#881337" stop-opacity="0"/></radialGradient></defs><circle cx="16" cy="16" r="14" fill="url(#nd_wpn_enemy_orb_w9_g)"/><circle cx="16" cy="16" r="6" fill="#ffffff"/></svg>`
	},
	wpn_enemy_needle: {
		w: 22,
		h: 48,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 48"><defs><linearGradient id="nd_wpn_enemy_needle_w10_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f472b6" stop-opacity="0"/><stop offset="65%" stop-color="#ec4899"/><stop offset="100%" stop-color="#ffffff"/></linearGradient></defs><polygon points="11,45 18,20 11,3 4,20" fill="url(#nd_wpn_enemy_needle_w10_g)"/><polygon points="11,42 14,26 8,26" fill="#ffffff"/></svg>`
	},
	wpn_enemy_chakram: {
		w: 48,
		h: 48,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M24 2 L30 16 L46 24 L30 30 L24 46 L18 30 L2 24 L18 16 Z" fill="#b92b27" stroke="#dfc36c" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="24" r="8" fill="#181816" stroke="#ffffff" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="#dfc36c"/></svg>`
	},
	wpn_boss_laser: {
		w: 56,
		h: 100,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 100"><defs><linearGradient id="nd_wpn_boss_laser_w12_b" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#b92b27" stop-opacity="0"/><stop offset="22%" stop-color="#d66970" stop-opacity="0.9"/><stop offset="50%" stop-color="#ffffff"/><stop offset="78%" stop-color="#d66970" stop-opacity="0.9"/><stop offset="100%" stop-color="#b92b27" stop-opacity="0"/></linearGradient></defs><rect x="2" y="0" width="52" height="100" fill="url(#nd_wpn_boss_laser_w12_b)"/><rect x="21" y="0" width="14" height="100" fill="#ffffff" opacity="0.92"/><circle cx="28" cy="14" r="12" fill="#ffffff" opacity="0.85"/></svg>`
	}
} as const satisfies Readonly<Record<string, RawSvgEntry>>;
