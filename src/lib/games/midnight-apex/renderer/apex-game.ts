import '#lib/games/midnight-apex/renderer/apex-ui.css';
import { getCarById } from '#lib/games/midnight-apex/game/cars.js';
import { getDistrictByIndex } from '#lib/games/midnight-apex/game/levels.js';
import {
	applyRunPerk,
	createSimulation,
	startRun,
	stepSimulation
} from '#lib/games/midnight-apex/game/simulation.js';
import type {
	CameraMode,
	GameRunMode,
	LiveryId,
	MidnightApexSaveV1,
	PlayerInput
} from '#lib/games/midnight-apex/game/types.js';
import {
	midnightApexSaveDescriptor,
	purchaseCarLocal,
	purchaseLiveryLocal,
	purchaseUpgradeLocal
} from '#lib/games/midnight-apex/progression/save.js';
import { buildMidnightApexScoreSubmission } from '#lib/games/midnight-apex/progression/scores.js';
import { ApexAudio } from '#lib/games/midnight-apex/renderer/apex-audio.js';
import { ApexScene } from '#lib/games/midnight-apex/renderer/apex-scene.js';
import { ApexUI } from '#lib/games/midnight-apex/renderer/apex-ui.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FIXED_DT, FixedStepAccumulator } from '#lib/platform/loop.js';
import {
	type AccountStateController,
	createAccountStateController
} from '#lib/platform/progression/game-storage.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';

const SLUG = 'midnight-apex';

function createIdleInput(): PlayerInput {
	return { steerLeft: false, steerRight: false, brake: false, nitro: false, gadget: false };
}

