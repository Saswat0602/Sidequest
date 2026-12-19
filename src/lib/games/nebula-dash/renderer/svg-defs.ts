import type { SpriteKey } from '#lib/games/nebula-dash/game/types.js';

export interface SvgSpriteDef {
	readonly w: number;
	readonly h: number;
	readonly svg: string;
}

export const NEBULA_SVG_DEFS: Readonly<Record<SpriteKey, SvgSpriteDef>> = {
	player_valkyrie: {
		w: 120,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
			<ellipse cx="48" cy="102" rx="6" ry="12" fill="#68c3c9" opacity="0.8"/>
			<ellipse cx="72" cy="102" rx="6" ry="12" fill="#68c3c9" opacity="0.8"/>
			<polygon points="60,26 112,86 104,96 76,78 72,94 48,94 44,78 16,96 8,86" fill="#172229" stroke="#68c3c9" stroke-width="2.6"/>
			<polygon points="22,82 44,58 46,72 18,90" fill="#136f75" opacity="0.9"/>
			<polygon points="98,82 76,58 74,72 102,90" fill="#136f75" opacity="0.9"/>
			<rect x="13" y="64" width="5" height="24" rx="2" fill="#9edbe0"/>
			<rect x="102" y="64" width="5" height="24" rx="2" fill="#9edbe0"/>
			<polygon points="60,22 80,50 60,44 40,50" fill="#1e2d35" stroke="#9edbe0" stroke-width="1.8"/>
			<polygon points="60,6 73,46 69,96 60,104 51,96 47,46" fill="#1f4f54" stroke="#f4f4f1" stroke-width="2"/>
			<path d="M60 28 C66 36 66 56 60 66 C54 56 54 36 60 28 Z" fill="#0d1418" stroke="#68c3c9" stroke-width="2"/>
			<path d="M60 32 C63 38 63 50 60 56 C57 50 57 38 60 32 Z" fill="#68c3c9" opacity="0.85"/>
			<rect x="44" y="92" width="9" height="8" rx="2" fill="#10181d" stroke="#68c3c9" stroke-width="1.5"/>
			<rect x="67" y="92" width="9" height="8" rx="2" fill="#10181d" stroke="#68c3c9" stroke-width="1.5"/>
		</svg>`
	},
	player_titan: {
		w: 120,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
			<ellipse cx="38" cy="104" rx="8" ry="11" fill="#d49a4c" opacity="0.82"/>
			<ellipse cx="82" cy="104" rx="8" ry="11" fill="#d49a4c" opacity="0.82"/>
			<polygon points="60,24 114,56 110,92 86,98 78,86 42,86 34,98 10,92 6,56" fill="#131f1b" stroke="#62b38a" stroke-width="3"/>
			<polygon points="34,16 46,24 46,96 26,94 22,42" fill="#1f2d28" stroke="#d49a4c" stroke-width="2"/>
			<polygon points="86,16 74,24 74,96 94,94 98,42" fill="#1f2d28" stroke="#d49a4c" stroke-width="2"/>
			<rect x="31" y="6" width="6" height="22" rx="2" fill="#d49a4c"/>
			<rect x="57" y="10" width="6" height="22" rx="2" fill="#62b38a"/>
			<rect x="83" y="6" width="6" height="22" rx="2" fill="#d49a4c"/>
			<polygon points="60,22 76,44 74,92 46,92 44,44" fill="#1f6e4a" stroke="#d8eee3" stroke-width="2"/>
			<polygon points="60,36 70,52 66,68 54,68 50,52" fill="#0e1613" stroke="#d49a4c" stroke-width="2"/>
			<circle cx="60" cy="54" r="5" fill="#62b38a"/>
		</svg>`
	},
	player_spectre: {
		w: 120,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
			<ellipse cx="60" cy="105" rx="7" ry="13" fill="#a98cc9" opacity="0.85"/>
			<polygon points="60,4 114,94 84,82 72,98 60,88 48,98 36,82 6,94" fill="#14111c" stroke="#a98cc9" stroke-width="2.6"/>
			<polygon points="60,18 96,82 74,72 60,32 46,72 24,82" fill="#241e33" stroke="#c8b3de" stroke-width="1.6"/>
			<polygon points="53,4 57,4 56,42 50,42" fill="#9edbe0"/>
			<polygon points="63,4 67,4 70,42 64,42" fill="#9edbe0"/>
			<polygon points="60,18 70,62 60,94 50,62" fill="#4f3d69" stroke="#f0eaf7" stroke-width="1.8"/>
			<polygon points="60,40 66,58 60,72 54,58" fill="#0d0b12" stroke="#9edbe0" stroke-width="2"/>
			<line x1="60" y1="45" x2="60" y2="67" stroke="#9edbe0" stroke-width="2.4"/>
		</svg>`
	},
	ally_wingman: {
		w: 80,
		h: 80,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
			<polygon points="40,6 70,62 48,54 40,68 32,54 10,62" fill="#152226" stroke="#5fb4ad" stroke-width="2.5"/>
			<polygon points="40,16 50,52 40,60 30,52" fill="#5fb4ad"/>
			<circle cx="40" cy="36" r="5" fill="#0e1619" stroke="#f4f4f1" stroke-width="1.5"/>
		</svg>`
	},
	enemy_scout: {
		w: 100,
		h: 100,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
			<polygon points="50,92 86,28 66,14 58,34 42,34 34,14 14,28" fill="#18212b" stroke="#7caae0" stroke-width="2.6"/>
			<polygon points="50,82 68,36 50,24 32,36" fill="#23374d" stroke="#a6c6eb" stroke-width="1.8"/>
			<polygon points="50,66 57,44 50,36 43,44" fill="#d66970"/>
			<rect x="22" y="22" width="5" height="24" rx="2" fill="#7caae0"/>
			<rect x="73" y="22" width="5" height="24" rx="2" fill="#7caae0"/>
		</svg>`
	},
	enemy_interceptor: {
		w: 100,
		h: 100,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
			<polygon points="50,94 92,40 82,12 62,38 50,20 38,38 18,12 8,40" fill="#1e1729" stroke="#a98cc9" stroke-width="2.6"/>
			<polygon points="24,22 36,68 18,46" fill="#4f3d69"/>
			<polygon points="76,22 64,68 82,46" fill="#4f3d69"/>
			<polygon points="50,86 62,40 50,24 38,40" fill="#322544" stroke="#c8b3de" stroke-width="2"/>
			<ellipse cx="50" cy="54" rx="6" ry="12" fill="#d66970"/>
		</svg>`
	},
	enemy_swarmer: {
		w: 100,
		h: 100,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
			<polygon points="50,92 88,52 72,18 56,42 50,12 44,42 28,18 12,52" fill="#241812" stroke="#d98c5a" stroke-width="2.8"/>
			<polygon points="50,82 70,50 50,30 30,50" fill="#7a4222" stroke="#e8b28e" stroke-width="1.8"/>
			<circle cx="50" cy="52" r="10" fill="#d49a4c" stroke="#f0d9ae" stroke-width="2"/>
			<circle cx="50" cy="52" r="4" fill="#4a2614"/>
		</svg>`
	},
	enemy_gunship: {
		w: 120,
		h: 120,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
			<rect x="8" y="32" width="16" height="58" rx="4" fill="#26161b" stroke="#d66970" stroke-width="2.5"/>
			<rect x="96" y="32" width="16" height="58" rx="4" fill="#26161b" stroke="#d66970" stroke-width="2.5"/>
			<rect x="13" y="84" width="6" height="20" fill="#e8a2a6"/>
			<rect x="101" y="84" width="6" height="20" fill="#e8a2a6"/>
			<polygon points="60,104 96,76 96,24 76,12 44,12 24,24 24,76" fill="#2e131a" stroke="#d66970" stroke-width="3"/>
			<polygon points="60,92 80,68 76,26 44,26 40,68" fill="#4f1e28" stroke="#e8a2a6" stroke-width="2"/>
			<rect x="44" y="42" width="32" height="14" rx="4" fill="#d49a4c" stroke="#f0d9ae" stroke-width="1.5"/>
			<circle cx="60" cy="72" r="9" fill="#b92b27" stroke="#f4f4f1" stroke-width="2"/>
		</svg>`
	},
	enemy_sniper: {
		w: 110,
		h: 110,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 110">
			<rect x="48" y="54" width="4" height="52" fill="#d4ab4e"/>
			<rect x="58" y="54" width="4" height="52" fill="#d4ab4e"/>
			<line x1="55" y1="54" x2="55" y2="104" stroke="#f0e1a8" stroke-width="2"/>
			<polygon points="55,14 102,42 86,62 66,46 66,76 44,76 44,46 24,62 8,42" fill="#242018" stroke="#d4ab4e" stroke-width="2.5"/>
			<polygon points="55,20 68,54 55,84 42,54" fill="#473a1b" stroke="#e8cb80" stroke-width="2"/>
			<circle cx="55" cy="48" r="7" fill="#b92b27" stroke="#f0e1a8" stroke-width="2"/>
		</svg>`
	},
	enemy_carrier: {
		w: 130,
		h: 130,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 130">
			<polygon points="26,14 44,24 44,108 18,96 12,38" fill="#142426" stroke="#5fb4ad" stroke-width="2.8"/>
			<polygon points="104,14 86,24 86,108 112,96 118,38" fill="#142426" stroke="#5fb4ad" stroke-width="2.8"/>
			<rect x="38" y="22" width="54" height="72" rx="8" fill="#112f30" stroke="#8fd0ca" stroke-width="2.5"/>
			<rect x="50" y="54" width="30" height="36" rx="4" fill="#2c7f7c" opacity="0.88"/>
			<line x1="65" y1="54" x2="65" y2="90" stroke="#d8f0ee" stroke-width="2" stroke-dasharray="5,4"/>
			<circle cx="28" cy="58" r="6" fill="#8fd0ca"/>
			<circle cx="102" cy="58" r="6" fill="#8fd0ca"/>
			<circle cx="65" cy="36" r="8" fill="#10181d" stroke="#8fd0ca" stroke-width="2"/>
		</svg>`
	},
	boss_vanguard: {
		w: 240,
		h: 180,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
			<polygon points="12,48 48,26 56,126 18,118" fill="#241319" stroke="#d66970" stroke-width="3"/>
			<polygon points="228,48 192,26 184,126 222,118" fill="#241319" stroke="#d66970" stroke-width="3"/>
			<rect x="26" y="114" width="12" height="34" rx="3" fill="#e8a2a6"/>
			<rect x="202" y="114" width="12" height="34" rx="3" fill="#e8a2a6"/>
			<polygon points="120,168 194,124 206,36 164,12 76,12 34,36 46,124" fill="#3a1620" stroke="#d66970" stroke-width="4"/>
			<polygon points="120,148 168,112 162,32 78,32 72,112" fill="#29121a" stroke="#e8a2a6" stroke-width="2.5"/>
			<rect x="78" y="48" width="24" height="16" rx="4" fill="#d49a4c"/>
			<rect x="138" y="48" width="24" height="16" rx="4" fill="#d49a4c"/>
			<circle cx="120" cy="96" r="22" fill="#140c0f" stroke="#e8a2a6" stroke-width="3.5"/>
			<circle cx="120" cy="96" r="13" fill="#b92b27"/>
			<circle cx="120" cy="96" r="6" fill="#f0d9ae"/>
		</svg>`
	},
	boss_citadel: {
		w: 240,
		h: 190,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 190">
			<polygon points="120,178 228,98 212,24 156,10 84,10 28,24 12,98" fill="#241c10" stroke="#d49a4c" stroke-width="4"/>
			<polygon points="120,158 196,94 182,34 58,34 44,94" fill="#473316" stroke="#e8cb80" stroke-width="2.5"/>
			<polygon points="44,94 82,126 70,152 24,114" fill="#6e4b1c" stroke="#f0d9ae" stroke-width="2"/>
			<polygon points="196,94 158,126 170,152 216,114" fill="#6e4b1c" stroke="#f0d9ae" stroke-width="2"/>
			<circle cx="56" cy="78" r="14" fill="#1c1813" stroke="#d49a4c" stroke-width="3"/>
			<circle cx="56" cy="78" r="6" fill="#d98c5a"/>
			<circle cx="184" cy="78" r="14" fill="#1c1813" stroke="#d49a4c" stroke-width="3"/>
			<circle cx="184" cy="78" r="6" fill="#d98c5a"/>
			<polygon points="120,56 146,88 120,132 94,88" fill="#d49a4c" stroke="#f4f4f1" stroke-width="3"/>
			<circle cx="120" cy="92" r="12" fill="#f4f4f1"/>
		</svg>`
	},
	boss_omega: {
		w: 300,
		h: 210,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 210">
			<polygon points="150,24 290,54 274,158 214,132 204,174 150,198 96,174 86,132 26,158 10,54" fill="#251a2e" stroke="#c48cb8" stroke-width="4"/>
			<polygon points="150,12 246,44 226,144 150,182 74,144 54,44" fill="#1c1424" stroke="#a98cc9" stroke-width="3"/>
			<polygon points="36,134 52,134 46,192 32,174" fill="#a98cc9" stroke="#e4d6f0" stroke-width="1.5"/>
			<polygon points="248,134 264,134 268,174 254,192" fill="#a98cc9" stroke="#e4d6f0" stroke-width="1.5"/>
			<circle cx="70" cy="96" r="18" fill="#1d1826" stroke="#d66970" stroke-width="3"/>
			<circle cx="230" cy="96" r="18" fill="#1d1826" stroke="#d66970" stroke-width="3"/>
			<circle cx="150" cy="98" r="36" fill="none" stroke="#68c3c9" stroke-width="3" stroke-dasharray="12,6"/>
			<circle cx="150" cy="98" r="26" fill="#6f4c7d" stroke="#e4d6f0" stroke-width="2.5"/>
			<polygon points="150,76 158,98 150,120 142,98" fill="#0d0b12"/>
		</svg>`
	},
	pu_overdrive: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
			<polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#262012" stroke="#d49a4c" stroke-width="3.5"/>
			<polygon points="36,12 18,35 31,35 27,52 46,28 33,28" fill="#e8cb80"/>
		</svg>`
	},
	pu_beam: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
			<polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#102429" stroke="#68c3c9" stroke-width="3.5"/>
			<path d="M32 50 L32 14 M32 48 L15 20 M32 48 L49 20" stroke="#9edbe0" stroke-width="4" stroke-linecap="round"/>
			<circle cx="32" cy="14" r="4" fill="#f4f4f1"/>
		</svg>`
	},
	pu_shield: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
			<polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#13202e" stroke="#7caae0" stroke-width="3.5"/>
			<path d="M32 14 L48 21 V33 C48 43 41 49 32 52 C23 49 16 43 16 33 V21 Z" fill="#255387" stroke="#f4f4f1" stroke-width="2.5"/>
		</svg>`
	},
	pu_wingmen: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
			<polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#12241d" stroke="#62b38a" stroke-width="3.5"/>
			<polygon points="32,14 40,34 32,30 24,34" fill="#9ed8ba"/>
			<polygon points="20,28 27,46 20,42 13,46" fill="#62b38a"/>
			<polygon points="44,28 51,46 44,42 37,46" fill="#62b38a"/>
		</svg>`
	},
	pu_chrono: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
			<polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#20172b" stroke="#a98cc9" stroke-width="3.5"/>
			<circle cx="32" cy="32" r="15" fill="none" stroke="#e4d6f0" stroke-width="3"/>
			<path d="M32 22 V32 L40 37" stroke="#a98cc9" stroke-width="3.5" stroke-linecap="round" fill="none"/>
		</svg>`
	},
	pu_repair: {
		w: 64,
		h: 64,
		svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
			<polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#12241b" stroke="#62b38a" stroke-width="3.5"/>
			<rect x="27" y="16" width="10" height="32" rx="2" fill="#62b38a"/>
			<rect x="16" y="27" width="32" height="10" rx="2" fill="#62b38a"/>
		</svg>`
	}
};

export function createSpriteDataUri(key: SpriteKey): string {
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(NEBULA_SVG_DEFS[key].svg)}`;
}
