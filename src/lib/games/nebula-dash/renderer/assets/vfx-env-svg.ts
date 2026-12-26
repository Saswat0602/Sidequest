import type { RawSvgEntry } from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';

export const NEBULA_VFX_ENV_SVGS = {
	vfx_emp_ring: {
		w: 120,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><radialGradient id="nd_vfx_emp_ring_v4_g" cx="50%" cy="50%" r="50%"><stop offset="65%" stop-color="#68c3c9" stop-opacity="0"/><stop offset="85%" stop-color="#68c3c9" stop-opacity="0.8"/><stop offset="94%" stop-color="#ffffff"/><stop offset="100%" stop-color="#8465a8" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="60" r="56" fill="url(#nd_vfx_emp_ring_v4_g)"/><circle cx="60" cy="60" r="46" fill="none" stroke="#dcecee" stroke-width="2" stroke-dasharray="14 8"/></svg>`
	},
	vfx_exp_01: {
		w: 84,
		h: 84,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84"><polygon points="42,4 49,30 76,22 55,42 78,60 49,54 42,80 35,54 6,60 29,42 8,22 35,30" fill="#dfc36c" stroke="#ffffff" stroke-width="1.5"/><circle cx="42" cy="42" r="15" fill="#ffffff"/></svg>`
	},
	vfx_exp_02: {
		w: 96,
		h: 96,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><radialGradient id="nd_vfx_exp_02_v2_g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#dfc36c"/><stop offset="70%" stop-color="#d98c5a"/><stop offset="100%" stop-color="#a8322e" stop-opacity="0"/></radialGradient></defs><circle cx="48" cy="48" r="44" fill="url(#nd_vfx_exp_02_v2_g)"/><circle cx="32" cy="34" r="16" fill="#fb923c" opacity="0.8"/><circle cx="64" cy="38" r="14" fill="#d98c5a" opacity="0.8"/><circle cx="52" cy="64" r="15" fill="#b36634" opacity="0.8"/><circle cx="48" cy="48" r="16" fill="#fef9c3"/></svg>`
	},
	vfx_exp_03: {
		w: 104,
		h: 104,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104"><circle cx="52" cy="52" r="40" fill="none" stroke="#d98c5a" stroke-width="5" stroke-dasharray="16 10" opacity="0.75"/><circle cx="52" cy="52" r="28" fill="none" stroke="#dfc36c" stroke-width="2.5" opacity="0.6"/><circle cx="20" cy="24" r="4" fill="#dfc36c"/><circle cx="84" cy="28" r="3.5" fill="#fb923c"/><circle cx="78" cy="82" r="4.5" fill="#c9433e"/><circle cx="24" cy="78" r="3" fill="#e8d79e"/></svg>`
	},
	vfx_muzzle_flash: {
		w: 44,
		h: 44,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><path d="M22 2 L28 24 L42 22 L28 32 L22 42 L16 32 L2 22 L16 24 Z" fill="#68c3c9"/><circle cx="22" cy="26" r="8" fill="#ffffff"/></svg>`
	},
	vfx_shield_dome: {
		w: 116,
		h: 116,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 116 116"><defs><radialGradient id="nd_vfx_shield_dome_v6_g" cx="50%" cy="50%" r="50%"><stop offset="55%" stop-color="#5fb4ad" stop-opacity="0.04"/><stop offset="88%" stop-color="#5fb4ad" stop-opacity="0.35"/><stop offset="100%" stop-color="#cbe9ec" stop-opacity="0.85"/></radialGradient></defs><circle cx="58" cy="58" r="52" fill="url(#nd_vfx_shield_dome_v6_g)" stroke="#9edbe0" stroke-width="2.4"/><path d="M26 30 A44 44 0 0 1 84 26" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.75"/></svg>`
	},
	vfx_thruster_jet: {
		w: 32,
		h: 60,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 60"><defs><linearGradient id="nd_vfx_thruster_jet_v7_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#68c3c9"/><stop offset="100%" stop-color="#1d4ed8" stop-opacity="0"/></linearGradient></defs><path d="M6 4 Q16 0 26 4 L16 58 Z" fill="url(#nd_vfx_thruster_jet_v7_g)"/><path d="M11 6 L21 6 L16 34 Z" fill="#ffffff"/></svg>`
	},
	env_boss_turret: {
		w: 56,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 64"><rect x="15" y="34" width="7" height="26" rx="2.5" fill="#dfdfda" stroke="#383935" stroke-width="1.2"/><rect x="34" y="34" width="7" height="26" rx="2.5" fill="#dfdfda" stroke="#383935" stroke-width="1.2"/><rect x="16.5" y="54" width="4" height="5" fill="#d66970"/><rect x="35.5" y="54" width="4" height="5" fill="#d66970"/><polygon points="28,6 48,18 46,42 28,50 10,42 8,18" fill="#242522" stroke="#f87171" stroke-width="2" stroke-linejoin="round"/><circle cx="28" cy="27" r="9" fill="#6e211e" stroke="#fecaca" stroke-width="1.8"/><circle cx="28" cy="27" r="4" fill="#dfb062"/></svg>`
	},
	env_boss_warning: {
		w: 320,
		h: 72,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 72"><defs><linearGradient id="nd_env_boss_warning_env5_bg" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#6e211e" stop-opacity="0"/><stop offset="18%" stop-color="#a8322e" stop-opacity="0.92"/><stop offset="82%" stop-color="#a8322e" stop-opacity="0.92"/><stop offset="100%" stop-color="#6e211e" stop-opacity="0"/></linearGradient></defs><rect x="0" y="6" width="320" height="60" fill="url(#nd_env_boss_warning_env5_bg)"/><line x1="20" y1="10" x2="300" y2="10" stroke="#dfc36c" stroke-width="3" stroke-dasharray="14 8"/><line x1="20" y1="62" x2="300" y2="62" stroke="#dfc36c" stroke-width="3" stroke-dasharray="14 8"/><polygon points="56,22 72,50 40,50" fill="#dfc36c" stroke="#181816" stroke-width="2" stroke-linejoin="round"/><rect x="54.2" y="31" width="3.6" height="10" rx="1" fill="#181816"/><circle cx="56" cy="45" r="2" fill="#181816"/><polygon points="264,22 280,50 248,50" fill="#dfc36c" stroke="#181816" stroke-width="2" stroke-linejoin="round"/><rect x="262.2" y="31" width="3.6" height="10" rx="1" fill="#181816"/><circle cx="264" cy="45" r="2" fill="#181816"/><g fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="square" stroke-linejoin="miter"><path d="M90 25 L94 47 L99 31 L104 47 L108 25"/><path d="M116 47 L122 25 L128 47 M118 40 H126"/><path d="M137 47 V25 H146 A5 5 0 0 1 146 35 H137 M143 35 L149 47"/><path d="M158 47 V25 L170 47 V25"/><path d="M180 25 V47"/><path d="M190 47 V25 L202 47 V25"/><path d="M226 28 A9 11 0 1 0 227 42 V36 H219"/></g></svg>`
	},
	env_dash_afterimage: {
		w: 110,
		h: 90,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 90"><defs><linearGradient id="nd_env_dash_afterimage_env9_wing" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#5fb4ad" stop-opacity="0.85"/><stop offset="100%" stop-color="#c48cb8" stop-opacity="0"/></linearGradient></defs><path d="M55 6 L8 78 L24 72 L55 26 L86 72 L102 78 Z" fill="url(#nd_env_dash_afterimage_env9_wing)"/><path d="M55 18 L24 68 M55 18 L86 68" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/><path d="M55 34 L34 74 M55 34 L76 74" fill="none" stroke="#e0c6db" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/></svg>`
	},
	env_laser_telegraph: {
		w: 72,
		h: 140,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 140"><defs><linearGradient id="nd_env_laser_telegraph_env7_bg" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#d66970" stop-opacity="0"/><stop offset="50%" stop-color="#d66970" stop-opacity="0.34"/><stop offset="100%" stop-color="#d66970" stop-opacity="0"/></linearGradient></defs><rect x="6" y="0" width="60" height="140" fill="url(#nd_env_laser_telegraph_env7_bg)"/><line x1="12" y1="0" x2="12" y2="140" stroke="#e3969b" stroke-width="2.2" stroke-dasharray="10 7"/><line x1="60" y1="0" x2="60" y2="140" stroke="#e3969b" stroke-width="2.2" stroke-dasharray="10 7"/><line x1="36" y1="0" x2="36" y2="140" stroke="#dfc36c" stroke-width="1.6" stroke-dasharray="5 5"/><path d="M24 32 L36 44 L48 32 M24 72 L36 84 L48 72 M24 112 L36 124 L48 112" fill="none" stroke="#dfc36c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
	},
	env_lock_reticle: {
		w: 72,
		h: 72,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><path d="M18 8 H8 V18 M54 8 H64 V18 M18 64 H8 V54 M54 64 H64 V54" fill="none" stroke="#5fb4ad" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="36" cy="36" r="19" fill="none" stroke="#d66970" stroke-width="1.8" stroke-dasharray="6 5"/><line x1="36" y1="12" x2="36" y2="23" stroke="#d66970" stroke-width="2"/><line x1="36" y1="49" x2="36" y2="60" stroke="#d66970" stroke-width="2"/><line x1="12" y1="36" x2="23" y2="36" stroke="#d66970" stroke-width="2"/><line x1="49" y1="36" x2="60" y2="36" stroke="#d66970" stroke-width="2"/><circle cx="36" cy="36" r="3" fill="#ffffff"/></svg>`
	},
	env_nebula_rift: {
		w: 220,
		h: 140,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140"><defs><radialGradient id="nd_env_nebula_rift_env2_a" cx="40%" cy="45%" r="50%"><stop offset="0%" stop-color="#8465a8" stop-opacity="0.65"/><stop offset="60%" stop-color="#4338ca" stop-opacity="0.25"/><stop offset="100%" stop-color="#050811" stop-opacity="0"/></radialGradient><radialGradient id="nd_env_nebula_rift_env2_b" cx="65%" cy="55%" r="48%"><stop offset="0%" stop-color="#5fb4ad" stop-opacity="0.55"/><stop offset="65%" stop-color="#1c6d73" stop-opacity="0.2"/><stop offset="100%" stop-color="#050811" stop-opacity="0"/></radialGradient></defs><ellipse cx="92" cy="68" rx="86" ry="56" fill="url(#nd_env_nebula_rift_env2_a)"/><ellipse cx="136" cy="76" rx="78" ry="48" fill="url(#nd_env_nebula_rift_env2_b)"/><circle cx="70" cy="48" r="2" fill="#ffffff"/><circle cx="145" cy="56" r="2.2" fill="#dcecee"/><circle cx="112" cy="84" r="1.6" fill="#f5d0fe"/><circle cx="164" cy="90" r="1.5" fill="#ffffff"/></svg>`
	},
	env_orbital_station: {
		w: 140,
		h: 140,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140"><circle cx="70" cy="70" r="52" fill="none" stroke="#383935" stroke-width="10"/><circle cx="70" cy="70" r="52" fill="none" stroke="#68c3c9" stroke-width="2" stroke-dasharray="18 12"/><rect x="65" y="6" width="10" height="128" rx="3" fill="#52524c" stroke="#a1a199" stroke-width="1.2"/><rect x="6" y="65" width="128" height="10" rx="3" fill="#52524c" stroke="#a1a199" stroke-width="1.2"/><circle cx="70" cy="70" r="20" fill="#181816" stroke="#9edbe0" stroke-width="2.5"/><circle cx="70" cy="70" r="10" fill="#68c3c9"/><circle cx="70" cy="70" r="4" fill="#ffffff"/></svg>`
	},
	env_planet_ringed: {
		w: 180,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><defs><radialGradient id="nd_env_planet_ringed_env1_pl" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#9edbe0"/><stop offset="45%" stop-color="#2563eb"/><stop offset="85%" stop-color="#221b2b"/><stop offset="100%" stop-color="#121211"/></radialGradient><linearGradient id="nd_env_planet_ringed_env1_rg" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#68c3c9" stop-opacity="0.15"/><stop offset="50%" stop-color="#a98cc9" stop-opacity="0.85"/><stop offset="100%" stop-color="#68c3c9" stop-opacity="0.15"/></linearGradient></defs><ellipse cx="90" cy="60" rx="82" ry="20" transform="rotate(-16 90 60)" fill="none" stroke="url(#nd_env_planet_ringed_env1_rg)" stroke-width="9"/><circle cx="90" cy="60" r="38" fill="url(#nd_env_planet_ringed_env1_pl)"/><path d="M56 54 Q90 66 124 46" fill="none" stroke="#93c5fd" stroke-width="3" opacity="0.35"/><path d="M54 68 Q90 80 126 60" fill="none" stroke="#cbe9ec" stroke-width="2" opacity="0.25"/><path d="M12 82 A82 20 -16 0 0 168 38" fill="none" stroke="url(#nd_env_planet_ringed_env1_rg)" stroke-width="9"/></svg>`
	},
	env_warp_gate: {
		w: 132,
		h: 132,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 132"><defs><radialGradient id="nd_env_warp_gate_env8_vtx" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="30%" stop-color="#68c3c9"/><stop offset="70%" stop-color="#7c3aed" stop-opacity="0.75"/><stop offset="100%" stop-color="#121211" stop-opacity="0"/></radialGradient></defs><circle cx="66" cy="66" r="54" fill="url(#nd_env_warp_gate_env8_vtx)"/><polygon points="46,12 86,12 120,46 120,86 86,120 46,120 12,86 12,46" fill="none" stroke="#a1a199" stroke-width="6" stroke-linejoin="round"/><polygon points="46,12 86,12 120,46 120,86 86,120 46,120 12,86 12,46" fill="none" stroke="#68c3c9" stroke-width="2" stroke-dasharray="14 8"/><circle cx="66" cy="66" r="34" fill="none" stroke="#e0c6db" stroke-width="2.2" stroke-dasharray="12 10"/><circle cx="66" cy="66" r="14" fill="#ffffff" opacity="0.9"/></svg>`
	},
	haz_asteroid: {
		w: 84,
		h: 84,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84"><polygon points="28,8 60,12 76,34 68,66 40,78 14,64 8,34" fill="#52524c" stroke="#a1a199" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="30" r="8" fill="#383935" stroke="#242522" stroke-width="1.5"/><circle cx="56" cy="48" r="10" fill="#383935" stroke="#242522" stroke-width="1.5"/><circle cx="34" cy="58" r="5" fill="#383935"/></svg>`
	},
	haz_space_mine: {
		w: 76,
		h: 76,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><g stroke="#a1a199" stroke-width="4" stroke-linecap="round"><line x1="38" y1="6" x2="38" y2="70"/><line x1="6" y1="38" x2="70" y2="38"/><line x1="15" y1="15" x2="61" y2="61"/><line x1="61" y1="15" x2="15" y2="61"/></g><circle cx="38" cy="38" r="22" fill="#242522" stroke="#d66970" stroke-width="2.2"/><circle cx="38" cy="38" r="9" fill="#c9433e" stroke="#e8d79e" stroke-width="2"/><circle cx="38" cy="38" r="3.5" fill="#ffffff"/></svg>`
	},
	haz_warp_portal: {
		w: 100,
		h: 100,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="nd_haz_warp_portal_v10_g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#c48cb8"/><stop offset="75%" stop-color="#7c3aed" stop-opacity="0.7"/><stop offset="100%" stop-color="#221b2b" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(#nd_haz_warp_portal_v10_g)"/><path d="M50 14 A36 36 0 0 1 84 62" fill="none" stroke="#f5d0fe" stroke-width="3" stroke-linecap="round"/><path d="M50 86 A36 36 0 0 1 16 38" fill="none" stroke="#68c3c9" stroke-width="3" stroke-linecap="round"/><path d="M50 24 A26 26 0 0 1 74 56" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/><path d="M50 76 A26 26 0 0 1 26 44" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>`
	}
} as const satisfies Readonly<Record<string, RawSvgEntry>>;
