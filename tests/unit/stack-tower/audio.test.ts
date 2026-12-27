import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { StackTowerAudio } from '#lib/games/stack-tower/audio/stack-audio.js';

describe('StackTowerAudio', () => {
	let playSpy: MockInstance<typeof platformAudio.play>;
	let bgmSpy: MockInstance<typeof platformAudio.playBgm>;
	let bgmActiveSpy: MockInstance<typeof platformAudio.isBgmActive>;
	let releaseSpy: MockInstance<typeof platformAudio.releasePack>;

	beforeEach(() => {
		playSpy = vi.spyOn(platformAudio, 'play').mockReturnValue(true);
		vi.spyOn(platformAudio, 'playSynthTone').mockReturnValue(true);
		bgmSpy = vi.spyOn(platformAudio, 'playBgm').mockResolvedValue(true);
		vi.spyOn(platformAudio, 'stopBgm').mockImplementation(() => undefined);
		bgmActiveSpy = vi.spyOn(platformAudio, 'isBgmActive').mockReturnValue(false);
		releaseSpy = vi.spyOn(platformAudio, 'releasePack').mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('maps perfect streaks 1..8+ to ascending scale cues and crossfades chill -> high BGM', () => {
		const audio = new StackTowerAudio();
		audio.playPerfect(1);
		audio.playPerfect(5);
		audio.playPerfect(12);
		expect(playSpy).toHaveBeenCalledWith('stack-tower', 'perfect_01', undefined);
		expect(playSpy).toHaveBeenCalledWith('stack-tower', 'perfect_05', undefined);
		expect(playSpy).toHaveBeenCalledWith('stack-tower', 'perfect_08', undefined);

		audio.syncGameplayBgm(4, false);
		expect(bgmSpy).toHaveBeenCalledWith('stack-tower', 'bgm_gameplay_chill', 0.55);

		bgmActiveSpy.mockReturnValue(true);
		audio.syncGameplayBgm(8, false);
		expect(bgmSpy).toHaveBeenCalledTimes(1);

		audio.syncGameplayBgm(20, false);
		expect(bgmSpy).toHaveBeenCalledWith('stack-tower', 'bgm_gameplay_high', 0.55);

		audio.destroy();
		expect(releaseSpy).toHaveBeenCalledWith('stack-tower');
	});
});
