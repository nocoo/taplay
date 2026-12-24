import { describe, expect, test } from "bun:test";

import { DT, GUN, SIM_HZ } from "../../content/tunables";
import { createWorld, type World } from "../world";
import {
	BULLET_LIFE_TICKS,
	integrateBullets,
	removeBullet,
	spawnBullet,
} from "./ballistics";

function timeToRange(range: number): number {
	const w = createWorld(1);
	spawnBullet(w, 0, false, 0, 0, 0, 0, 0, GUN.muzzleVelocity, 0);
	for (let tick = 1; tick <= BULLET_LIFE_TICKS; tick++) {
		integrateBullets(w);
		const z = w.bullets.pz[0];
		if (z >= range) {
			const prev = w.bullets.qz[0];
			return (tick - 1 + (range - prev) / (z - prev)) * DT;
		}
	}
	return Number.POSITIVE_INFINITY;
}

function fill(w: World, n: number): void {
	for (let i = 0; i < n; i++) {
		spawnBullet(w, i % 2, i % 5 === 0, i, 0, 0, 0, 0, 870, 0);
	}
}

describe("ballistics", () => {
	test("time of flight matches the design table within 5%", () => {
		expect(timeToRange(300)).toBeGreaterThan(0.4 * 0.95);
		expect(timeToRange(300)).toBeLessThan(0.4 * 1.05);
		expect(timeToRange(600)).toBeGreaterThan(0.85 * 0.95);
		expect(timeToRange(600)).toBeLessThan(0.85 * 1.05);
	});

	test("gravity pulls rounds down and drag slows them", () => {
		const w = createWorld(1);
		spawnBullet(w, 0, true, 0, 0, 0, 0, 0, GUN.muzzleVelocity, 0);
		for (let t = 0; t < SIM_HZ / 2; t++) integrateBullets(w);
		expect(w.bullets.py[0]).toBeLessThan(-1);
		expect(w.bullets.vz[0]).toBeLessThan(GUN.muzzleVelocity * 0.8);
	});

	test("spawn advances by the sub-tick lead and keeps the muzzle as the previous point", () => {
		const w = createWorld(1);
		spawnBullet(w, 1, true, 1, 2, 3, 0, 0, 800, 0.005);
		expect(w.bullets.qz[0]).toBe(3);
		expect(w.bullets.pz[0]).toBeCloseTo(7, 9);
		expect(w.bullets.tracer[0]).toBe(1);
		expect(w.bullets.gun[0]).toBe(1);
	});

	test("rounds expire after their lifetime or beyond max range", () => {
		const w = createWorld(1);
		spawnBullet(w, 0, false, 0, 0, 0, 0, 0, 100, 0);
		spawnBullet(w, 0, false, 0, 0, 1499, 0, 0, 870, 0);
		integrateBullets(w);
		expect(w.bullets.count).toBe(1);
		for (let t = 0; t < BULLET_LIFE_TICKS; t++) integrateBullets(w);
		expect(w.bullets.count).toBe(0);
	});

	test("capacity is fixed and removal swaps the last round in", () => {
		const w = createWorld(1);
		fill(w, w.bullets.px.length + 3);
		expect(w.bullets.count).toBe(w.bullets.px.length);
		const lastX = w.bullets.qx[w.bullets.count - 1];
		removeBullet(w.bullets, 0);
		expect(w.bullets.qx[0]).toBe(lastX);
		removeBullet(w.bullets, w.bullets.count - 1);
		expect(w.bullets.count).toBe(w.bullets.px.length - 2);
	});
});
