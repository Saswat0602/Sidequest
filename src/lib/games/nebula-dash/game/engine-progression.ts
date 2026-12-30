import {
	spawnBurst,
	spawnFloatingText,
	spawnShockwave,
	triggerEmpNova,
	triggerPhaseDash
} from '#lib/games/nebula-dash/game/abilities.js';
import {
	computePowerupScaling,
	createZeroPermUpgrades
} from '#lib/games/nebula-dash/game/armory-catalog.js';
import { markEnemyDamaged } from '#lib/games/nebula-dash/game/combat.js';
import type { NebulaFrameEvents } from '#lib/games/nebula-dash/game/events.js';
import {
	FLEET_SHIPS,
	MAX_HANGAR_LOADOUT_SIZE,
	MAX_NUKE_BOMBS,
	resolveCanonicalShipId,
	type FleetShipId,
	type PermUpgradeId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';
import {
	SECONDARY_ORDNANCE,
	type SecondaryOrdnanceId
} from '#lib/games/nebula-dash/game/ordnance.js';
import { resolveCycleShip, swapPlayerFighter } from '#lib/games/nebula-dash/game/player.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import type {
	ComputedPlayerStats,
	EnemySlot,
	NebulaInputFrame,
	PlayerState,
	ShipClassId
} from '#lib/games/nebula-dash/game/types.js';
import {
	fireFleetUltimate,
	triggerMegaNukeBomb
} from '#lib/games/nebula-dash/game/weapon-specials.js';

export interface RunEconomyConfig {
	readonly pilotLevel: number;
	readonly permUpgrades: Readonly<Record<PermUpgradeId, number>>;
	readonly loadout: readonly FleetShipId[];
	readonly startFleetShip: FleetShipId;
	readonly ordnance?: SecondaryOrdnanceId;
}

export function applyStartingOrdnance(
	player: PlayerState,
	ordnance: SecondaryOrdnanceId | undefined,
	dailyMode: boolean
): void {
	if (dailyMode || !ordnance || ordnance === 'none') return;
	const mod = SECONDARY_ORDNANCE[ordnance].moduleId;
	if (mod && player.modules[mod] < 1) {
		player.modules[mod] = 1;
	}
}

export interface RunEconomyState {
	pilotLevel: number;
	permUpgrades: Record<PermUpgradeId, number>;
	loadout: FleetShipId[];
	activeFleetShip: FleetShipId;
	weaponPowerLevel: number;
	nukeBombs: number;
	ultimateCooldown: number;
	ultimateCooldownMax: number;
	starCrystalsCollected: number;
	bankedCrystals: number;
	unbankedCrystals: number;
	lootMagnetTimer: number;
}

export function createDefaultRunEconomyState(): RunEconomyState {
	const starter = FLEET_SHIPS.mk1_viper;
	return {
		pilotLevel: 1,
		permUpgrades: createZeroPermUpgrades(),
		loadout: ['mk1_viper'],
		activeFleetShip: starter.id,
		weaponPowerLevel: 1,
		nukeBombs: 1,
		ultimateCooldown: 0,
		ultimateCooldownMax: starter.ultimateCooldown,
		starCrystalsCollected: 0,
		bankedCrystals: 0,
		unbankedCrystals: 0,
		lootMagnetTimer: 0
	};
}

export function resetRunEconomy(
	state: RunEconomyState,
	dailyMode: boolean,
	fallbackShipId: string,
	config?: RunEconomyConfig
): void {
	const chosen: FleetShipId = dailyMode
		? 'mk1_viper'
		: (config?.startFleetShip ?? resolveCanonicalShipId(fallbackShipId));
	const spec = FLEET_SHIPS[chosen];
	// Daily Op normalizes pilot level, Armory upgrades, and loadout so skill decides the daily ladder.
	state.pilotLevel = dailyMode ? 1 : Math.max(1, Math.min(30, Math.floor(config?.pilotLevel ?? 1)));
	state.permUpgrades = dailyMode
		? createZeroPermUpgrades()
		: { ...createZeroPermUpgrades(), ...(config?.permUpgrades ?? {}) };
	if (dailyMode) {
		state.loadout = ['mk1_viper'];
	} else {
		const rawLoadout = config?.loadout?.length ? config.loadout : [chosen];
		const deduped: FleetShipId[] = [];
		for (const id of rawLoadout) {
			if (!deduped.includes(id) && deduped.length < MAX_HANGAR_LOADOUT_SIZE) deduped.push(id);
		}
		if (!deduped.includes(chosen)) deduped.unshift(chosen);
		state.loadout = deduped.slice(0, MAX_HANGAR_LOADOUT_SIZE);
	}
	state.activeFleetShip = chosen;
	state.weaponPowerLevel = 1;
	state.nukeBombs = 1;
	state.ultimateCooldown = 0;
	state.ultimateCooldownMax = spec.ultimateCooldown;
	state.starCrystalsCollected = 0;
	state.bankedCrystals = 0;
	state.unbankedCrystals = 0;
	state.lootMagnetTimer = 0;
}

