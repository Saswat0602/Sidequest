import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { RicochetAudio } from '#lib/games/ricochet-breaker/audio/ricochet-audio.js';

describe('RicochetAudio', () => {
	let playSpy: MockInstance<typeof platformAudio.play>;
	let bgmSpy: MockInstance<typeof platformAudio.playBgm>;
	let releaseSpy: MockInstance<typeof platformAudio.releasePack>;

	beforeEach(() => {
		playSpy = vi.spyOn(platformAudio, 'play').mockReturnValue(true);
		vi.spyOn(platformAudio, 'playSynthTone').mockReturnValue(true);
		bgmSpy = vi.spyOn(platformAudio, 'playBgm').mockResolvedValue(true);
		vi.spyOn(platformAudio, 'stopBgm').mockImplementation(() => undefined);
		vi.spyOn(platformAudio, 'isBgmActive').mockReturnValue(false);
		releaseSpy = vi.spyOn(platformAudio, 'releasePack').mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('throttles rapid brick hits to prevent clipping during 100-ball volleys', () => {
		const audio = new RicochetAudio();
		for (let i = 0; i < 100; i += 1) {
			audio.playBrickHit(i, 1000 + i * 5); // 500ms burst
		}
		expect(playSpy.mock.calls.length).toBeLessThanOrEqual(9);

		audio.syncGameplayBgm(true);
		expect(bgmSpy).toHaveBeenCalledWith('ricochet-breaker', 'bgm_danger_low', 0.55);

		audio.destroy();
		expect(releaseSpy).toHaveBeenCalledWith('ricochet-breaker');
	});
});
