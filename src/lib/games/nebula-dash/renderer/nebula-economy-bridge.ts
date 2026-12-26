import {
	computePilotRunReward,
	createZeroPermUpgrades
} from '#lib/games/nebula-dash/game/armory-catalog.js';
import type { RunEconomyConfig } from '#lib/games/nebula-dash/game/engine-progression.js';
import { fleetShipToLegacyClass } from '#lib/games/nebula-dash/game/engine-progression.js';
import { computeDailyChallengeSeed } from '#lib/games/nebula-dash/game/engine-spawn.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import {
	MAX_HANGAR_LOADOUT_SIZE,
	PILOT_MAX_LEVEL,
	type FleetShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { DifficultyId, ShipClassId } from '#lib/games/nebula-dash/game/types.js';
import {
	applyNebulaPurchase,
	readNebulaEconomy
} from '#lib/games/nebula-dash/progression/economy.js';
import {
	createNebulaScoreSubmission,
	nebulaSaveDescriptor,
	parseNebulaSave,
	recordNebulaRun
} from '#lib/games/nebula-dash/progression/save.js';
import type { NebulaRunReport, NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import { NebulaPixiScene } from '#lib/games/nebula-dash/renderer/pixi-scene.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import { observeGameTheme } from '#lib/platform/engine/runtime-resources.js';
import type { GameShellContext } from '#lib/platform/engine/types.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';
import {
	applyRunRewardToWallet,
	type RunRewardSummary
} from '#lib/platform/progression/economy.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
import {
	createPurchaseId,
	submitServerPurchase
} from '#lib/platform/progression/purchase-client.js';
import { reportGameTelemetry } from '#lib/platform/telemetry/game-telemetry.js';
import type { GameScoreSubmission } from '#lib/platform/progression/types.js';

export type RewardStatus = 'idle' | 'pending' | 'queued' | 'below_minimum' | 'confirmed';
export interface RunRewardViewState {
	readonly status: RewardStatus;
	readonly summary: RunRewardSummary | null;
}
export interface EconomyUiState {
	readonly purchasePending: boolean;
	readonly error: string | null;
}
export interface StartRunSetup {
	readonly isDaily: boolean;
	readonly startShip: ShipClassId;
	readonly fleetShip: FleetShipId;
	readonly economyConfig: RunEconomyConfig;
}
type EditSaveResult =
	| { readonly ok: true; readonly save: NebulaSaveData }
	| { readonly ok: false; readonly error: string };

export function buildStartRunConfig(
	save: NebulaSaveData,
	dailyMode: boolean,
	bossRush: boolean,
	requestedFleetShip?: FleetShipId
): StartRunSetup {
	if (dailyMode && !bossRush) {
		return {
			isDaily: true,
			startShip: 'valkyrie',
			fleetShip: 'mk1_viper',
			economyConfig: {
				pilotLevel: 1,
				permUpgrades: createZeroPermUpgrades(),
				loadout: ['mk1_viper'],
				startFleetShip: 'mk1_viper'
			}
		};
	}
	const econ = readNebulaEconomy(save);
	const chosen =
		requestedFleetShip && econ.unlockedShips.includes(requestedFleetShip)
			? requestedFleetShip
			: econ.selectedFleetShip;
	const loadout = econ.loadout.includes(chosen)
		? econ.loadout
		: [chosen, ...econ.loadout].slice(0, MAX_HANGAR_LOADOUT_SIZE);
	return {
		isDaily: false,
		startShip: fleetShipToLegacyClass(chosen),
		fleetShip: chosen,
		economyConfig: {
			pilotLevel: econ.wallet.level,
			permUpgrades: econ.permUpgrades,
			loadout,
			startFleetShip: chosen,
			ordnance: save.selectedOrdnance ?? 'seekers'
		}
	};
}

export function selectUnlockedFleetShip(save: NebulaSaveData, shipId: FleetShipId): EditSaveResult {
	const econ = readNebulaEconomy(save);
	if (!econ.unlockedShips.includes(shipId))
		return { ok: false, error: 'Unlock this fighter before deploying.' };
	const loadout = econ.loadout.includes(shipId)
		? [...econ.loadout]
		: [shipId, ...econ.loadout].slice(0, MAX_HANGAR_LOADOUT_SIZE);
	return {
		ok: true,
		save: {
			...save,
			selectedFleetShip: shipId,
			selectedShipId: fleetShipToLegacyClass(shipId),
			loadout
		}
	};
}

export function toggleFleetBayEquip(save: NebulaSaveData, shipId: FleetShipId): EditSaveResult {
	const econ = readNebulaEconomy(save);
	if (!econ.unlockedShips.includes(shipId))
		return { ok: false, error: 'Unlock this fighter before equipping to a bay.' };
	if (econ.loadout.includes(shipId)) {
		if (econ.loadout.length <= 1)
			return { ok: false, error: 'Keep at least 1 fighter equipped in Bay 1.' };
		const nextLoadout = econ.loadout.filter((id) => id !== shipId);
		const nextSel = econ.selectedFleetShip === shipId ? nextLoadout[0] : econ.selectedFleetShip;
		return {
			ok: true,
			save: {
				...save,
				loadout: nextLoadout,
				selectedFleetShip: nextSel,
				selectedShipId: fleetShipToLegacyClass(nextSel)
			}
		};
	}
	if (econ.loadout.length >= MAX_HANGAR_LOADOUT_SIZE)
		return { ok: false, error: 'All 3 bays equipped — remove a bay first.' };
	return { ok: true, save: { ...save, loadout: [...econ.loadout, shipId] } };
}

export function selectUnlockedSkin(save: NebulaSaveData, skinId: ShipSkinId): EditSaveResult {
	const econ = readNebulaEconomy(save);
	if (!econ.unlockedSkins.includes(skinId))
		return { ok: false, error: 'Unlock this hull skin before equipping.' };
	return { ok: true, save: { ...save, selectedSkinId: skinId } };
}

export function createNebulaAccountController(
	activeAccount: string | null,
	isDestroyed: () => boolean
): AccountStateController<NebulaSaveData> {
	return createAccountStateController(
		nebulaSaveDescriptor,
		activeAccount,
		() => !isDestroyed() && (authState.user?.id ?? null) === activeAccount,
		{ online: () => authState.online }
	);
}

function normalizeShardMessage(message: string): string {
	return message.replace(/\bCredits\b/g, 'Aether Shards').replace(/\bCr\b/g, 'SHD');
}

export async function executeNebulaPurchase(ctx: {
	readonly save: NebulaSaveData;
	readonly activeAccount: string | null;
	readonly kind: 'ship' | 'skin' | 'upgrade';
	readonly itemId: string;
	readonly stateController: AccountStateController<NebulaSaveData> | null;
}): Promise<
	| { readonly ok: true; readonly save: NebulaSaveData; readonly duplicate: boolean }
	| { readonly ok: false; readonly error: string }
> {
	if (ctx.activeAccount !== null) {
		const res = await submitServerPurchase({
			slug: 'nebula-dash',
			accountId: ctx.activeAccount,
			request: { purchaseId: createPurchaseId('nd'), kind: ctx.kind, itemId: ctx.itemId },
			online: authState.online
		});
		if (!res.ok) return { ok: false, error: normalizeShardMessage(res.error) };
		const nextSave = parseNebulaSave(res.purchase.state);
		ctx.stateController?.applyAuthoritativeState(nextSave, res.purchase.revision);
		void authState.refreshAccountOverview();
		if (!res.purchase.duplicate) {
			reportGameTelemetry({ gameSlug: 'nebula-dash', event: 'purchase_item' });
			if (ctx.kind === 'ship' || ctx.kind === 'skin') {
				reportGameTelemetry({ gameSlug: 'nebula-dash', event: 'unlock_item' });
			}
		}
		return { ok: true, save: nextSave, duplicate: res.purchase.duplicate };
	}
	const outcome = applyNebulaPurchase(ctx.save, {
		purchaseId: createPurchaseId('nd_g'),
		kind: ctx.kind,
		itemId: ctx.itemId
	});
	if (!outcome.ok) return { ok: false, error: normalizeShardMessage(outcome.error) };
	ctx.stateController?.save(outcome.save);
	if (!outcome.duplicate) {
		reportGameTelemetry({ gameSlug: 'nebula-dash', event: 'purchase_item' });
		if (ctx.kind === 'ship' || ctx.kind === 'skin') {
			reportGameTelemetry({ gameSlug: 'nebula-dash', event: 'unlock_item' });
		}
	}
	return { ok: true, save: outcome.save, duplicate: outcome.duplicate };
}

export function applyGuestRunRewards(save: NebulaSaveData, report: NebulaRunReport) {
	const econ = readNebulaEconomy(save);
	const delta = computePilotRunReward({
		difficulty: report.difficulty,
		score: report.score,
		sectorReached: report.sectorReached,
		kills: report.kills,
		bossesDefeated: report.bossesDefeated,
		victory: report.victory,
		bossRush: report.bossRush === true,
		starCrystalsCollected: report.starCrystalsCollected ?? 0,
		bankedCrystals: report.bankedCrystals,
		unbankedCrystals: report.unbankedCrystals,
		durationMs: report.durationMs,
		currentXp: econ.wallet.xp,
		creditMagnetRank: report.dailyMode ? 0 : econ.permUpgrades.credit_magnet
	});
	const rewards = applyRunRewardToWallet(econ.wallet, delta, PILOT_MAX_LEVEL);
	if (rewards.leveledUp) reportGameTelemetry({ gameSlug: 'nebula-dash', event: 'level_up' });
	return { save: { ...save, wallet: rewards.wallet }, rewards };
}

export function applyServerRunRewards(
	save: NebulaSaveData,
	rewards: RunRewardSummary
): NebulaSaveData {
	if (rewards.leveledUp) reportGameTelemetry({ gameSlug: 'nebula-dash', event: 'level_up' });
	return { ...save, wallet: rewards.wallet };
}

export function resolveRunOutcome(input: {
	readonly save: NebulaSaveData;
	readonly summary: NebulaRunSummary;
	readonly dailyMode: boolean;
	readonly activeFleetShip: FleetShipId;
	readonly isVictory: boolean;
	readonly isGuest: boolean;
	readonly isOnline: boolean;
}): {
	readonly save: NebulaSaveData;
	readonly rewardView: RunRewardViewState;
	readonly leveledUp: boolean;
	readonly submission: GameScoreSubmission | null;
} {
	const { summary } = input;
	const report: NebulaRunReport = {
		difficulty: summary.difficulty,
		startShip: input.dailyMode ? 'valkyrie' : summary.startShip,
		fleetShip: input.dailyMode ? 'mk1_viper' : input.activeFleetShip,
		score: summary.score,
		sectorReached: summary.sectorNum,
		kills: summary.kills,
		elitesDestroyed: summary.elitesDestroyed,
		bossesDefeated: summary.bossesDefeated,
		maxCombo: summary.maxCombo,
		durationMs: summary.elapsedMs,
		victory: input.isVictory,
		bossRush: summary.bossRush,
		dailyMode: input.dailyMode,
		starCrystalsCollected: summary.starCrystalsCollected ?? 0,
		bankedCrystals: summary.bankedCrystals ?? 0,
		unbankedCrystals: summary.unbankedCrystals ?? 0,
		...(summary.rankGrade ? { rankGrade: summary.rankGrade } : {})
	};
	let nextSave = recordNebulaRun(input.save, report).save;
	let rewardView: RunRewardViewState;
	let leveledUp = false;
	if (input.isGuest) {
		const rewarded = applyGuestRunRewards(nextSave, report);
		nextSave = rewarded.save;
		rewardView = { status: 'confirmed', summary: rewarded.rewards };
		leveledUp = rewarded.rewards.leveledUp;
	} else {
		const eligible =
			summary.score >= 50 &&
			summary.elapsedMs >= 10_000 &&
			(summary.bossRush || summary.kills >= 1);
		rewardView = eligible
			? { status: input.isOnline ? 'pending' : 'queued', summary: null }
			: { status: 'below_minimum', summary: null };
	}
	return {
		save: nextSave,
		rewardView,
		leveledUp,
		submission: summary.score > 0 ? createNebulaScoreSubmission(report) : null
	};
}

export function prepareNebulaSortie(
	save: NebulaSaveData,
	difficulty: DifficultyId,
	dailyMode: boolean,
	bossRush: boolean,
	requestedFleetShip?: FleetShipId
) {
	const setup = buildStartRunConfig(save, dailyMode, bossRush, requestedFleetShip);
	const nextSave = setup.isDaily
		? { ...save, selectedDifficulty: difficulty }
		: {
				...save,
				selectedDifficulty: difficulty,
				selectedFleetShip: setup.fleetShip,
				selectedShipId: setup.startShip
			};
	return {
		save: nextSave,
		startShip: setup.startShip,
		seed: setup.isDaily ? computeDailyChallengeSeed() : Date.now() & 0x7fffffff,
		economyConfig: setup.economyConfig
	};
}

export function isNebulaNightTheme(): boolean {
	return typeof document !== 'undefined' && document.documentElement.dataset.theme !== 'day';
}

export function allowNebulaScreenShake(): boolean {
	const reduced =
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	return platformPrefs.screenShake && !reduced;
}

export function attachNebulaShellLifecycle(
	ctx: GameShellContext,
	deps: {
		readonly isContextLost: () => boolean;
		readonly isRunning: () => boolean;
		readonly isPaused: () => boolean;
		readonly isMenu: () => boolean;
		readonly isMuted: () => boolean;
		readonly onPause: () => void;
		readonly onResume: () => void;
		readonly onRestart: () => void;
		readonly onMuteToggle: () => void;
		readonly onThemeChange: (isNight: boolean) => void;
	}
): () => void {
	const unreg = ctx.registerShellBridge?.({
		canPause: () => !deps.isContextLost() && (deps.isRunning() || deps.isPaused()),
		isPaused: deps.isPaused,
		canRestart: () => !deps.isContextLost() && !deps.isMenu(),
		isMuted: deps.isMuted,
		onPauseToggle: () => (deps.isPaused() ? deps.onResume() : deps.onPause()),
		onRestart: deps.onRestart,
		onMuteToggle: deps.onMuteToggle
	});
	const stopTheme = observeGameTheme(
		guardGameCallback(() => deps.onThemeChange(isNebulaNightTheme()), ctx.reportFailure)
	);
	const onVis = () => document.hidden && deps.isRunning() && deps.onPause();
	const onBlur = () => deps.isRunning() && deps.onPause();
	document.addEventListener('visibilitychange', onVis);
	window.addEventListener('blur', onBlur);
	return () => {
		if (unreg) unreg();
		stopTheme?.();
		document.removeEventListener('visibilitychange', onVis);
		window.removeEventListener('blur', onBlur);
	};
}

export async function mountNebulaPixiScene(input: {
	readonly container: HTMLElement;
	readonly initialSkin: ShipSkinId;
	readonly isDestroyed: () => boolean;
	readonly onSceneCreated: (scene: NebulaPixiScene) => void;
	readonly onRuntimeError?: (error: unknown) => void;
	readonly onContextLost: () => void;
	readonly onContextRestored: () => void;
}): Promise<{ readonly host: HTMLDivElement; readonly scene: NebulaPixiScene } | null> {
	const host = document.createElement('div');
	host.className = 'relative h-full w-full overflow-hidden bg-(--ka-canvas) select-none';
	input.container.appendChild(host);
	const scene = new NebulaPixiScene();
	input.onSceneCreated(scene);
	await scene.init(host, isNebulaNightTheme(), {
		onRuntimeError: input.onRuntimeError,
		onContextLost: input.onContextLost,
		onContextRestored: input.onContextRestored
	});
	if (input.isDestroyed()) {
		scene.destroy();
		host.remove();
		return null;
	}
	await scene.setSkin(input.initialSkin);
	if (input.isDestroyed()) {
		scene.destroy();
		host.remove();
		return null;
	}
	return { host, scene };
}

export function bindNebulaSessionLifecycle(
	ctx: GameShellContext,
	deps: {
		readonly stateController: AccountStateController<NebulaSaveData>;
		readonly isDestroyed: () => boolean;
		readonly isContextLost: () => boolean;
		readonly isRunning: () => boolean;
		readonly isPaused: () => boolean;
		readonly isMenu: () => boolean;
		readonly isMuted: () => boolean;
		readonly onPause: () => void;
		readonly onResume: () => void;
		readonly onRestart: () => void;
		readonly onMuteToggle: () => void;
		readonly onThemeChange: (isNight: boolean) => void;
		readonly onRewards: (rewards: RunRewardSummary) => void;
		readonly onCloudMerged: (merged: NebulaSaveData) => void;
	}
): () => void {
	const stopShell = attachNebulaShellLifecycle(ctx, deps);
	const stopRewards = authState.onGameRewards('nebula-dash', (rewards) => {
		if (deps.isDestroyed()) return;
		deps.onRewards(rewards);
		void authState.refreshAccountOverview();
	});
	void deps.stateController.sync().then((merged) => {
		if (!deps.isDestroyed() && merged) deps.onCloudMerged(merged);
	});
	return () => {
		stopShell();
		stopRewards();
	};
}