export function bankSectorCrystals(state: RunEconomyState): void {
	if (state.unbankedCrystals <= 0) return;
	state.bankedCrystals = Math.min(60, state.bankedCrystals + state.unbankedCrystals);
	state.unbankedCrystals = 0;
	state.starCrystalsCollected = state.bankedCrystals;
}

export function applyRunEconomyStats(
	stats: ComputedPlayerStats,
	state: RunEconomyState,
	player: PlayerState
): void {
	const perm = state.permUpgrades;
	const ship = FLEET_SHIPS[state.activeFleetShip];
	const wpnMult = 1 + (state.weaponPowerLevel - 1) * 0.2;
	stats.damage *= (1 + perm.cannons * 0.07) * wpnMult;
	stats.pierce += perm.optics >= 4 ? 1 : 0;
	stats.moveSpeed *= 1 + perm.afterburner * 0.04;
	stats.dashCooldownMax = Math.max(0.85, stats.dashCooldownMax * Math.pow(0.95, perm.afterburner));
	stats.shieldRegenRate *= (1 + perm.shield_matrix * 0.1) * (1 + ship.shieldRegenBonus);
	stats.empChargeMultiplier *= 1 + perm.capacitor * 0.08;
	stats.magnetRadius *= (1 + perm.credit_magnet * 0.22) * (state.lootMagnetTimer > 0 ? 3.2 : 1.0);
	player.critChance = Math.min(0.75, ship.critChance + perm.optics * 0.04);
	player.phaseDodge = Math.min(0.35, ship.phaseDodge);
	player.executeBonus = ship.executeBonus;
	player.deathAoeRatio = ship.deathAoeRatio;
	stats.deathAoeRatio = ship.deathAoeRatio;
}

export function applyPermHullShieldBonuses(player: PlayerState, state: RunEconomyState): void {
	const bonusHull = state.permUpgrades.hull_plating * 18;
	const bonusShield = state.permUpgrades.shield_matrix * 14;
	const spec = FLEET_SHIPS[state.activeFleetShip];
	player.maxHull = spec.hullBase + bonusHull;
	player.hull = player.maxHull;
	player.maxShield = spec.shieldBase + bonusShield;
	player.shield = player.maxShield;
	player.hitboxScale =
		state.activeFleetShip === 'mk1_viper' || state.activeFleetShip === 'mk4_phantom'
			? 0.9
			: state.activeFleetShip === 'mk3_striker' || state.activeFleetShip === 'mk5_aegis'
				? 1.08
				: 1.0;
}

