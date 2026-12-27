import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { SpaceWavesSoundEngine } from '#lib/games/space-waves/renderer/sound-engine.js';

describe('SpaceWavesSoundEngine', () => {
	let playSpy: MockInstance<typeof platformAudio.play>;
	let synthSpy: MockInstance<typeof platformAudio.playSynthTone>;
	let bgmSpy: MockInstance<typeof platformAudio.playBgm>;
	let playLoopSpy: MockInstance<typeof platformAudio.playLoop>;
	let stopLoopSpy: MockInstance<typeof platformAudio.stopLoop>;
	let slowMoSpy: MockInstance<typeof platformAudio.setSlowMo>;
	let releaseSpy: MockInstance<typeof platformAudio.releasePack>;
	let bgmActiveSpy: MockInstance<typeof platformAudio.isBgmActive>;

	beforeEach(() => {
		playSpy = vi.spyOn(platformAudio, 'play').mockReturnValue(true);
		synthSpy = vi.spyOn(platformAudio, 'playSynthTone').mockReturnValue(true);
		bgmSpy = vi.spyOn(platformAudio, 'playBgm').mockResolvedValue(true);
		vi.spyOn(platformAudio, 'stopBgm').mockImplementation(() => undefined);
		playLoopSpy = vi.spyOn(platformAudio, 'playLoop').mockResolvedValue(undefined);
		stopLoopSpy = vi.spyOn(platformAudio, 'stopLoop').mockImplementation(() => undefined);
		slowMoSpy = vi.spyOn(platformAudio, 'setSlowMo').mockImplementation(() => undefined);
		releaseSpy = vi.spyOn(platformAudio, 'releasePack').mockImplementation(() => undefined);
		bgmActiveSpy = vi.spyOn(platformAudio, 'isBgmActive').mockReturnValue(false);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('plays decoded SFX cues and skips synth fallback when cached', () => {
		const engine = new SpaceWavesSoundEngine();
		engine.playTap(true);
		engine.playStarCoin();
		engine.playCheckpoint();
		engine.playCheckpointUndo();
		engine.playPortalSpeedUp();
		engine.playCrash();
		engine.playWin();

		expect(playSpy).toHaveBeenCalledWith('space-waves', 'tap_up', { volume: 0.8 });
		expect(playSpy).toHaveBeenCalledWith('space-waves', 'star_coin', { volume: 0.8 });
		expect(playSpy).toHaveBeenCalledWith('space-waves', 'checkpoint_place', { volume: 0.8 });
		expect(playSpy).toHaveBeenCalledWith('space-waves', 'checkpoint_undo', { volume: 0.8 });
		expect(playSpy).toHaveBeenCalledWith('space-waves', 'portal_speed_up', { volume: 0.8 });
		expect(playSpy).toHaveBeenCalledWith('space-waves', 'crash_shatter', { volume: 0.8 });
		expect(playSpy).toHaveBeenCalledWith('space-waves', 'level_win', { volume: 0.8 });
		expect(synthSpy).not.toHaveBeenCalled();
	});

	it('falls back to procedural synth tones when platformAudio.play returns false', () => {
		playSpy.mockReturnValue(false);
		const engine = new SpaceWavesSoundEngine();
		engine.playTap(false);
		engine.playStarCoin();
		expect(synthSpy).toHaveBeenCalledTimes(2);
	});

	it('switches world BGM tracks cleanly and skips synth tickBgm while real BGM plays', () => {
		const engine = new SpaceWavesSoundEngine();
		engine.playMusicForContext('menu');
		expect(bgmSpy).toHaveBeenCalledWith('space-waves', 'bgm_menu_horizon', 0.4);

		bgmActiveSpy.mockReturnValue(true);
		engine.playMusicForContext('menu');
		expect(bgmSpy).toHaveBeenCalledTimes(1);

		engine.playMusicForContext('world2');
		expect(bgmSpy).toHaveBeenCalledWith('space-waves', 'bgm_w2_cyber_grid', 0.4);

		engine.tickBgm(1.5, 132, 'world2');
		expect(synthSpy).not.toHaveBeenCalled();

		bgmActiveSpy.mockReturnValue(false);
		engine.tickBgm(1.5, 132, 'world2');
		expect(synthSpy).toHaveBeenCalled();
	});

	it('manages slide_loop across sliding, pause, crash, and destroy without leaks', () => {
		const engine = new SpaceWavesSoundEngine();
		engine.setSliding(true);
		engine.setSliding(true);
		expect(playLoopSpy).toHaveBeenCalledTimes(1);
		expect(playLoopSpy).toHaveBeenCalledWith('space-waves', 'slide_loop', {
			volume: 0.8 * 0.8
		});

		engine.setPaused(true);
		expect(slowMoSpy).toHaveBeenCalledWith(true);
		expect(stopLoopSpy).toHaveBeenCalledWith('space-waves', 'slide_loop', 0.08);

		engine.setPaused(false);
		engine.setSliding(true);
		engine.playCrash();
		expect(stopLoopSpy).toHaveBeenCalledTimes(2);

		engine.destroy();
		expect(releaseSpy).toHaveBeenCalledWith('space-waves');
	});
});
