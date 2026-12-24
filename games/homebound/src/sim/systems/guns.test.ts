import { describe, expect, test } from "bun:test";

import { DT, GUN, MIL, SIM_HZ } from "../../content/tunables";
import { createCommand } from "../commands";
import { clearEvents, EV, readEvent } from "../events";
import { step } from "../step";
import { createWorld, MOUNT_EL, STAT } from "../world";
import { heatStage, spreadMil, updateGuns } from "./guns";

function timeToHeat(target: number): number {
	const w = createWorld(1);
	const cmd = createCommand();
	cmd.fire = true;
	for (let t = 1; t < SIM_HZ * 12; t++) {
		updateGuns(w, cmd);
		clearEvents(w.events);
		w.bullets.count = 0;
		if (w.guns.heat[0] >= target) return t * DT;
	}
	return Number.POSITIVE_INFINITY;
}

describe("twin AN/M2 guns", () => {
	test("heat curve reaches the design thresholds on time", () => {
		expect(timeToHeat(0.6)).toBeCloseTo(4.3, 0);
		expect(timeToHeat(0.7)).toBeCloseTo(5.2, 0);
		expect(timeToHeat(0.85)).toBeCloseTo(7, 0);
		expect(timeToHeat(1)).toBeCloseTo(9.2, 0);
		expect(Math.abs(timeToHeat(0.6) - 4.26)).toBeLessThan(0.05);
		expect(Math.abs(timeToHeat(1) - 9.16)).toBeLessThan(0.05);
	});

	test("cools from 0.9 to 0.3 in about 9 seconds", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		w.guns.heat[0] = 0.9;
		let t = 0;
		while (w.guns.heat[0] > 0.3) {
			updateGuns(w, cmd);
			t += DT;
		}
		expect(Math.abs(t - 9.16)).toBeLessThan(0.1);
	});

	test("fires 800 rpm per gun, half a round out of phase, 1:5 tracers", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		cmd.fire = true;
		const shotTicks: number[][] = [[], []];
		for (let t = 0; t < SIM_HZ; t++) {
			step(w, cmd);
			for (let n = 0; n < w.events.count; n++) {
				const e = readEvent(w.events, n);
				if (e.kind === "ShotFired") shotTicks[e.gun]?.push(e.tick);
			}
			clearEvents(w.events);
		}
		const [left = [], right = []] = shotTicks;
		expect(left.length).toBe(14);
		expect(right.length).toBe(13);
		expect(left[1]! - left[0]!).toBe(9);
		expect(right[0]! - left[0]!).toBeGreaterThanOrEqual(4);
		expect(right[0]! - left[0]!).toBeLessThanOrEqual(5);
		expect(w.stats[STAT.shots]).toBe(27);
		expect(w.stats[STAT.tracers]).toBe(6);
	});

	test("rate drops 10% above 0.7 heat", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		cmd.fire = true;
		w.guns.heat[0] = 0.75;
		w.guns.heat[1] = 0.75;
		for (let t = 0; t < SIM_HZ; t++) {
			step(w, cmd);
			clearEvents(w.events);
		}
		expect(w.stats[STAT.shots]).toBe(24);
	});

	test("trigger taps cannot beat the cyclic rate", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		for (let t = 0; t < SIM_HZ; t++) {
			cmd.fire = t % 2 === 0;
			step(w, cmd);
			clearEvents(w.events);
		}
		expect(w.stats[STAT.shots]).toBeLessThanOrEqual(27);
	});

	test("emits heat stage transitions and burns the barrel at full heat", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		cmd.fire = true;
		const stages: number[] = [];
		for (let t = 0; t < SIM_HZ * 10; t++) {
			updateGuns(w, cmd);
			for (let n = 0; n < w.events.count; n++) {
				const e = readEvent(w.events, n);
				if (e.kind === "GunHeatStage" && e.gun === 0) stages.push(e.stage);
			}
			clearEvents(w.events);
			w.bullets.count = 0;
		}
		expect(stages).toEqual([1, 2, 3]);
		expect(w.guns.barrel[0]).toBe(1);
		cmd.fire = false;
		for (let t = 0; t < SIM_HZ * 20; t++) updateGuns(w, cmd);
		expect(w.guns.stage[0]).toBe(0);
		expect(w.guns.barrel[0]).toBe(1);
		expect(w.events.kind[w.events.count - 1]).toBe(EV.GunHeatStage);
	});

	test("caps heat at 1 without burning barrel when barrelBurn flag is off", () => {
		const w = createWorld(1, { flags: 0 });
		const cmd = createCommand();
		cmd.fire = true;
		for (let t = 0; t < SIM_HZ * 11; t++) {
			updateGuns(w, cmd);
			clearEvents(w.events);
			w.bullets.count = 0;
		}
		expect(w.guns.heat[0]).toBe(1);
		expect(w.guns.barrel[0]).toBe(0);
	});

	test("spread grows with heat and barrel damage", () => {
		expect(spreadMil(0, false)).toBe(GUN.spreadBaseMil);
		expect(spreadMil(0.6, false)).toBe(GUN.spreadBaseMil);
		expect(spreadMil(0.8, false)).toBeCloseTo(5.25, 9);
		expect(spreadMil(1, false)).toBeCloseTo(GUN.spreadMaxMil, 9);
		expect(spreadMil(1, true)).toBeCloseTo(11, 9);
		expect(heatStage(0.59)).toBe(0);
		expect(heatStage(0.65)).toBe(1);
		expect(heatStage(0.8)).toBe(2);
		expect(heatStage(0.9)).toBe(3);
	});

	test("rounds leave inside the spread cone and kick the mount", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		cmd.fire = true;
		updateGuns(w, cmd);
		expect(w.mount[MOUNT_EL]).toBeCloseTo(GUN.recoilMil * MIL, 12);
		for (let t = 0; t < SIM_HZ * 2; t++) {
			w.mount[MOUNT_EL] = 0;
			updateGuns(w, cmd);
			clearEvents(w.events);
		}
		const b = w.bullets;
		expect(b.count).toBeGreaterThan(40);
		let maxOff = 0;
		let minOff = 1;
		for (let i = 1; i < b.count; i++) {
			const off = Math.acos(
				b.vz[i]! / Math.hypot(b.vx[i]!, b.vy[i]!, b.vz[i]!),
			);
			maxOff = Math.max(maxOff, off);
			minOff = Math.min(minOff, off);
		}
		expect(maxOff).toBeLessThanOrEqual(GUN.spreadBaseMil * MIL * 1.0001);
		expect(maxOff).toBeGreaterThan(GUN.spreadBaseMil * MIL * 0.8);
		expect(minOff).toBeLessThan(GUN.spreadBaseMil * MIL * 0.3);
	});
});
