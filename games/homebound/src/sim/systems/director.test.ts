import { describe, expect, test } from "bun:test";

import { DIRECTOR, SIM_HZ } from "../../content/tunables";
import {
	AI,
	createWorld,
	DIR_PHASE,
	DIR_WAVE,
	PHASE_BREATHER,
	STAT,
} from "../world";
import { countThreats, updateDirector, waveSize } from "./director";
import { updateFighters } from "./fighters-ai";

describe("infinite-wave director", () => {
	test("wave size grows every two waves up to the threat cap", () => {
		expect(waveSize(1, 0.9)).toBe(1);
		expect(waveSize(1, 0.1)).toBe(2);
		expect(waveSize(3, 0.9)).toBe(2);
		expect(waveSize(5, 0.9)).toBe(3);
		expect(waveSize(40, 0.1)).toBe(DIRECTOR.maxThreats);
	});

	test("opens with a breather, then keeps sending capped waves forever", () => {
		const w = createWorld(21);
		let firstSpawn = -1;
		let breathers = 0;
		let breathersWithTraffic = 0;
		let wasBreather = true;
		for (let t = 0; t < SIM_HZ * 600; t++) {
			updateDirector(w);
			updateFighters(w);
			if (firstSpawn < 0 && w.stats[STAT.spawned] > 0) firstSpawn = t;
			expect(countThreats(w)).toBeLessThanOrEqual(DIRECTOR.maxThreats);
			const breather = w.director[DIR_PHASE] === PHASE_BREATHER;
			if (breather && !wasBreather) {
				breathers++;
				if (w.fighters.alive.some((alive) => alive === 1))
					breathersWithTraffic++;
			}
			wasBreather = breather;
		}
		expect(firstSpawn).toBe(DIRECTOR.firstBreatherSeconds * SIM_HZ - 1);
		expect(w.director[DIR_WAVE]).toBeGreaterThan(10);
		expect(breathers).toBeGreaterThan(9);
		expect(breathersWithTraffic).toBe(0);
		expect(w.stats[STAT.spawned]).toBeGreaterThan(w.director[DIR_WAVE]!);
	});

	test("threat count ignores leaving and destroyed fighters", () => {
		const w = createWorld(1);
		w.fighters.alive.fill(1, 0, 3);
		w.fighters.state[0] = AI.run;
		w.fighters.state[1] = AI.leave;
		w.fighters.state[2] = AI.destroyed;
		expect(countThreats(w)).toBe(1);
	});
});
