import { describe, expect, test } from "bun:test";

import { FIGHTER_TYPE, FIGHTER_TYPES } from "../../content/fighters";
import { PATTERN, PATTERNS } from "../../content/patterns";
import { CAPACITY } from "../../content/tunables";
import { AI, createWorld, type World } from "../world";
import { spawnFighter, updateFighters } from "./fighters-ai";

function fly(w: World, slot: number, maxTicks: number) {
	const f = w.fighters;
	const states: number[] = [];
	let maxStep = 0;
	let minX = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	for (let t = 0; t < maxTicks && f.alive[slot] === 1; t++) {
		updateFighters(w);
		if (states.at(-1) !== f.state[slot]) states.push(f.state[slot]!);
		const step = Math.hypot(
			f.px[slot]! - f.qx[slot]!,
			f.py[slot]! - f.qy[slot]!,
			f.pz[slot]! - f.qz[slot]!,
		);
		maxStep = Math.max(maxStep, step);
		if (f.state[slot] === AI.run) {
			minX = Math.min(minX, f.px[slot]!);
			maxX = Math.max(maxX, f.px[slot]!);
		}
		const fwd = Math.hypot(f.fx[slot]!, f.fy[slot]!, f.fz[slot]!);
		const up = Math.hypot(f.ux[slot]!, f.uy[slot]!, f.uz[slot]!);
		const dot =
			f.fx[slot]! * f.ux[slot]! +
			f.fy[slot]! * f.uy[slot]! +
			f.fz[slot]! * f.uz[slot]!;
		expect(Math.abs(fwd - 1)).toBeLessThan(1e-9);
		expect(Math.abs(up - 1)).toBeLessThan(1e-9);
		expect(Math.abs(dot)).toBeLessThan(1e-9);
	}
	return { states, maxStep, minX, maxX };
}

describe("fighter AI", () => {
	test("patterns end with a break leg", () => {
		for (const pattern of PATTERNS) {
			expect(pattern.legs.at(-1)?.state).toBe("break");
		}
	});

	test("A1 runs the legs in order, then leaves and despawns", () => {
		const w = createWorld(11);
		const slot = spawnFighter(w, 0, 0, 1);
		expect(slot).toBe(0);
		expect(w.fighters.pz[0]).toBeGreaterThan(1100);
		const { states, maxStep } = fly(w, slot, 120 * 120);
		expect(states.slice(0, 4)).toEqual([
			AI.approach,
			AI.setup,
			AI.run,
			AI.break,
		]);
		expect(states).toContain(AI.leave);
		expect(w.fighters.alive[0]).toBe(0);
		expect(maxStep).toBeLessThan(2);
	});

	test("A5 crosses the tail cone during its run", () => {
		const w = createWorld(12);
		const slot = spawnFighter(w, 0, 1, -1);
		const { minX, maxX } = fly(w, slot, 120 * 120);
		expect(minX).toBeLessThan(-250);
		expect(maxX).toBeGreaterThan(250);
	});

	test("a high-nerve fighter may reattack after its break", () => {
		let reattacks = 0;
		for (let seed = 1; seed <= 20; seed++) {
			const w = createWorld(seed);
			const slot = spawnFighter(w, 0, seed % 2, 1);
			if (fly(w, slot, 120 * 200).states.includes(AI.reattack)) reattacks++;
		}
		expect(reattacks).toBeGreaterThan(2);
		expect(reattacks).toBeLessThan(18);
	});

	test("spawning fails once every slot is taken", () => {
		const w = createWorld(1);
		for (let i = 0; i < CAPACITY.fighters; i++) {
			expect(spawnFighter(w, 0, i % 2, 1)).toBe(i);
		}
		expect(spawnFighter(w, 0, 0, 1)).toBe(-1);
		expect(new Set(w.fighters.uid).size).toBe(CAPACITY.fighters);
	});

	test("Fw 190 and patterns A2, A3, A4, A6 fly valid trajectories", () => {
		expect(FIGHTER_TYPES[FIGHTER_TYPE.fw190]!.durability).toBe(1.4);
		const runs = new Map<
			number,
			{ startY: number; startZ: number; states: number[]; maxStep: number }
		>();
		for (const p of [PATTERN.a2, PATTERN.a3, PATTERN.a4, PATTERN.a6]) {
			const w = createWorld(30 + p);
			const slot = spawnFighter(w, FIGHTER_TYPE.fw190, p, 1);
			const startY = w.fighters.py[slot]!;
			const startZ = w.fighters.pz[slot]!;
			const { states, maxStep } = fly(w, slot, 120 * 120);
			expect(states).toContain(AI.break);
			expect(states).toContain(AI.leave);
			expect(w.fighters.alive[slot]).toBe(0);
			expect(maxStep).toBeLessThan(2.5);
			runs.set(p, { startY, startZ, states, maxStep });
		}
		expect(runs.get(PATTERN.a2)!.startY).toBeGreaterThan(400);
		expect(runs.get(PATTERN.a3)!.startY).toBeLessThan(-350);
		expect(runs.get(PATTERN.a4)!.startZ).toBeLessThan(120);
		expect(runs.get(PATTERN.a4)!.states).not.toContain(AI.reattack);
		expect(runs.get(PATTERN.a6)!.states).not.toContain(AI.reattack);
	});
});