class MidnightApexGame implements PlayableGame {
	public readonly slug = SLUG;
	private container: HTMLElement | null = null;
	private ctx: GameShellContext | null = null;
	private sim = createSimulation(Date.now() & 0x7fffffff);
	private acc = new FixedStepAccumulator();
	private input: PlayerInput = createIdleInput();
	private scene: ApexScene | null = null;
	private ui: ApexUI | null = null;
	private audio: ApexAudio | null = null;
	private controller: AccountStateController<MidnightApexSaveV1> | null = null;
	private save: MidnightApexSaveV1 = midnightApexSaveDescriptor.createDefault();
	private ranked = createRankedRun(SLUG, null, authState);
	private camMode: CameraMode = 0;
	private rafId: number | null = null;
	private lastTs = 0;
	private destroyed = false;
	private dragging = false;
	private lastDragX = 0;
	private lastDragY = 0;
	private unregisterBridge: (() => void) | null = null;
	private hudSyncTimer = 0;
	private resultSavedForRun = false;
	private lastStageIndex = 0;
	private lastMode: GameRunMode = 'campaign';

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
			e.preventDefault();
		}
		this.audio?.unlock();
		if (e.repeat) return;
		if (e.code === 'KeyP' || e.code === 'Escape') {
			if (this.sim.screen === 'racing') this.pause();
			else if (this.sim.screen === 'paused') this.resume();
			return;
		}
		if (e.code === 'KeyC') {
			this.cycleCamera();
			return;
		}
		if (e.code === 'KeyR' && (this.sim.screen === 'racing' || this.sim.screen === 'gameover')) {
			this.restart();
			return;
		}
		if (e.code === 'Space' && this.sim.screen === 'showroom') {
			this.launchRun('campaign', Math.min(5, this.save.highestStageCleared));
			return;
		}
		this.applyKey(e.code, true);
	};

	private readonly onKeyUp = (e: KeyboardEvent): void => {
		this.applyKey(e.code, false);
	};

	private readonly onBlur = (): void => {
		this.input = createIdleInput();
		this.dragging = false;
	};

	private readonly onVisibility = (): void => {
		if (document.hidden && this.sim.screen === 'racing') {
			this.pause();
		}
	};

	private readonly onPointerDown = (e: PointerEvent): void => {
		this.audio?.unlock();
		this.dragging = true;
		this.lastDragX = e.clientX;
		this.lastDragY = e.clientY;
	};

	private readonly onPointerMove = (e: PointerEvent): void => {
		if (!this.dragging || !this.scene) return;
		this.scene.adjustOrbit(e.clientX - this.lastDragX, e.clientY - this.lastDragY);
		this.lastDragX = e.clientX;
		this.lastDragY = e.clientY;
	};

	private readonly onPointerUp = (): void => {
		this.dragging = false;
	};

	private applyKey(code: string, down: boolean): void {
		if (code === 'ArrowLeft' || code === 'KeyA') this.input.steerLeft = down;
		if (code === 'ArrowRight' || code === 'KeyD') this.input.steerRight = down;
		if (code === 'ArrowDown' || code === 'KeyS') this.input.brake = down;
		if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
			this.input.nitro = down;
		}
		if (code === 'KeyE') this.input.gadget = down;
	}

	public init(
		container: HTMLElement,
		ctx: GameShellContext,
		onProgress?: (pct: number) => void
	): Promise<void> {
		this.destroyed = false;
		this.container = container;
		this.ctx = ctx;
		this.ranked = createRankedRun(SLUG, ctx.owner, authState);
		onProgress?.(20);

		this.controller = createAccountStateController(
			midnightApexSaveDescriptor,
			ctx.owner,
			() => !this.destroyed && !ctx.signal?.aborted
		);
		this.save = this.controller.load();
		this.camMode = this.save.settings.defaultCamera;
		onProgress?.(50);
		if (ctx.owner) {
			void this.controller.sync().then((synced) => {
				if (!synced || this.destroyed || ctx.signal?.aborted) return;
				this.save = synced;
				this.scene?.setPlayerCar(this.save.selectedCarId, this.save.selectedLivery);
				this.ui?.renderDashboard(this.save);
			});
		}

		this.audio = new ApexAudio();
		this.ui = new ApexUI(container, {
			onLaunch: (mode, stageIdx) => this.launchRun(mode, stageIdx),
			onSelectCar: (id) => this.selectCar(id),
			onBuyCar: (id) => this.buyCar(id),
			onSelectLivery: (id) => this.selectLivery(id),
			onBuyLivery: (id) => this.buyLivery(id),
			onBuyUpgrade: (id) => this.buyUpgrade(id),
			onPickPerk: (id) => this.pickPerk(id),
			onResume: () => this.resume(),
			onRestart: () => this.restart(),
			onReturnShowroom: () => this.returnToShowroom(),
			onCycleCamera: () => this.cycleCamera(true),
			onShowroomPreset: (preset) => {
				this.audio?.playUiClick();
				this.scene?.setShowroomPreset(preset);
			},
			onToggleShake: () => this.toggleShake(),
			onTouchInput: (key, down) => {
				this.audio?.unlock();
				this.input[key] = down;
			},
			onTabChange: () => {
				this.audio?.playUiClick();
				this.ui?.renderDashboard(this.save);
			}
		});

		try {
			this.scene = new ApexScene(this.ui.canvas, (manifest) => {
				this.ui?.setManifest(manifest);
			});
			this.scene.setPlayerCar(this.save.selectedCarId, this.save.selectedLivery, true);
			this.scene.setCameraMode(this.camMode);
			this.scene.resize(container.clientWidth || 960, container.clientHeight || 540);
		} catch (err) {
			const msg =
				err instanceof Error ? err.message : 'WebGL initialization failed on this device.';
			this.ui.showError(msg);
			ctx.reportFailure?.(err instanceof Error ? err : new Error(msg));
			return Promise.resolve();
		}

		ctx.registerMetricsProvider?.(() => this.scene?.getMetrics() ?? null);
		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () => this.sim.screen === 'racing' || this.sim.screen === 'paused',
				isPaused: () => this.sim.screen === 'paused',
				canRestart: () => this.sim.screen !== 'showroom',
				handlesOwnShortcuts: { pause: true, restart: true },
				onPauseToggle: () => {
					if (this.sim.screen === 'racing') this.pause();
					else if (this.sim.screen === 'paused') this.resume();
				},
				onRestart: () => this.restart()
			});
		}

		this.bindListeners();
		this.ui.renderDashboard(this.save);
		onProgress?.(100);
		return Promise.resolve();
	}

	private bindListeners(): void {
		if (!this.ui) return;
		window.addEventListener('keydown', this.onKeyDown);
		window.addEventListener('keyup', this.onKeyUp);
		window.addEventListener('blur', this.onBlur);
		window.addEventListener('pointermove', this.onPointerMove);
		window.addEventListener('pointerup', this.onPointerUp);
		document.addEventListener('visibilitychange', this.onVisibility);
		this.ui.canvas.addEventListener('pointerdown', this.onPointerDown);
	}

	private persistSave(next: MidnightApexSaveV1): void {
		this.save = next;
		this.controller?.save(next);
		this.ui?.renderDashboard(this.save);
		this.ctx?.notifyStateChange?.();
	}

	private selectCar(carId: string): void {
		if (!this.save.unlockedCarIds.includes(carId)) return;
		this.audio?.playUiClick();
		this.scene?.setPlayerCar(carId, this.save.selectedLivery);
		this.persistSave({ ...this.save, selectedCarId: carId });
	}

	private buyCar(carId: string): void {
		const res = purchaseCarLocal(this.save, carId);
		if (!res) return;
		this.audio?.playUiUnlock();
		this.scene?.setPlayerCar(carId, this.save.selectedLivery);
		this.persistSave(res.save);
	}

	private selectLivery(liveryId: LiveryId): void {
		if (!this.save.unlockedLiveries.includes(liveryId)) return;
		this.audio?.playUiClick();
		this.scene?.setPlayerCar(this.save.selectedCarId, liveryId);
		this.persistSave({ ...this.save, selectedLivery: liveryId });
	}

	private buyLivery(liveryId: LiveryId): void {
		const res = purchaseLiveryLocal(this.save, liveryId);
		if (!res) return;
		this.audio?.playUiUpgrade();
		this.scene?.setPlayerCar(this.save.selectedCarId, liveryId);
		this.persistSave(res.save);
	}

	private buyUpgrade(upgradeId: string): void {
		const res = purchaseUpgradeLocal(this.save, upgradeId);
		if (!res) return;
		this.audio?.playUiUpgrade();
		this.persistSave(res.save);
	}

	private cycleCamera(persist = false): void {
		this.camMode = ((this.camMode + 1) % 3) as CameraMode;
		this.scene?.setCameraMode(this.camMode);
		this.audio?.playUiClick();
		if (persist) {
			this.persistSave({
				...this.save,
				settings: { ...this.save.settings, defaultCamera: this.camMode }
			});
		}
	}

	private toggleShake(): void {
		this.audio?.playUiClick();
		this.persistSave({
			...this.save,
			settings: { ...this.save.settings, screenShake: !this.save.settings.screenShake }
		});
	}

	private launchRun(mode: GameRunMode, stageIndex: number, keepPerks = false): void {
		this.audio?.unlock();
		this.lastMode = mode;
		this.lastStageIndex = stageIndex;
		this.resultSavedForRun = false;
		this.input = createIdleInput();
		this.scene?.resetOrbit();
		this.scene?.setPlayerCar(this.save.selectedCarId, this.save.selectedLivery);
		startRun(
			this.sim,
			mode,
			stageIndex,
			this.save.selectedCarId,
			this.save.upgradeTiers,
			keepPerks
		);
		this.ranked.start(mode);
		const district = getDistrictByIndex(stageIndex);
		const car = getCarById(this.save.selectedCarId);
		this.audio?.setPaused(false);
		this.audio?.playDistrictBgm(district, this.sim.heat >= 4);
		this.audio?.startDriveLoops(car.engineProfile, district.weather === 'rain');
		this.ui?.syncScreen(this.sim, this.save, 0);
		this.ctx?.notifyStateChange?.();
	}

	private pickPerk(perkId: string): void {
		this.audio?.playUiUpgrade();
		applyRunPerk(this.sim, perkId);
		this.launchRun('campaign', Math.min(5, this.sim.stageIndex + 1), true);
	}

	private returnToShowroom(): void {
		this.sim.screen = 'showroom';
		this.input = createIdleInput();
		this.scene?.resetOrbit();
		this.audio?.stopDriveLoops();
		this.audio?.setPaused(false);
		this.audio?.playShowroomBgm();
		this.ui?.renderDashboard(this.save);
		this.ui?.syncScreen(this.sim, this.save, 0);
		this.ctx?.notifyStateChange?.();
	}

	private finalizeRunState(): void {
		if (this.resultSavedForRun) return;
		this.resultSavedForRun = true;
		const district = getDistrictByIndex(this.sim.stageIndex);
		const cleared = this.sim.screen === 'perk-draft' || this.sim.screen === 'victory';
		const unlocked = new Set(this.save.unlockedCarIds);
		if (this.sim.unlockedBossCar) unlocked.add('car_10_omega_apex');
		const nextRanks = { ...this.save.stageBestRanks };
		if (cleared) {
			const order = { C: 1, B: 2, A: 3, S: 4 } as const;
			const prev = nextRanks[district.id];
			if (!prev || order[this.sim.lastRank] > order[prev])
				nextRanks[district.id] = this.sim.lastRank;
		}
		const score = Math.floor(this.sim.score);
		this.persistSave({
			...this.save,
			cash: this.save.cash + Math.floor(this.sim.runCash),
			unlockedCarIds: [...unlocked],
			highestStageCleared: cleared
				? Math.max(this.save.highestStageCleared, this.sim.stageIndex + 1)
				: this.save.highestStageCleared,
			stageBestRanks: nextRanks,
			campaignBestScore:
				this.sim.mode === 'campaign'
					? Math.max(this.save.campaignBestScore, score)
					: this.save.campaignBestScore,
			endlessBestScore:
				this.sim.mode === 'endless'
					? Math.max(this.save.endlessBestScore, score)
					: this.save.endlessBestScore,
			endlessBestKm:
				this.sim.mode === 'endless'
					? Math.max(this.save.endlessBestKm, Number(this.sim.distanceKm.toFixed(2)))
					: this.save.endlessBestKm,
			totalTakedowns: this.save.totalTakedowns + this.sim.takedowns
		});
		if (score > 0 && this.sim.elapsedSec >= 4) {
			void this.ranked
				.finish(buildMidnightApexScoreSubmission(this.sim, this.sim.mode))
				.catch(() => undefined);
		}
	}

	private readonly tick = (ts: number): void => {
		if (this.destroyed) return;
		this.rafId = requestAnimationFrame(this.tick);
		const rawDt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
		this.lastTs = ts;

		try {
			if (this.sim.screen === 'racing') {
				const car = getCarById(this.sim.carId);
				const district = getDistrictByIndex(this.sim.stageIndex);
				let runEnded = false;
				this.acc.advance(rawDt, () => {
					if (runEnded) return;
					stepSimulation(this.sim, this.input, FIXED_DT);
					this.audio?.processFrameEvents(this.sim, ts);
					if (this.sim.events.heatUp && this.sim.heat >= 4) {
						this.audio?.playDistrictBgm(district, true);
					}
					if (this.sim.events.gameOver || this.sim.events.stageCleared) {
						runEnded = true;
						this.finalizeRunState();
					}
				});
				this.input.gadget = false;
				this.audio?.syncTelemetry(this.sim, car.engineProfile);
			} else {
				this.sim.sirenClock += rawDt;
			}
			this.scene?.render(this.sim, rawDt, this.save.settings.screenShake);
			this.hudSyncTimer += rawDt;
			if (this.hudSyncTimer >= 0.05) {
				this.hudSyncTimer = 0;
				this.ui?.syncScreen(this.sim, this.save, 0.05);
			}
		} catch (err) {
			this.ctx?.reportFailure?.(err instanceof Error ? err : new Error(String(err)));
		}
	};

	public start(): void {
		if (this.destroyed || this.rafId !== null) return;
		this.audio?.playShowroomBgm();
		this.lastTs = performance.now();
		this.rafId = requestAnimationFrame(this.tick);
	}

	public pause(): void {
		if (this.sim.screen !== 'racing') return;
		this.sim.screen = 'paused';
		this.input = createIdleInput();
		this.audio?.setPaused(true);
		this.ui?.syncScreen(this.sim, this.save, 0);
		this.ctx?.notifyStateChange?.();
	}

	public resume(): void {
		if (this.sim.screen !== 'paused') return;
		this.sim.screen = 'racing';
		this.lastTs = performance.now();
		const car = getCarById(this.sim.carId);
		const district = getDistrictByIndex(this.sim.stageIndex);
		this.audio?.setPaused(false);
		this.audio?.startDriveLoops(car.engineProfile, district.weather === 'rain');
		this.ui?.syncScreen(this.sim, this.save, 0);
		this.ctx?.notifyStateChange?.();
	}

	public restart(): void {
		this.launchRun(this.lastMode, this.lastStageIndex, false);
	}

	public resize(width: number, height: number): void {
		this.scene?.resize(width, height);
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		if (this.rafId !== null) {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		window.removeEventListener('keydown', this.onKeyDown);
		window.removeEventListener('keyup', this.onKeyUp);
		window.removeEventListener('blur', this.onBlur);
		window.removeEventListener('pointermove', this.onPointerMove);
		window.removeEventListener('pointerup', this.onPointerUp);
		document.removeEventListener('visibilitychange', this.onVisibility);
		this.ui?.canvas.removeEventListener('pointerdown', this.onPointerDown);
		this.unregisterBridge?.();
		this.unregisterBridge = null;
		this.ranked.dispose();
		this.audio?.destroy();
		this.audio = null;
		this.scene?.dispose();
		this.scene = null;
		this.ui?.dispose();
		this.ui = null;
		this.container = null;
	}
}

export function createMidnightApexGame(): PlayableGame {
	return new MidnightApexGame();
}
