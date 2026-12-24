import { describe, expect, test } from "bun:test";

import { FIGHTER_TYPE } from "../../content/fighters";
import { PATTERN } from "../../content/patterns";
import { ENEMY_FIRE, MIL, SIM_HZ } from "../../content/tunables";
import { FLAG, MODE } from "../config";
import { clearEvents, readEvent } from "../events";
import {
	AI,
	createWorld,
	MIS_OUTCOME,
	OUTCOME,
	WOUND,
	type World,
} from "../world";
import { updateEnemyFire } from "./enemy-fire";
import { spawnFighter } from "./fighters-ai";

function placeAttacker(
	w: World,
	x: number,
	y: number,
	z: number,
	pattern: number = PATTERN.a1,
	type: number = FIGHTER_TYPE.bf109,
): number {
	const i = spawnFighter(w, type, pattern, 1);
	const f = w.fighters;
	const r = Math.hypot(x, y, z);
	f.px[i] = x;
	f.py[i] = y;
	f.pz[i] = z;
	f.fx[i] = -x / r;
	f.fy[i] = -y / r;
	f.fz[i] = -z / r;
	f.state[i] = AI.run;
	return i;
}

describe("enemy fire, exposure, wounds and incidents", () => {
	test("accumulates exposure per design formula, triggers wounds and KIA, and logs incidents", () => {
		const w = createWorld(1, { mode: MODE.mission, flags: FLAG.enemyFire });
		const i = placeAttacker(w, 0, 0, 300, PATTERN.a1, FIGHTER_TYPE.fw190);
		const events: string[] = [];
		const wounds: number[] = [];
		let prevExp = 0;
		for (let t = 0; t < SIM_HZ * 12; t++) {
			if (w.mission[MIS_OUTCOME] !== OUTCOME.active) break;
			updateEnemyFire(w);
			expect(w.gunner.exposure[0]!).toBeGreaterThanOrEqual(prevExp);
			prevExp = w.gunner.exposure[0]!;
			for (let n = 0; n < w.events.count; n++) {
				const e = readEvent(w.events, n);
				events.push(e.kind);
				if (e.kind === "GunnerWounded") wounds.push(e.wound);
			}
			clearEvents(w.events);
			w.tick++;
		}
		expect(wounds).toEqual([WOUND.light, WOUND.heavy, WOUND.kia]);
		expect(w.gunner.wound[0]).toBe(WOUND.kia);
		expect(w.mission[MIS_OUTCOME]).toBe(OUTCOME.kia);
		expect(w.gunner.cracks[0]).toBeGreaterThanOrEqual(6);
		expect(events).toContain("EnemyFiring");
		expect(events).toContain("NearMiss");
		expect(events).toContain("TailHit");
		expect(w.incidents.count[0]).toBe(1);
		expect(w.incidents.fighterType[0]).toBe(FIGHTER_TYPE.fw190);
		expect(w.incidents.pattern[0]).toBe(PATTERN.a1);
		expect(w.incidents.clock[0]).toBe(6);
		expect(w.incidents.minRange[0]).toBeCloseTo(300, 6);
		expect(w.incidents.woundAfter[0]).toBe(WOUND.kia);
		expect(w.fighters.firing[i]).toBe(1);
	});

	test("light wound applies deterministic 1 mil aim sway", () => {
		const w = createWorld(1, { mode: MODE.mission, flags: FLAG.enemyFire });
		updateEnemyFire(w);
		expect(w.gunner.swayAz[0]).toBe(0);
		expect(w.gunner.swayEl[0]).toBe(0);
		w.gunner.wound[0] = WOUND.light;
		let maxAz = 0;
		let maxEl = 0;
		for (let t = 0; t < SIM_HZ * 3; t++) {
			w.tick = t;
			updateEnemyFire(w);
			maxAz = Math.max(maxAz, Math.abs(w.gunner.swayAz[0]!));
			maxEl = Math.max(maxEl, Math.abs(w.gunner.swayEl[0]!));
		}
		expect(maxAz).toBeGreaterThan(0.5 * MIL);
		expect(maxAz).toBeLessThanOrEqual(ENEMY_FIRE.woundJitterMil * MIL + 1e-12);
		expect(maxEl).toBeLessThanOrEqual(ENEMY_FIRE.woundJitterMil * MIL + 1e-12);
	});

	test("when enemyFire flag is off in mission, fighters fire and track exposure without wounding", () => {
		const w = createWorld(1, { mode: MODE.mission, flags: 0 });
		placeAttacker(w, 0, 0, 280);
		const kinds = new Set<string>();
		for (let t = 0; t < SIM_HZ * 12; t++) {
			updateEnemyFire(w);
			for (let n = 0; n < w.events.count; n++) {
				kinds.add(readEvent(w.events, n).kind);
			}
			clearEvents(w.events);
			w.tick++;
		}
		expect(kinds.has("EnemyFiring")).toBe(true);
		expect(kinds.has("NearMiss")).toBe(true);
		expect(kinds.has("TailHit")).toBe(false);
		expect(kinds.has("GunnerWounded")).toBe(false);
		expect(w.gunner.exposure[0]).toBeGreaterThan(3);
		expect(w.gunner.wound[0]).toBe(WOUND.none);
		expect(w.mission[MIS_OUTCOME]).toBe(OUTCOME.active);
	});

	test("range mode with enemyFire off produces no enemy fire", () => {
		const w = createWorld(1, { mode: MODE.range, flags: FLAG.barrelBurn });
		placeAttacker(w, 0, 0, 250);
		for (let t = 0; t < SIM_HZ * 3; t++) {
			updateEnemyFire(w);
			w.tick++;
		}
		expect(w.events.count).toBe(0);
		expect(w.gunner.exposure[0]).toBe(0);
	});

	test("out-of-cone or breaking fighters stop firing and flush their incident", () => {
		const w = createWorld(1, { mode: MODE.mission, flags: FLAG.enemyFire });
		const i = placeAttacker(w, 0, 0, 320);
		w.gunner.viewBlend[0] = 1;
		for (let t = 0; t < SIM_HZ * 2; t++) {
			updateEnemyFire(w);
			clearEvents(w.events);
			w.tick++;
		}
		w.fighters.state[i] = AI.break;
		updateEnemyFire(w);
		expect(w.fighters.firing[i]).toBe(0);
		expect(w.incidents.count[0]).toBe(1);
		expect(w.incidents.inCockpit[0]).toBe(1);
		expect(w.incidents.unopposedTicks[0]).toBe(SIM_HZ * 2);
	});

	test("does not fire outside range or beyond 5 degree nose cone", () => {
		const w = createWorld(1, { mode: MODE.mission, flags: FLAG.enemyFire });
		const i = placeAttacker(w, 0, 0, 500);
		updateEnemyFire(w);
		expect(w.fighters.firing[i]).toBe(0);
		w.fighters.pz[i] = 300;
		w.fighters.fx[i] = 1;
		w.fighters.fz[i] = 0;
		updateEnemyFire(w);
		expect(w.fighters.firing[i]).toBe(0);
	});
});
