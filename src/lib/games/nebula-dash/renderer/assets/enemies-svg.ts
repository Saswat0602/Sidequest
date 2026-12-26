import type { RawSvgEntry } from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';

export const NEBULA_ENEMY_SVGS = {
	enemy_scout: {
		w: 72,
		h: 72,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><defs><linearGradient id="nd_enemy_scout_e1_hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e3969b"/><stop offset="100%" stop-color="#9f1239"/></linearGradient></defs><path d="M36 10 L10 26 L18 48 L36 38 L54 48 L62 26 Z" fill="url(#nd_enemy_scout_e1_hull)" stroke="#fda4af" stroke-width="1.4" stroke-linejoin="round"/><path d="M36 64 L46 30 L42 12 L30 12 L26 30 Z" fill="#242522" stroke="#d66970" stroke-width="1.4"/><polygon points="36,52 41,38 36,30 31,38" fill="#dfc36c" stroke="#ffffff" stroke-width="1"/><path d="M26 48 L22 60 M46 48 L50 60" stroke="#e3969b" stroke-width="2.2" stroke-linecap="round"/></svg>`
	},
	enemy_dart: {
		w: 70,
		h: 82,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 82"><defs><linearGradient id="nd_enemy_dart_e2_hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb923c"/><stop offset="100%" stop-color="#b91c1c"/></linearGradient></defs><path d="M35 12 L8 20 L22 46 L35 38 L48 46 L62 20 Z" fill="#242522" stroke="#d98c5a" stroke-width="1.5" stroke-linejoin="round"/><path d="M35 78 L47 30 L41 8 L29 8 L23 30 Z" fill="url(#nd_enemy_dart_e2_hull)" stroke="#fed7aa" stroke-width="1.4" stroke-linejoin="round"/><circle cx="35" cy="40" r="6" fill="#e8d79e" stroke="#a8322e" stroke-width="1.5"/><polygon points="35,76 39,62 31,62" fill="#ffffff"/></svg>`
	},
	enemy_interceptor: {
		w: 90,
		h: 82,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 82"><defs><linearGradient id="nd_enemy_interceptor_e3_hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a98cc9"/><stop offset="100%" stop-color="#581c87"/></linearGradient></defs><path d="M45 16 L8 36 L14 68 L30 48 L45 54 L60 48 L76 68 L82 36 Z" fill="url(#nd_enemy_interceptor_e3_hull)" stroke="#e9d5ff" stroke-width="1.5" stroke-linejoin="round"/><rect x="20" y="54" width="6" height="20" rx="2" fill="#d66970"/><rect x="64" y="54" width="6" height="20" rx="2" fill="#d66970"/><path d="M45 64 L57 34 L52 12 L38 12 L33 34 Z" fill="#181816" stroke="#a98cc9" stroke-width="1.5"/><polygon points="45,52 51,36 45,28 39,36" fill="#d66970" stroke="#f0cfd1" stroke-width="1.2"/></svg>`
	},
	enemy_gunship: {
		w: 102,
		h: 90,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 102 90"><defs><linearGradient id="nd_enemy_gunship_e4_armor" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#75756d"/><stop offset="100%" stop-color="#242522"/></linearGradient></defs><polygon points="24,14 78,14 96,42 84,74 51,84 18,74 6,42" fill="url(#nd_enemy_gunship_e4_armor)" stroke="#d49a4c" stroke-width="2" stroke-linejoin="round"/><rect x="24" y="26" width="54" height="36" rx="8" fill="#181816" stroke="#a1a199" stroke-width="1.3"/><circle cx="51" cy="44" r="11" fill="#d49a4c" stroke="#e8d79e" stroke-width="1.8"/><circle cx="51" cy="44" r="4.5" fill="#7c2d12"/><rect x="26" y="68" width="10" height="12" rx="2" fill="#c9433e"/><rect x="66" y="68" width="10" height="12" rx="2" fill="#c9433e"/></svg>`
	},
	enemy_sniper: {
		w: 84,
		h: 96,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 96"><defs><linearGradient id="nd_enemy_sniper_e5_hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#383935"/><stop offset="100%" stop-color="#181816"/></linearGradient></defs><path d="M42 18 L8 30 L18 52 L42 42 L66 52 L76 30 Z" fill="url(#nd_enemy_sniper_e5_hull)" stroke="#ec4899" stroke-width="1.6" stroke-linejoin="round"/><path d="M38 42 L40 90 L44 90 L46 42 Z" fill="#f472b6" stroke="#ffffff" stroke-width="1"/><path d="M42 54 L53 26 L48 8 L36 8 L31 26 Z" fill="#242522" stroke="#f472b6" stroke-width="1.5"/><circle cx="42" cy="30" r="6" fill="#ec4899" stroke="#fbcfe8" stroke-width="1.5"/><circle cx="42" cy="90" r="3" fill="#ffffff"/></svg>`
	},
	enemy_sentinel: {
		w: 104,
		h: 96,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 96"><defs><linearGradient id="nd_enemy_sentinel_e6_sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#5fb4ad" stop-opacity="0.2"/><stop offset="50%" stop-color="#62b38a" stop-opacity="0.9"/><stop offset="100%" stop-color="#5fb4ad" stop-opacity="0.2"/></linearGradient></defs><path d="M12 72 Q52 96 92 72" fill="none" stroke="url(#nd_enemy_sentinel_e6_sh)" stroke-width="7" stroke-linecap="round"/><path d="M18 70 Q52 90 86 70" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/><polygon points="52,12 86,28 80,62 52,70 24,62 18,28" fill="#242522" stroke="#3d8f66" stroke-width="2" stroke-linejoin="round"/><circle cx="52" cy="42" r="12" fill="#065f46" stroke="#9ed8ba" stroke-width="2"/><circle cx="52" cy="42" r="5" fill="#62b38a"/></svg>`
	},
	enemy_minelayer: {
		w: 96,
		h: 86,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 86"><polygon points="22,14 74,14 88,44 72,72 24,72 8,44" fill="#242522" stroke="#d4ab4e" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 22 L72 22 L78 44 L72 64 L24 64 L18 44 Z" fill="#383935" stroke="#a1a199" stroke-width="1.2"/><circle cx="34" cy="44" r="8" fill="#c9433e" stroke="#dfc36c" stroke-width="1.6"/><circle cx="62" cy="44" r="8" fill="#c9433e" stroke="#dfc36c" stroke-width="1.6"/><rect x="44" y="64" width="8" height="14" rx="2" fill="#d4ab4e"/></svg>`
	},
	enemy_carrier: {
		w: 120,
		h: 96,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 96"><defs><linearGradient id="nd_enemy_carrier_e7_hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#543a61"/><stop offset="100%" stop-color="#221b2b"/></linearGradient></defs><path d="M60 10 L10 34 L16 74 L44 68 L60 84 L76 68 L104 74 L110 34 Z" fill="url(#nd_enemy_carrier_e7_hull)" stroke="#c48cb8" stroke-width="2" stroke-linejoin="round"/><rect x="22" y="42" width="16" height="24" rx="3" fill="#121211" stroke="#d66970" stroke-width="1.4"/><rect x="82" y="42" width="16" height="24" rx="3" fill="#121211" stroke="#d66970" stroke-width="1.4"/><circle cx="60" cy="46" r="14" fill="#db2777" stroke="#fbcfe8" stroke-width="2"/><circle cx="60" cy="46" r="6" fill="#e8d79e"/></svg>`
	},
	boss_vanguard: {
		w: 220,
		h: 140,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140"><defs><linearGradient id="nd_boss_vanguard_b1_hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#75756d"/><stop offset="55%" stop-color="#2a2b27"/><stop offset="100%" stop-color="#141413"/></linearGradient><linearGradient id="nd_boss_vanguard_b1_red" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d66970"/><stop offset="100%" stop-color="#7d2220"/></linearGradient></defs><path d="M110 14 L8 42 L20 96 L48 110 L76 82 L110 108 L144 82 L172 110 L200 96 L212 42 Z" fill="url(#nd_boss_vanguard_b1_hull)" stroke="#d66970" stroke-width="2.2" stroke-linejoin="round"/><path d="M110 24 L38 48 L48 88 L82 78 L110 92 L138 78 L172 88 L182 48 Z" fill="url(#nd_boss_vanguard_b1_red)" stroke="#e8a4a8" stroke-width="1.4" stroke-linejoin="round"/><path d="M22 48 L48 56 L50 86 L28 88 Z M198 48 L172 56 L170 86 L192 88 Z" fill="#1d1e1b" stroke="#a1a199" stroke-width="1.2"/><path d="M58 44 L78 52 M162 44 L142 52 M62 72 L86 66 M158 72 L134 66" stroke="#e8d79e" stroke-width="1.5" stroke-linecap="round" opacity="0.65"/><polygon points="39,72 57,72 59,106 48,118 37,106" fill="#2f302c" stroke="#c7c7c0" stroke-width="1.4" stroke-linejoin="round"/><polygon points="163,72 181,72 183,106 172,118 161,106" fill="#2f302c" stroke="#c7c7c0" stroke-width="1.4" stroke-linejoin="round"/><rect x="44" y="102" width="8" height="12" rx="1.5" fill="#d66970"/><rect x="168" y="102" width="8" height="12" rx="1.5" fill="#d66970"/><path d="M110 130 L138 62 L126 12 L94 12 L82 62 Z" fill="#181816" stroke="#d66970" stroke-width="2" stroke-linejoin="round"/><path d="M110 116 L124 62 L118 22 L102 22 L96 62 Z" fill="#242522" stroke="#a1a199" stroke-width="1.1"/><circle cx="110" cy="68" r="17" fill="#7d2220" stroke="#dfc36c" stroke-width="2.4"/><circle cx="110" cy="68" r="10" fill="#d66970" stroke="#181816" stroke-width="1.5"/><circle cx="110" cy="68" r="5" fill="#e8d79e"/></svg>`
	},
	boss_citadel: {
		w: 230,
		h: 148,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 148"><defs><linearGradient id="nd_boss_citadel_b2_hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8f2220"/><stop offset="50%" stop-color="#4c0519"/><stop offset="100%" stop-color="#121211"/></linearGradient></defs><path d="M115 16 L14 38 L22 108 L68 134 L86 92 L115 104 L144 92 L162 134 L208 108 L216 38 Z" fill="url(#nd_boss_citadel_b2_hull)" stroke="#e3969b" stroke-width="2.5" stroke-linejoin="round"/><path d="M52 28 L88 28 L96 86 L46 86 Z" fill="#242522" stroke="#dfb062" stroke-width="1.6"/><path d="M142 28 L178 28 L184 86 L134 86 Z" fill="#242522" stroke="#dfb062" stroke-width="1.6"/><circle cx="71" cy="58" r="14" fill="#d49a4c" stroke="#e8d79e" stroke-width="2.2"/><circle cx="159" cy="58" r="14" fill="#d49a4c" stroke="#e8d79e" stroke-width="2.2"/><circle cx="71" cy="58" r="6" fill="#ffffff"/><circle cx="159" cy="58" r="6" fill="#ffffff"/><polygon points="115,116 130,68 115,34 100,68" fill="#181816" stroke="#d66970" stroke-width="2"/><circle cx="115" cy="70" r="8" fill="#d66970"/></svg>`
	},
	boss_leviathan: {
		w: 240,
		h: 154,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 154"><defs><linearGradient id="nd_boss_leviathan_b3_hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="55%" stop-color="#181816"/><stop offset="100%" stop-color="#064e3b"/></linearGradient></defs><path d="M120 12 L14 48 L36 112 L78 96 L120 140 L162 96 L204 112 L226 48 Z" fill="url(#nd_boss_leviathan_b3_hull)" stroke="#62b38a" stroke-width="2.5" stroke-linejoin="round"/><path d="M36 58 L84 44 M204 58 L156 44 M46 86 L92 74 M194 86 L148 74" stroke="#9ed8ba" stroke-width="3" stroke-linecap="round"/><path d="M96 98 L104 142 L116 114 Z" fill="#3d8f66" stroke="#d1fae5" stroke-width="1.4"/><path d="M144 98 L136 142 L124 114 Z" fill="#3d8f66" stroke="#d1fae5" stroke-width="1.4"/><circle cx="120" cy="68" r="20" fill="#065f46" stroke="#62b38a" stroke-width="2.5"/><circle cx="120" cy="68" r="10" fill="#a7f3d0"/><circle cx="120" cy="68" r="4.5" fill="#ffffff"/></svg>`
	},
	boss_omega: {
		w: 256,
		h: 164,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 164"><defs><linearGradient id="nd_boss_omega_b4_hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b0764"/><stop offset="50%" stop-color="#181816"/><stop offset="100%" stop-color="#221b2b"/></linearGradient><linearGradient id="nd_boss_omega_b4_gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#d49a4c"/><stop offset="50%" stop-color="#e8d79e"/><stop offset="100%" stop-color="#d49a4c"/></linearGradient><radialGradient id="nd_boss_omega_b4_core" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#c48cb8"/><stop offset="75%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#221b2b"/></radialGradient></defs><ellipse cx="128" cy="76" rx="116" ry="52" fill="none" stroke="#a98cc9" stroke-width="2.5" stroke-dasharray="18 10" opacity="0.75"/><path d="M128 10 L14 48 L28 118 L78 102 L128 152 L178 102 L228 118 L242 48 Z" fill="url(#nd_boss_omega_b4_hull)" stroke="url(#nd_boss_omega_b4_gold)" stroke-width="2.6" stroke-linejoin="round"/><path d="M128 24 L56 54 L72 100 L128 126 L184 100 L200 54 Z" fill="#221b2b" stroke="#c48cb8" stroke-width="1.8"/><circle cx="54" cy="78" r="10" fill="#d66970" stroke="#e8d79e" stroke-width="1.8"/><circle cx="202" cy="78" r="10" fill="#d66970" stroke="#e8d79e" stroke-width="1.8"/><circle cx="128" cy="76" r="24" fill="url(#nd_boss_omega_b4_core)" stroke="#ffffff" stroke-width="2.2"/><circle cx="128" cy="76" r="9" fill="#ffffff"/></svg>`
	}
} as const satisfies Readonly<Record<string, RawSvgEntry>>;
