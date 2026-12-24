import { describe, expect, test } from "bun:test";

import { ZONE } from "../../content/fighters";
import { NERVE } from "../../content/tunables";
import { clearEvents, readEvent } from "../events";
import { AI, createWorld, STAT, type World } from "../world";
import { spawnBullet } from "./ballistics";
import { resolveHits } from "./damage";
import { spawnFighter } from "./fighters-ai";

const Z0 = 300;

function placeFighter(w: World): number {
	const i = spawnFighter(w, 0, 0, 1);
	const f = w.fighters;
	f.px[i] = 0;
	f.py[i] = 0;
	f.pz[i] = Z0;
	f.qx[i] = 0;
	f.qy[i] = 0;
	f.qz[i] = Z0;
	f.fx[i] = 0;
	f.fy[i] = 0;
	f.fz[i] = -1;
	f.ux[i] = 0;
	f.uy[i] = 1;
	f.uz[i] = 0;
	f.state[i] = AI.run;
	return i;
}

function shoot(w: World, x: number, y: number, tracer = false): string[] {
	spawnBullet(w, 0, tracer, x, y, Z0 - 10, 0, 0, 2400, 1 / 120);
	resolveHits(w);
	const kinds: string[] = [];
	for (let n = 0; n < w.events.count; n++) {
		kinds.push(readEvent(w.events, n).kind);
	}
	clearEvents(w.events);
	return kinds;
}

describe("hits, damage zones and nerve", () => {
	test("three cockpit hits shoot a Bf 109 down", () => {
		const w = createWorld(1);
		const i = placeFighter(w);
		w.fighters.nerve[i] = 10;
		expect(shoot(w, 0, 1.2)).toEqual(["BulletHit"]);
		expect(w.bullets.count).toBe(0);
		shoot(w, 0, 1.2);
		expect(shoot(w, 0, 1.2)).toEqual(["BulletHit", "FighterDestroyed"]);
		expect(w.fighters.state[i]).toBe(AI.destroyed);
		expect(w.stats[STAT.kills]).toBe(1);
		expect(shoot(w, 0, 1.2)).toEqual([]);
		expect(w.bullets.count).toBe(1);
	});

	test("tracers hit for 0.8, so a cockpit takes four", () => {
		const w = createWorld(1);
		const i = placeFighter(w);
		w.fighters.nerve[i] = 10;
		for (let k = 0; k < 3; k++) shoot(w, 0, 1.2, true);
		expect(w.fighters.state[i]).toBe(AI.run);
		shoot(w, 0, 1.2, true);
		expect(w.fighters.state[i]).toBe(AI.destroyed);
	});

	test("six engine hits leave it smoking and breaking away", () => {
		const w = createWorld(1);
		const i = placeFighter(w);
		w.fighters.nerve[i] = 10;
		const kinds: string[] = [];
		for (let k = 0; k < 6; k++) kinds.push(...shoot(w, 0, 0));
		expect(kinds.filter((k) => k === "BulletHit")).toHaveLength(6);
		expect(kinds.at(-1)).toBe("FighterDamaged");
		expect(w.fighters.smoking[i]).toBe(1);
		expect(w.fighters.state[i]).toBe(AI.break);
		expect(w.fighters.damage[i * 4 + ZONE.engine]).toBe(6);
	});

	test("ten wing-root hits or eighteen in total destroy it", () => {
		const w = createWorld(1);
		const i = placeFighter(w);
		w.fighters.nerve[i] = 100;
		for (let k = 0; k < 9; k++) shoot(w, -1.7, -0.2);
		expect(w.fighters.state[i]).toBe(AI.run);
		shoot(w, -1.7, -0.2);
		expect(w.fighters.state[i]).toBe(AI.destroyed);

		const v = createWorld(2);
		const j = placeFighter(v);
		v.fighters.nerve[j] = 100;
		for (let k = 0; k < 9; k++) shoot(v, -1.7, -0.2);
		for (let k = 0; k < 8; k++) shoot(v, 1.7, -0.2);
		expect(v.fighters.state[j]).toBe(AI.run);
		shoot(v, 1.7, -0.2);
		expect(v.fighters.state[j]).toBe(AI.destroyed);
	});

	test("near misses inside 16 m shake its nerve until it aborts", () => {
		const w = createWorld(1);
		const i = placeFighter(w);
		const needed =
			Math.floor((NERVE.start - NERVE.abortBelow) / NERVE.nearMiss) + 1;
		const kinds: string[] = [];
		for (let k = 0; k < needed; k++) kinds.push(...shoot(w, 12, 0));
		expect(kinds).toEqual(["FighterAborted"]);
		expect(w.fighters.state[i]).toBe(AI.break);
		expect(w.stats[STAT.nearMisses]).toBe(needed);
		expect(w.stats[STAT.aborted]).toBe(1);
		shoot(w, 40, 0);
		expect(w.stats[STAT.nearMisses]).toBe(needed);
	});

	test("one round counts as a near miss only once", () => {
		const w = createWorld(1);
		placeFighter(w);
		spawnBullet(w, 0, false, 12, 0, Z0 - 10, 0, 0, 2400, 1 / 120);
		resolveHits(w);
		w.bullets.qz[0] = w.bullets.pz[0]!;
		w.bullets.pz[0]! += 5;
		resolveHits(w);
		expect(w.stats[STAT.nearMisses]).toBe(1);
	});

	test("direct hits cost more nerve than near misses", () => {
		const w = createWorld(1);
		const i = placeFighter(w);
		shoot(w, -1.7, -0.2);
		expect(w.fighters.nerve[i]).toBeCloseTo(NERVE.start - NERVE.hit, 9);
	});

	test("the swept test catches a round that tunnels through in one tick", () => {
		const w = createWorld(1);
		placeFighter(w);
		spawnBullet(w, 0, false, 0, 0.9, Z0 - 40, 0, 0, 9600, 1 / 120);
		expect(w.bullets.pz[0]).toBeGreaterThan(Z0 + 30);
		resolveHits(w);
		expect(w.stats[STAT.hits]).toBe(1);
	});

	test("Fw 190 durability multiplies zone thresholds by 1.4 and counts killsFw190", () => {
		const w = createWorld(1);
		const i = spawnFighter(w, 1, 0, 1);
		const f = w.fighters;
		f.px[i] = 0;
		f.py[i] = 0;
		f.pz[i] = Z0;
		f.qx[i] = 0;
		f.qy[i] = 0;
		f.qz[i] = Z0;
		f.fx[i] = 0;
		f.fy[i] = 0;
		f.fz[i] = -1;
		f.ux[i] = 0;
		f.uy[i] = 1;
		f.uz[i] = 0;
		f.state[i] = AI.run;
		f.nerve[i] = 10;
		for (let k = 0; k < 4; k++) shoot(w, 0, 1.35);
		expect(w.fighters.state[i]).toBe(AI.run);
		shoot(w, 0, 1.35);
		expect(w.fighters.state[i]).toBe(AI.destroyed);
		expect(w.stats[STAT.killsFw190]).toBe(1);
		expect(w.stats[STAT.killsBf109]).toBe(0);
	});
});
