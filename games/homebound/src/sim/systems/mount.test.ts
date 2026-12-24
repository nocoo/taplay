import { describe, expect, test } from "bun:test";

import { DEG, DT, MIL, MOUNT } from "../../content/tunables";
import { createCommand } from "../commands";
import { readEvent } from "../events";
import { createWorld, MOUNT_AZ, MOUNT_AZ_VEL, MOUNT_EL } from "../world";
import { AZ_LIMIT, EL_MAX, EL_MIN, kickMount, updateMount } from "./mount";

describe("gun mount", () => {
	test("follows the target with a critically damped spring", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		cmd.aimDx = 50_000;
		updateMount(w, cmd);
		cmd.aimDx = 0;
		let overshoot = 0;
		let settledAt = -1;
		for (let t = 1; t < 120; t++) {
			updateMount(w, cmd);
			const az = w.mount[MOUNT_AZ];
			overshoot = Math.max(overshoot, az - 0.05);
			if (settledAt < 0 && az > 0.05 * 0.95) settledAt = t * DT;
		}
		expect(overshoot).toBeLessThan(1e-6);
		expect(settledAt).toBeGreaterThan(4 * MOUNT.tau);
		expect(settledAt).toBeLessThan(6 * MOUNT.tau);
	});

	test("never exceeds the maximum traverse rate", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		cmd.aimDx = 400_000;
		let maxRate = 0;
		for (let t = 0; t < 60; t++) {
			updateMount(w, cmd);
			cmd.aimDx = 0;
			maxRate = Math.max(maxRate, Math.abs(w.mount[MOUNT_AZ_VEL]));
		}
		expect(maxRate).toBeCloseTo(MOUNT.maxRateDeg * DEG, 9);
	});

	test("stays inside the field of fire and reports each stop once", () => {
		const w = createWorld(1);
		const cmd = createCommand();
		for (let t = 0; t < 240; t++) {
			cmd.aimDx = t % 3 === 0 ? 40_000 : 0;
			cmd.aimDy = t % 3 === 0 ? -40_000 : 0;
			updateMount(w, cmd);
			w.tick++;
			expect(Math.abs(w.mount[MOUNT_AZ])).toBeLessThanOrEqual(AZ_LIMIT);
			expect(w.mount[MOUNT_EL]).toBeGreaterThanOrEqual(EL_MIN);
		}
		expect(w.events.count).toBe(2);
		expect(readEvent(w.events, 0)).toMatchObject({
			kind: "TraverseLimit",
			axis: 1,
			side: -1,
		});
		expect(readEvent(w.events, 1)).toMatchObject({
			kind: "TraverseLimit",
			axis: 0,
			side: 1,
		});
		expect(w.mount[MOUNT_AZ]).toBeCloseTo(AZ_LIMIT, 6);
		cmd.aimDx = -10_000;
		cmd.aimDy = 0;
		updateMount(w, cmd);
		cmd.aimDx = 10_000;
		updateMount(w, cmd);
		expect(w.events.count).toBe(3);
	});

	test("recoil kicks elevation and respects the upper stop", () => {
		const w = createWorld(1);
		kickMount(w, 0.3 * MIL);
		expect(w.mount[MOUNT_EL]).toBeCloseTo(0.3 * MIL, 12);
		kickMount(w, 10);
		expect(w.mount[MOUNT_EL]).toBe(EL_MAX);
	});
});
