import { describe, expect, test } from "bun:test";

import { COCKPIT, GUN, SIM_HZ } from "../../content/tunables";
import { createCommand } from "../commands";
import { ALL_M1_FLAGS, FLAG, M1_DEFAULT_FLAGS, MODE } from "../config";
import { clearEvents, readEvent } from "../events";
import { step } from "../step";
import {
	createWorld,
	JAM,
	MOUNT_AZ_TARGET,
	RELOAD,
	STAT,
	WOUND,
} from "../world";

describe("ammo, jams and cockpit tasks", () => {
	test("cockpit and rng.jam are completely inactive when ammo and jams flags are off", () => {
		const w = createWorld(7, { mode: MODE.mission, flags: M1_DEFAULT_FLAGS });
		const rngJamBefore = w.rng.slice(12, 16);
		const cmd = createCommand();
		cmd.lookDown = true;
		for (let t = 0; t < SIM_HZ; t++) {
			step(w, cmd);
			clearEvents(w.events);
		}
		expect(w.gunner.viewBlend[0]).toBe(0);
		expect(w.rng.slice(12, 16)).toEqual(rngJamBefore);
		expect(w.guns.belt[0]).toBe(GUN.beltCapacity);
	});

	test("ammo flag counts belts, emits BeltLow/BeltEmpty, and reloads via 4-step sequence with preserved progress", () => {
		const w = createWorld(8, { mode: MODE.range, flags: FLAG.ammo });
		const cmd = createCommand();
		w.guns.belt[0] = 52;
		w.guns.belt[1] = 200;
		cmd.fire = true;
		const kinds: string[] = [];
		for (let t = 0; t < SIM_HZ * 5; t++) {
			step(w, cmd);
			for (let n = 0; n < w.events.count; n++) {
				const e = readEvent(w.events, n);
				if (e.kind === "BeltLow" || e.kind === "BeltEmpty") kinds.push(e.kind);
			}
			clearEvents(w.events);
		}
		expect(w.guns.belt[0]).toBe(0);
		expect(w.guns.belt[1]).toBeLessThan(200);
		expect(kinds).toEqual(["BeltLow", "BeltEmpty"]);

		// Look down (0.25 s) -> open cover + partial feed -> look up -> resume feed -> close -> chamber
		cmd.fire = false;
		cmd.lookDown = true;
		for (
			let t = 0;
			t < Math.round(COCKPIT.transitionSeconds * SIM_HZ) + 2;
			t++
		) {
			step(w, cmd);
			clearEvents(w.events);
		}
		expect(w.gunner.viewBlend[0]).toBe(1);

		cmd.actionR = true;
		for (let t = 0; t < SIM_HZ; t++) {
			step(w, cmd);
			clearEvents(w.events);
		}
		expect(w.guns.coverOpen[0]).toBe(1);
		expect(w.guns.reloadStep[0]).toBe(RELOAD.feeding);
		const savedProgress = w.guns.reloadProgress[0]!;
		expect(savedProgress).toBeGreaterThan(0.35);

		// Look up briefly: reload progress must be preserved
		cmd.actionR = false;
		cmd.lookDown = false;
		for (let t = 0; t < SIM_HZ; t++) {
			step(w, cmd);
			clearEvents(w.events);
		}
		expect(w.gunner.viewBlend[0]).toBe(0);
		expect(w.guns.reloadProgress[0]).toBeCloseTo(savedProgress, 9);

		// Return to cockpit and finish feeding
		cmd.lookDown = true;
		for (let t = 0; t < SIM_HZ * 3; t++) {
			cmd.actionR =
				w.gunner.viewBlend[0] === 1 && w.guns.reloadStep[0] === RELOAD.feeding;
			step(w, cmd);
			clearEvents(w.events);
			if (w.guns.reloadStep[0] === RELOAD.needsClose) break;
		}
		expect(w.guns.reloadStep[0]).toBe(RELOAD.needsClose);
		expect(w.guns.belt[0]).toBe(GUN.spareCanRounds);
		expect(w.gunner.spareCans[0]).toBe(GUN.spareCans - 1);

		// Release R, then tap R to close cover
		cmd.actionR = false;
		step(w, cmd);
		cmd.actionR = true;
		step(w, cmd);
		cmd.actionR = false;
		expect(w.guns.coverOpen[0]).toBe(0);
		expect(w.guns.reloadStep[0]).toBe(RELOAD.needsCharge);

		// Hold Q to chamber (0.5 s)
		cmd.chargeLeft = true;
		for (let t = 0; t < SIM_HZ; t++) {
			step(w, cmd);
			clearEvents(w.events);
			if (w.guns.reloadStep[0] === RELOAD.none) break;
		}
		expect(w.guns.reloadStep[0]).toBe(RELOAD.none);
		expect(w.stats[STAT.reloads]).toBe(1);
	});

	test("jams stress triggers feed and ruptured jams; releasing mid-clear resets jam progress; heavy wound slows clearing 1.5x", () => {
		const w = createWorld(15, { mode: MODE.range, flags: ALL_M1_FLAGS });
		const cmd = createCommand();
		cmd.fire = true;
		let jammed = 0;
		for (let t = 0; t < SIM_HZ * 10; t++) {
			step(w, cmd);
			for (let n = 0; n < w.events.count; n++) {
				if (readEvent(w.events, n).kind === "GunJammed") jammed++;
			}
			clearEvents(w.events);
			if (w.guns.jam[0] !== JAM.none) break;
		}
		expect(jammed).toBeGreaterThanOrEqual(1);
		expect(w.guns.jam[0]).toBe(JAM.feed);

		// Look down and partially clear, then release -> progress resets to 0
		cmd.fire = false;
		cmd.lookDown = true;
		for (let t = 0; t < 40; t++) step(w, cmd);
		cmd.chargeLeft = true;
		for (let t = 0; t < 45; t++) step(w, cmd);
		expect(w.guns.jamProgress[0]).toBeGreaterThan(0.3);
		cmd.chargeLeft = false;
		step(w, cmd);
		expect(w.guns.jamProgress[0]).toBe(0);

		// Clear completely with heavy wound (takes ~1.2 s = 144 ticks instead of 96 ticks)
		w.gunner.wound[0] = WOUND.heavy;
		cmd.chargeLeft = true;
		let ticks = 0;
		while (w.guns.jam[0] !== JAM.none && ticks < 200) {
			step(w, cmd);
			ticks++;
		}
		expect(w.guns.jam[0]).toBe(JAM.none);
		expect(ticks).toBeGreaterThan(130);
		expect(w.stats[STAT.jamsCleared]).toBe(1);

		// Ruptured case requires open cover (R) -> hold handle (1.2 s) -> close cover (R)
		w.guns.barrel[1] = 1;
		w.guns.jam[1] = JAM.ruptured;
		cmd.chargeLeft = false;
		cmd.chargeRight = true;
		for (let t = 0; t < 30; t++) step(w, cmd);
		expect(w.guns.jam[1]).toBe(JAM.ruptured);
		expect(w.guns.jamProgress[1]).toBe(0);

		cmd.actionR = true;
		step(w, cmd);
		cmd.actionR = false;
		expect(w.guns.coverOpen[1]).toBe(1);
		w.gunner.wound[0] = WOUND.none;
		for (
			let t = 0;
			t < Math.round(COCKPIT.clearRupturedSeconds * SIM_HZ) + 5;
			t++
		) {
			step(w, cmd);
		}
		expect(w.guns.jam[1]).toBe(JAM.none);
		expect(w.guns.coverOpen[1]).toBe(1);

		cmd.chargeRight = false;
		cmd.actionR = true;
		step(w, cmd);
		cmd.actionR = false;
		expect(w.guns.coverOpen[1]).toBe(0);
	});

	test("cockpit drifts mount target via rng.ai and buffers fire input across look-up", () => {
		const w = createWorld(22, { mode: MODE.range, flags: FLAG.jams });
		const cmd = createCommand();
		cmd.lookDown = true;
		for (let t = 0; t < SIM_HZ * 2; t++) step(w, cmd);
		expect(Math.abs(w.mount[MOUNT_AZ_TARGET]!)).toBeGreaterThan(0);

		// Release lookDown and tap fire 3 ticks before reaching sky view
		cmd.lookDown = false;
		for (let t = 0; t < 27; t++) step(w, cmd);
		cmd.fire = true;
		step(w, cmd);
		cmd.fire = false;
		for (let t = 0; t < 6; t++) step(w, cmd);
		expect(w.gunner.viewBlend[0]).toBe(0);
		expect(w.stats[STAT.shots]).toBeGreaterThan(0);
	});
});
