import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { AudioCueKey } from '#lib/platform/audio/manifest.js';
import type { FlipSliceFrameEvents } from '#lib/games/flip-slice/game/types.js';

const PACK_ID = 'flip-slice' as const;
type FlipSliceCue = AudioCueKey<typeof PACK_ID>;

const SLICE_CHAIN: readonly FlipSliceCue[] = [
	'slice_clean_01',
	'slice_clean_02',
	'slice_clean_03',
	'slice_clean_04',
	'slice_clean_05',
	'slice_clean_06'
];

export class FlipSliceAudio {
	private activeBgm: FlipSliceCue | null = null;
	private destroyed = false;

	private play(cue: FlipSliceCue, volume?: number): void {
		if (this.destroyed) return;
		platformAudio.play(PACK_ID, cue, volume !== undefined ? { volume } : undefined);
	}

	private switchBgm(cue: FlipSliceCue, fadeSec: number): void {
		if (this.destroyed || platformAudio.muted) return;
		if (this.activeBgm === cue && platformAudio.isBgmActive()) return;
		this.activeBgm = cue;
		void platformAudio.playBgm(PACK_ID, cue, fadeSec);
	}

	public unlock(): void {
		if (!this.destroyed) platformAudio.unlock();
	}

	public preload(): void {
		if (this.destroyed) return;
		void platformAudio.preloadPack(PACK_ID);
	}

	public playMenuBgm(): void {
		this.switchBgm('bgm_menu', 0.45);
	}

	public syncGameplayBgm(feverActive: boolean): void {
		this.switchBgm(feverActive ? 'bgm_fever_overdrive' : 'bgm_gameplay_flow', 0.5);
	}

	public stopBgm(fadeSec = 0.25): void {
		this.activeBgm = null;
		platformAudio.stopBgm(fadeSec);
	}

	public setPaused(paused: boolean): void {
		if (!this.destroyed) platformAudio.setSlowMo(paused);
	}

	public playEquipBlade(): void {
		this.play('ui_equip_blade', 0.72);
	}

	public playUiClick(): void {
		if (!this.destroyed) platformAudio.play('shared', 'ui_click', { volume: 0.5 });
	}

	public processFrameEvents(ev: FlipSliceFrameEvents, feverActive: boolean): void {
		if (this.destroyed) return;
		if (ev.flipped) this.play(ev.flipAlt ? 'flip_whoosh_01' : 'flip_whoosh_02', 0.58);
		if (ev.slicedClean) {
			const idx = Math.max(0, Math.min(SLICE_CHAIN.length - 1, ev.sliceComboStep - 1));
			this.play(SLICE_CHAIN[idx]);
		}
		if (ev.slicedCrystal) this.play('slice_crystal', 0.8);
		if (ev.slicedArmor) this.play('slice_heavy_armor', 0.82);
		if (ev.coinCollected) this.play('coin_pickup', 0.65);
		if (ev.armorClang || ev.anvilClang) this.play('blade_clang_anvil', 0.74);
		if (ev.padStick) this.play('blade_stick_pad', 0.62);
		if (ev.bouncePad) this.play('bounce_pad', 0.76);
		if (ev.gateHigh) this.play('gate_pass_high', 0.84);
		else if (ev.gateLow) this.play('gate_pass_x2', 0.74);
		if (ev.feverStarted) {
			this.play('fever_activate', 0.85);
			this.syncGameplayBgm(true);
		} else if (this.activeBgm === 'bgm_fever_overdrive' && !feverActive) {
			this.syncGameplayBgm(false);
		}
		if (ev.finishStick) {
			this.stopBgm(0.3);
			this.play('finish_stick_bonus', 0.9);
		}
		if (ev.shattered) {
			this.stopBgm(0.15);
			this.play('blade_shatter', 0.82);
			this.play('bgm_shatter_stinger', 0.66);
		}
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.activeBgm = null;
		platformAudio.releasePack(PACK_ID);
	}
}
