import { describe, expect, test } from "bun:test";

import { FIGHTER_TYPE } from "../../content/fighters";
import {
	DIRECTOR,
	MISSION,
	MISSION_PHASE,
	SIM_HZ,
} from "../../content/tunables";
import { MODE } from "../config";
import { clearEvents, readEvent } from "../events";
import {
	AI,
	createWorld,
	DIR_PHASE,
	DIR_WAVE,
	MIS_END_TICK,
	MIS_OUTCOME,
	MIS_PHASE,
	OUTCOME,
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

describe("mission director (5-phase arc)", () => {
	test("progresses through all 5 phases, spawns Bf 109 and Fw 190 across patterns, and completes", () => {
		const w = createWorld(42, { mode: MODE.mission });
		const phases: number[] = [w.mission[MIS_PHASE]!];
		const types = new Set<number>();
		const patterns = new Set<number>();
		let climbSpawns = 0;
		let bombSpawns = 0;
		let rtbSpawns = 0;
		const totalSeconds = MISSION.phaseSeconds.reduce((a, b) => a + b, 0);
		for (let t = 0; t < SIM_HZ * (totalSeconds + 2); t++) {
			if (w.mission[MIS_OUTCOME] !== OUTCOME.active) break;
			const before = w.stats[STAT.spawned]!;
			updateDirector(w);
			updateFighters(w);
			const spawned = w.stats[STAT.spawned]! - before;
			const p = w.mission[MIS_PHASE]!;
			if (p === MISSION_PHASE.climb) climbSpawns += spawned;
			if (p === MISSION_PHASE.bombRun) bombSpawns += spawned;
			if (p === MISSION_PHASE.rtb) rtbSpawns += spawned;
			for (let i = 0; i < w.fighters.alive.length; i++) {
				if (w.fighters.alive[i] === 1) {
					types.add(w.fighters.type[i]!);
					patterns.add(w.fighters.pattern[i]!);
				}
			}
			for (let n = 0; n < w.events.count; n++) {
				const e = readEvent(w.events, n);
				if (e.kind === "PhaseChanged") phases.push(e.phase);
			}
			clearEvents(w.events);
			w.tick++;
		}
		expect(phases).toEqual([
			MISSION_PHASE.climb,
			MISSION_PHASE.ingress,
			MISSION_PHASE.bombRun,
			MISSION_PHASE.egress,
			MISSION_PHASE.rtb,
		]);
		expect(w.mission[MIS_OUTCOME]).toBe(OUTCOME.victory);
		expect(w.mission[MIS_END_TICK]).toBe(totalSeconds * SIM_HZ - 1);
		expect(climbSpawns).toBe(0);
		expect(bombSpawns).toBe(0);
		expect(rtbSpawns).toBe(0);
		expect(w.stats[STAT.spawned]).toBeGreaterThanOrEqual(8);
		expect(types.has(FIGHTER_TYPE.bf109)).toBe(true);
		expect(types.has(FIGHTER_TYPE.fw190)).toBe(true);
		expect(patterns.size).toBeGreaterThanOrEqual(3);

		// Across multiple seeds, mission director draws at least 5 of the 6 patterns
		for (const seed of [43, 44, 45]) {
			const w2 = createWorld(seed, { mode: MODE.mission });
			for (let t = 0; t < SIM_HZ * (totalSeconds + 2); t++) {
				if (w2.mission[MIS_OUTCOME] !== OUTCOME.active) break;
				updateDirector(w2);
				updateFighters(w2);
				for (let i = 0; i < w2.fighters.alive.length; i++) {
					if (w2.fighters.alive[i] === 1) patterns.add(w2.fighters.pattern[i]!);
				}
				clearEvents(w2.events);
				w2.tick++;
			}
		}
		expect(patterns.size).toBeGreaterThanOrEqual(5);
	});
});
