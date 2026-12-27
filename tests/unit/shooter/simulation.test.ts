import { describe, expect, it } from 'vitest';
import { ShooterSimulation } from '#lib/games/shooter/game/engine.js';
import { findAutoFireTarget } from '#lib/games/shooter/game/player-step.js';
import { createInitialPlayerSnapshot, createShooterPools } from '#lib/games/shooter/game/pools.js';
import type { ShooterArenaDef, ShooterInputFrame } from '#lib/games/shooter/game/types.js';
import { WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import { FIXED_DT } from '#lib/platform/loop.js';

function emptyInput(overrides: Partial<ShooterInputFrame> = {}): ShooterInputFrame {
	return {
		moveX: 0,
		moveY: 0,
		aimX: 800,
		aimY: 400,
		firing: false,
		firePressed: false,
		reloadPressed: false,
		dodgePressed: false,
		grenadePressed: false,
		switchWeapon: null,
		cycleWeaponDelta: 0,
		...overrides
	};
}

describe('Shooter 60 Hz deterministic simulation', () => {
	it('keeps rendered cover in sync with arena selection and direct restarts', () => {
		const sim = new ShooterSimulation();
		for (const id of ['foundry', 'reactor', 'courtyard', 'warehouse'] as const) {
			sim.selectArena(id);
			expect(sim.getSnapshot().arena.id).toBe(id);
			sim.startRun('warehouse', 42);
			expect(sim.getSnapshot().arena.id).toBe('warehouse');
			sim.startRun(id, 42);
			expect(sim.getSnapshot().arena.id).toBe(id);
		}
	});

	it('produces identical state snapshots across fixed-step runs with identical seed and inputs', () => {
		const simA = new ShooterSimulation('warehouse');
		const simB = new ShooterSimulation('warehouse');
		simA.startRun('warehouse', 1337);
		simB.startRun('warehouse', 1337);

		for (let i = 0; i < 120; i++) {
			const input = emptyInput({
				moveX: i % 40 < 20 ? 1 : -1,
				moveY: 0.3,
				aimX: 900,
				aimY: 250 + (i % 60),
				firing: i % 15 === 0,
				firePressed: i % 15 === 0,
				dodgePressed: i === 25,
				switchWeapon: i === 50 ? 'smg' : null
			});
			simA.stepFixed(FIXED_DT, input);
			simB.stepFixed(FIXED_DT, input);
		}

		expect(simA.getSummary()).toEqual(simB.getSummary());
		expect(simA.getSnapshot().player).toEqual(simB.getSnapshot().player);
	});

	it('tracks the reload arc against elapsed fixed steps', () => {
		const sim = new ShooterSimulation();
		sim.startRun();
		sim.stepFixed(FIXED_DT, emptyInput({ firePressed: true, firing: true }));
		for (let tick = 1; tick <= 12; tick++) {
			sim.stepFixed(FIXED_DT, emptyInput({ reloadPressed: tick === 1 }));
			expect(sim.getSnapshot().player.reloadProgress).toBeCloseTo(
				(tick * FIXED_DT) / WEAPON_SPECS.pistol.reloadDurationSec
			);
		}
	});

	it('triggers dry click and reloads empty magazine cleanly', () => {
		const sim = new ShooterSimulation('warehouse');
		sim.setFireMode('manual');
		sim.startRun('warehouse', 42);

		// Drain SMG (30 rounds) while kiting & targeting active enemies so player survives
		let shots = 0;
		for (let tick = 0; tick < 400 && shots < WEAPON_SPECS.smg.magSize; tick++) {
			const snap = sim.getSnapshot();
			const target = snap.enemies.find((e) => e.active);
			const ev = sim.stepFixed(
				FIXED_DT,
				emptyInput({
					switchWeapon: 'smg',
					moveX: tick % 80 < 40 ? 1 : -1,
					moveY: 0.4,
					aimX: target ? target.x : 600,
					aimY: target ? target.y : 120,
					firing: true,
					firePressed: tick === 0
				})
			);
			if (ev.firedWeapon === 'smg') shots += 1;
		}
		expect(shots).toBe(WEAPON_SPECS.smg.magSize);
		expect(sim.getSummary().mag).toBe(0);
		expect(sim.getPhase()).toBe('playing');

		// Pressing fire on empty emits dry click and begins auto-reload
		const dryTick = sim.stepFixed(FIXED_DT, emptyInput({ firePressed: true, firing: false }));
		expect(dryTick.dryClicked).toBe(true);
		expect(dryTick.reloaded).toBe(true);
		expect(sim.getSummary().reloading).toBe(true);

		// Finish reload (1.15s = ~69 ticks) while dodge-kiting
		for (let t = 0; t < 80; t++) {
			sim.stepFixed(FIXED_DT, emptyInput({ moveX: -0.8, moveY: -0.6 }));
		}
		expect(sim.getSummary().reloading).toBe(false);
		expect(sim.getSummary().mag).toBe(WEAPON_SPECS.smg.magSize);
	});

	it('detonates barrels with hitscan railgun beams and clears wave 1 cleanly', () => {
		const sim = new ShooterSimulation('warehouse');
		sim.startRun('warehouse', 99);

		// Aim directly at top barrel at (600, 152) from spawn (600, 400)
		sim.stepFixed(FIXED_DT, emptyInput({ switchWeapon: 'railgun', aimX: 600, aimY: 152 }));
		const fireEv = sim.stepFixed(
			FIXED_DT,
			emptyInput({ aimX: 600, aimY: 152, firePressed: true, firing: true })
		);
		expect(fireEv.firedWeapon).toBe('railgun');
		expect(fireEv.barrelExploded).toBe(true);

		// Verify dodge roll grants i-frames and enters cooldown
		const rollEv = sim.stepFixed(FIXED_DT, emptyInput({ dodgePressed: true, moveX: 1 }));
		expect(rollEv.dodged).toBe(true);
		expect(sim.getSnapshot().player.invulnerable).toBe(true);
		expect(sim.getSnapshot().player.rolling).toBe(true);

		// Kite and target closest enemy until Wave 1 clears
		let waveCleared = false;
		let sawKillBurst = false;
		for (let t = 0; t < 2_400 && !waveCleared; t++) {
			const snap = sim.getSnapshot();
			let nearest = null;
			let bestDist = Infinity;
			for (const e of snap.enemies) {
				if (!e.active) continue;
				const d = Math.hypot(e.x - snap.player.x, e.y - snap.player.y);
				if (d < bestDist) {
					bestDist = d;
					nearest = e;
				}
			}
			const usePistol =
				snap.summary.activeWeapon === 'smg' && snap.summary.mag === 0 && snap.summary.reserve === 0;
			const ev = sim.stepFixed(
				FIXED_DT,
				emptyInput({
					switchWeapon: usePistol
						? 'pistol'
						: snap.summary.activeWeapon === 'railgun'
							? 'smg'
							: null,
					moveX: Math.cos(t * 0.045),
					moveY: Math.sin(t * 0.045),
					dodgePressed: t % 95 === 0,
					aimX: nearest ? nearest.x : 600,
					aimY: nearest ? nearest.y : 400,
					firing: Boolean(nearest),
					firePressed: t % 12 === 0
				})
			);
			if (ev.killBurstCount > 0) sawKillBurst = true;
			if (ev.waveCleared) waveCleared = true;
		}
		expect(waveCleared).toBe(true);
		expect(sawKillBurst).toBe(true);
		expect(sim.getSummary().wavesCleared).toBe(1);
		expect(sim.getSummary().kills).toBeGreaterThanOrEqual(4);
		expect(sim.getSummary().score).toBeGreaterThan(400);
		const draft = sim.getSummary().perks;
		expect(new Set(draft.choices).size).toBe(3);
		const before = sim.getSummary().activeWeapon;
		const time = sim.getSummary().elapsedMs;
		sim.stepFixed(FIXED_DT, emptyInput({ switchWeapon: 'shotgun' }));
		expect(sim.getSummary().elapsedMs).toBe(time);
		sim.setPaused(true);
		expect(sim.choosePerk(0)).toBe(false);
		sim.setPaused(false);
		expect(sim.choosePerk(3)).toBe(false);
		const slot = draft.choices.findIndex((id) => id !== 'heal');
		expect(sim.choosePerk(slot)).toBe(true);
		expect(sim.choosePerk(slot)).toBe(false);
		expect(draft.levels[draft.choices[slot]]).toBe(1);
		expect(sim.getSummary().wave).toBe(2);
		expect(sim.getSummary().activeWeapon).toBe(before);
		sim.startRun();
		expect(Object.values(draft.levels).every((level) => level === 0)).toBe(true);
	});

	it('auto-aims and fires at closest LOS enemy in auto mode, supports manual override, and stays idle in manual mode', () => {
		const autoSim = new ShooterSimulation('warehouse');
		expect(autoSim.getFireMode()).toBe('auto');
		expect(autoSim.getSummary().fireMode).toBe('auto');
		autoSim.startRun('warehouse', 42, 'smg');

		// Enemies spend 0.9s (54 ticks) spawning; auto-fire must not shoot portals
		for (let t = 0; t < 20; t++) {
			autoSim.stepFixed(FIXED_DT, emptyInput());
		}
		expect(autoSim.getSummary().shotsFired).toBe(0);

		// Once enemies finish spawning and enter LOS, movement alone auto-fires
		let autoFired = false;
		for (let t = 0; t < 300 && !autoFired; t++) {
			const ev = autoSim.stepFixed(
				FIXED_DT,
				emptyInput({ moveX: Math.cos(t * 0.06), moveY: Math.sin(t * 0.06) })
			);
			if (ev.firedWeapon === 'smg') autoFired = true;
		}
		expect(autoFired).toBe(true);
		expect(autoSim.getSummary().shotsFired).toBeGreaterThan(0);

		// Manual click inside auto mode overrides aim (detonates top barrel directly)
		const overrideSim = new ShooterSimulation('warehouse');
		overrideSim.startRun('warehouse', 99, 'railgun');
		const barrelEv = overrideSim.stepFixed(
			FIXED_DT,
			emptyInput({ aimX: 600, aimY: 152, firePressed: true, firing: true })
		);
		expect(barrelEv.firedWeapon).toBe('railgun');
		expect(barrelEv.barrelExploded).toBe(true);

		// Manual mode never auto-fires without player fire input
		const manualSim = new ShooterSimulation('warehouse');
		manualSim.setFireMode('manual');
		manualSim.startRun('warehouse', 42, 'smg');
		for (let t = 0; t < 300; t++) {
			manualSim.stepFixed(
				FIXED_DT,
				emptyInput({ moveX: Math.cos(t * 0.06), moveY: Math.sin(t * 0.06) })
			);
		}
		expect(manualSim.getSummary().shotsFired).toBe(0);
	});

	it('findAutoFireTarget skips spawning enemies, ignores cover-blocked foes, and picks closest LOS target', () => {
		const arena: ShooterArenaDef = {
			id: 'warehouse',
			name: 'Test',
			tagline: '',
			width: 1200,
			height: 800,
			playerSpawn: { x: 600, y: 400 },
			covers: [{ x: 680, y: 360, w: 40, h: 80 }],
			barrels: [],
			enemySpawns: [],
			parMedals: { bronze: 1, silver: 2, gold: 3 }
		};
		const player = createInitialPlayerSnapshot(arena);
		player.activeWeapon = 'smg';
		const pools = createShooterPools();
		const out = { x: 0, y: 0 };

		// Enemy behind cover -> ignored
		pools.enemies[0].active = true;
		pools.enemies[0].spawnTimer = 0;
		pools.enemies[0].x = 760;
		pools.enemies[0].y = 400;
		expect(findAutoFireTarget(player, arena, pools, out)).toBe(false);

		// Spawning enemy in clear LOS -> ignored
		pools.enemies[1].active = true;
		pools.enemies[1].spawnTimer = 0.5;
		pools.enemies[1].x = 500;
		pools.enemies[1].y = 400;
		expect(findAutoFireTarget(player, arena, pools, out)).toBe(false);

		// Two live LOS enemies -> picks closer one
		pools.enemies[1].spawnTimer = 0;
		pools.enemies[2].active = true;
		pools.enemies[2].spawnTimer = 0;
		pools.enemies[2].x = 560;
		pools.enemies[2].y = 420;
		expect(findAutoFireTarget(player, arena, pools, out)).toBe(true);
		expect(out).toEqual({ x: 560, y: 420 });
	});

	it('equips the chosen menu weapon before and upon starting a run', () => {
		const sim = new ShooterSimulation('warehouse');
		sim.selectWeapon('shotgun');
		expect(sim.getSnapshot().player.activeWeapon).toBe('shotgun');
		sim.startRun('foundry', 77, 'railgun');
		expect(sim.getSummary().arenaId).toBe('foundry');
		expect(sim.getSummary().activeWeapon).toBe('railgun');
		expect(sim.getSummary().mag).toBe(WEAPON_SPECS.railgun.magSize);
	});
});