export function stepEconomyTimersAndInputs(input: {
	readonly state: RunEconomyState;
	readonly player: PlayerState;
	readonly stats: ComputedPlayerStats;
	readonly dt: number;
	readonly pools: NebulaPools;
	readonly rng: () => number;
	readonly ev: NebulaFrameEvents;
	readonly bombPressed: boolean;
	readonly ultimatePressed: boolean;
	readonly onDamageEnemy: (
		enemy: import('#lib/games/nebula-dash/game/types.js').EnemySlot,
		dmg: number,
		color: string
	) => void;
}): void {
	const { state, player, stats, dt, pools, rng, ev, onDamageEnemy } = input;
	if (state.ultimateCooldown > 0) {
		state.ultimateCooldown = Math.max(0, state.ultimateCooldown - dt);
	}
	if (state.lootMagnetTimer > 0) {
		state.lootMagnetTimer = Math.max(0, state.lootMagnetTimer - dt);
	}
	// Chronos Dilation Aura passive slows nearby enemy projectiles inside 140px.
	const shipSpec = FLEET_SHIPS[state.activeFleetShip];
	if (shipSpec.chronoAuraRadius > 0) {
		const r2 = shipSpec.chronoAuraRadius * shipSpec.chronoAuraRadius;
		for (let i = 0; i < pools.enemyBullets.length; i += 1) {
			const eb = pools.enemyBullets[i];
			if (!eb.active) continue;
			const dx = eb.x - player.x;
			const dy = eb.y - player.y;
			if (dx * dx + dy * dy <= r2) {
				eb.x -= eb.vx * dt * 0.45;
				eb.y -= eb.vy * dt * 0.45;
			}
		}
	}
	if (input.bombPressed && state.nukeBombs > 0) {
		state.nukeBombs -= 1;
		triggerMegaNukeBomb(player, stats, pools, rng, ev, onDamageEnemy);
	}
	if (input.ultimatePressed && state.ultimateCooldown <= 0) {
		state.ultimateCooldown = shipSpec.ultimateCooldown;
		state.ultimateCooldownMax = shipSpec.ultimateCooldown;
		fireFleetUltimate(state.activeFleetShip, player, stats, pools, rng, ev, onDamageEnemy);
	}
}

export function collectStarCrystal(
	state: RunEconomyState,
	player: PlayerState,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): boolean {
	if (state.starCrystalsCollected >= 60) return false;
	state.unbankedCrystals += 1;
	state.starCrystalsCollected = state.bankedCrystals + state.unbankedCrystals;
	ev.scrapPickup = true;
	spawnBurst(pools, rng, player.x, player.y, '#d4ab4e', 10, 140);
	spawnFloatingText(pools, player.x, player.y - 26, '+1 ◈ SHD', '#d4ab4e', 1.0);
	return true;
}

export function resolveScaledPowerupDuration(baseDuration: number, state: RunEconomyState): number {
	const scaling = computePowerupScaling(state.pilotLevel);
	const capMult = 1 + state.permUpgrades.capacitor * 0.1;
	return baseDuration * scaling.durationMult * capMult;
}

export function grantBonusBomb(state: RunEconomyState): boolean {
	if (state.nukeBombs >= MAX_NUKE_BOMBS) return false;
	state.nukeBombs += 1;
	return true;
}

export function fleetShipToLegacyClass(id: FleetShipId): ShipClassId {
	if (id === 'mk5_aegis') return 'titan';
	if (id === 'mk4_phantom' || id === 'mk7_chronos' || id === 'mk8_valkyrie') return 'spectre';
	return 'valkyrie';
}

export function swapFleetBay(
	economy: RunEconomyState,
	player: PlayerState,
	bayIndex: number,
	pools: NebulaPools,
	rng: () => number,
	ev: NebulaFrameEvents
): boolean {
	if (!Number.isInteger(bayIndex) || bayIndex < 0 || bayIndex >= economy.loadout.length) {
		return false;
	}
	const target = economy.loadout[bayIndex];
	if (target === economy.activeFleetShip || player.swapCooldown > 0) return false;

	const hullRatio = player.hull / Math.max(1, player.maxHull);
	const shieldRatio = player.shield / Math.max(1, player.maxShield);
	economy.activeFleetShip = target;
	player.shipId = fleetShipToLegacyClass(target);

	const spec = FLEET_SHIPS[target];
	const nextMaxHull = Math.round(
		spec.hullBase + economy.permUpgrades.hull_plating * 18 + player.shopLevels.maxhull * 35
	);
	const nextMaxShield = Math.round(
		spec.shieldBase + economy.permUpgrades.shield_matrix * 14 + player.shopLevels.shield * 25
	);
	player.hitboxScale =
		target === 'mk1_viper' || target === 'mk4_phantom'
			? 0.9
			: target === 'mk3_striker' || target === 'mk5_aegis'
				? 1.08
				: 1.0;
	player.maxHull = nextMaxHull;
	player.maxShield = nextMaxShield;
	player.hull = Math.min(nextMaxHull, Math.max(1, Math.round(hullRatio * nextMaxHull)));
	player.shield = Math.min(nextMaxShield, Math.round(shieldRatio * nextMaxShield));
	player.swapCooldown = 3.5;
	player.invulnTimer = Math.max(player.invulnTimer, 0.35);

	ev.shipSwapped = true;
	spawnShockwave(pools, player.x, player.y, 70, spec.accent, 0.3, 3.5);
	spawnBurst(pools, rng, player.x, player.y, spec.accent, 14, 170);
	spawnFloatingText(pools, player.x, player.y - 28, spec.name.toUpperCase(), spec.accent);
	return true;
}

