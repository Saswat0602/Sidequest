export const AUDIO_PACK_CUES = {
	shared: [
		'ui_hover',
		'ui_click',
		'ui_back',
		'ui_toggle',
		'modal_open',
		'modal_close',
		'countdown_321',
		'countdown_go',
		'star_1',
		'star_2',
		'star_3',
		'error_buzz'
	],
	angrybird: [
		'bgm_meadow',
		'sling_stretch',
		'sling_release',
		'bird_launch_red',
		'bird_ability_turbo',
		'bird_ability_split',
		'bird_ability_bomb',
		'bird_ability_egg',
		'ice_hit',
		'ice_break',
		'wood_hit',
		'wood_break',
		'stone_hit',
		'stone_break',
		'tnt_explode',
		'pig_hit',
		'pig_pop',
		'level_win',
		'level_fail'
	],
	devil: [
		'bgm_troll',
		'step',
		'jump',
		'land',
		'trap_floor_drop',
		'trap_spikes',
		'trap_crusher',
		'trap_spring',
		'trap_saw_loop',
		'trap_door_flee',
		'death_pop',
		'key_pickup',
		'door_enter',
		'crown_win'
	],
	pacman: [
		'intro_jingle',
		'waka_1',
		'waka_2',
		'siren_tier1',
		'siren_tier2',
		'siren_fright',
		'siren_eyes',
		'power_pellet',
		'ghost_eaten',
		'fruit_bonus',
		'extra_life',
		'death'
	],
	treasure: [
		'bgm_island',
		'bgm_ruins',
		'step_sand',
		'step_grass',
		'step_stone',
		'step_water',
		'sonar_ping',
		'shovel_dig',
		'bottle_map',
		'relic_found',
		'coin_shop',
		'rune_gate',
		'lantern_flash',
		'sentinel_hit'
	],
	'ragdoll-archer': [
		'bgm_duel',
		'bow_draw',
		'bow_release',
		'arrow_whoosh',
		'arrow_wood',
		'arrow_armor',
		'arrow_body',
		'headshot_crit',
		'ragdoll_thud',
		'slowmo_whoosh',
		'match_win'
	],
	skyhook: [
		'bgm_skyhook',
		'hook_fire',
		'hook_latch',
		'hook_release',
		'wind_loop',
		'boost_ring',
		'bounce_pad',
		'hazard_zap',
		'finish_portal'
	],
	'neon-blade': [
		'bgm_cyber',
		'slash_1',
		'slash_2',
		'slash_charged',
		'parry_slice',
		'dash_zip',
		'enemy_telegraph',
		'enemy_cleave',
		'combo_ping',
		'slowmo_enter',
		'stage_clear'
	],
	'neon-dash': [
		'bgm_dash',
		'jump',
		'air_dash',
		'gravity_flip',
		'speed_pad',
		'orb_pickup',
		'near_miss',
		'crash_shatter'
	],
	'space-dash': [
		'bgm_space',
		'thruster_loop',
		'lane_shift',
		'hyper_boost',
		'energy_cell',
		'shield_hit',
		'shield_down',
		'hull_alarm',
		'ship_explode'
	],
	shooter: [
		'bgm_combat',
		'gun_pistol',
		'gun_shotgun',
		'gun_smg',
		'gun_railgun',
		'dry_click',
		'reload',
		'hit_marker',
		'crit_kill',
		'barrel_explode',
		'pickup_ammo',
		'dodge_roll',
		'wave_clear'
	],
	pingpong: [
		'bgm_lofi',
		'paddle_hit_1',
		'paddle_hit_2',
		'table_bounce',
		'power_smash',
		'net_cord',
		'point_win',
		'point_lose',
		'match_win'
	],
	'arcade1-10': [
		'bgm_retro_upbeat',
		'bgm_retro_action',
		'tetris_rotate',
		'tetris_drop',
		'tetris_clear',
		'retro_laser',
		'retro_explode',
		'invader_step',
		'ufo_warble',
		'apple_blip',
		'dash_jump',
		'mine_flag',
		'suika_merge'
	],
	'arcade11-20': [
		'bgm_puzzle_chill',
		'bgm_versus_pulse',
		'tile_slide',
		'crate_push',
		'turret_zap',
		'tank_cannon',
		'ricochet_ping',
		'heal_chime',
		'golf_putt',
		'golf_cup',
		'puck_clack',
		'tron_turn',
		'disc_drop',
		'goal_horn'
	]
} as const;

export type AudioPackId = keyof typeof AUDIO_PACK_CUES;
export type AudioCueKey<P extends AudioPackId> = (typeof AUDIO_PACK_CUES)[P][number];

export const ACTIVE_AUDIO_PACKS = [
	'shared',
	'pingpong',
	'neon-dash',
	'skyhook',
	'pacman',
	'shooter'
] as const;
export type ActiveAudioPackId = (typeof ACTIVE_AUDIO_PACKS)[number];

const SLUG_TO_AUDIO_PACK: Readonly<Record<string, AudioPackId | null>> = {
	'kerb-racing': null,
	'ping-pong': 'pingpong',
	'neon-dash': 'neon-dash',
	angrybird: 'angrybird',
	'slingshot-siege': 'angrybird',
	devil: 'devil',
	'devil-door': 'devil',
	pacman: 'pacman',
	treasure: 'treasure',
	tresure: 'treasure',
	'treasure-hunt': 'treasure',
	'ragdoll-archer': 'ragdoll-archer',
	skyhook: 'skyhook',
	'neon-blade': 'neon-blade',
	'space-dash': 'space-dash',
	shooter: 'shooter',
	tetris: 'arcade1-10',
	snake: 'arcade1-10',
	suika: 'arcade1-10',
	galaga: 'arcade1-10',
	asteroids: 'arcade1-10',
	'space-invaders': 'arcade1-10',
	minesweeper: 'arcade1-10',
	'2048': 'arcade11-20',
	sokoban: 'arcade11-20',
	'mini-golf': 'arcade11-20',
	'air-hockey': 'arcade11-20',
	tron: 'arcade11-20',
	'connect-4': 'arcade11-20'
};

export function resolveAudioPack(gameSlug: string): AudioPackId | null {
	if (gameSlug in SLUG_TO_AUDIO_PACK) {
		return SLUG_TO_AUDIO_PACK[gameSlug] ?? null;
	}
	return gameSlug in AUDIO_PACK_CUES ? (gameSlug as AudioPackId) : null;
}