/** Handles swap across equipped hangar bays (or legacy 3-ship cycle when un-economied). */
export function resolveLoadoutSwap(state: RunEconomyState, delta: number): FleetShipId {
	const list: readonly FleetShipId[] = state.loadout.length > 0 ? state.loadout : ['mk1_viper'];
	const idx = list.indexOf(state.activeFleetShip);
	const step = delta >= 0 ? 1 : -1;
	return list[(idx + step + list.length) % list.length];
}

export interface RunInputEconomyHost {
	autoFire: boolean;
	readonly economy: RunEconomyState;
	readonly player: PlayerState;
	readonly pools: NebulaPools;
	readonly events: NebulaFrameEvents;
}

export function stepEconomyWithDamage(
	sim: {
		economy: RunEconomyState;
		player: PlayerState;
		pools: NebulaPools;
		events: NebulaFrameEvents;
	},
	stats: ComputedPlayerStats,
	dt: number,
	rng: () => number,
	bombPressed: boolean,
	ultimatePressed: boolean,
	onDamageEnemy: (enemy: EnemySlot, dmg: number, color: string) => void
): void {
	stepEconomyTimersAndInputs({
		state: sim.economy,
		player: sim.player,
		stats,
		dt,
		pools: sim.pools,
		rng,
		ev: sim.events,
		bombPressed,
		ultimatePressed,
		onDamageEnemy
	});
}

function handleRunShipSwap(
	sim: RunInputEconomyHost,
	input: NebulaInputFrame,
	rng: () => number
): void {
	if (input.swapBayIndex != null && input.swapBayIndex >= 0) {
		swapFleetBay(sim.economy, sim.player, input.swapBayIndex, sim.pools, rng, sim.events);
		return;
	}
	if (input.swapShip) {
		if (sim.economy.loadout.length > 1) {
			const canonical = resolveCanonicalShipId(input.swapShip);
			let bay = sim.economy.loadout.indexOf(canonical);
			if (bay < 0) {
				bay = sim.economy.loadout.findIndex(
					(id) =>
						fleetShipToLegacyClass(id) === input.swapShip && id !== sim.economy.activeFleetShip
				);
			}
			if (bay >= 0) swapFleetBay(sim.economy, sim.player, bay, sim.pools, rng, sim.events);
		} else {
			swapPlayerFighter(sim.player, input.swapShip, sim.pools, rng, sim.events);
		}
		return;
	}
	if (input.cycleShipDelta !== 0) {
		if (sim.economy.loadout.length > 1) {
			const next = resolveLoadoutSwap(sim.economy, input.cycleShipDelta);
			const bay = sim.economy.loadout.indexOf(next);
			if (bay >= 0) swapFleetBay(sim.economy, sim.player, bay, sim.pools, rng, sim.events);
		} else {
			swapPlayerFighter(
				sim.player,
				resolveCycleShip(sim.player.shipId, input.cycleShipDelta),
				sim.pools,
				rng,
				sim.events
			);
		}
	}
}

export function stepRunInputsAndEconomy(
	sim: RunInputEconomyHost,
	input: NebulaInputFrame,
	stats: ComputedPlayerStats,
	dt: number,
	rng: () => number,
	hurtHandler?: (enemy: EnemySlot, dmg: number, color: string) => void
): void {
	if (input.autoFireTogglePressed) sim.autoFire = !sim.autoFire;
	handleRunShipSwap(sim, input, rng);
	const hurt =
		hurtHandler ??
		((e: EnemySlot, d: number, c: string) => markEnemyDamaged(e, d, c, sim.pools, rng, sim.events));
	if (input.dashPressed)
		triggerPhaseDash(sim.player, input, stats, sim.pools, rng, sim.events, hurt);
	if (input.empPressed) triggerEmpNova(sim.player, stats, sim.pools, rng, sim.events, hurt);
	stepEconomyWithDamage(
		sim,
		stats,
		dt,
		rng,
		input.bombPressed === true,
		input.ultimatePressed === true,
		hurt
	);
}
