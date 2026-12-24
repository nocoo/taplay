import { describe, expect, test } from "bun:test";

import {
	createFrameClock,
	frameAlpha,
	MAX_STEPS_PER_FRAME,
	planSteps,
	resetFrameClock,
	STEP_MS,
} from "./clock";

function simulate(refreshHz: number, seconds: number): number {
	const clock = createFrameClock(0);
	const frameMs = 1000 / refreshHz;
	let steps = 0;
	for (let f = 1; f <= refreshHz * seconds; f++) {
		steps += planSteps(clock, f * frameMs);
		expect(frameAlpha(clock)).toBeGreaterThanOrEqual(0);
		expect(frameAlpha(clock)).toBeLessThan(1);
	}
	return steps;
}

describe("fixed-step frame clock", () => {
	test("sim rate is independent of refresh rate", () => {
		for (const hz of [60, 120, 144]) {
			expect(Math.abs(simulate(hz, 10) - 1200)).toBeLessThanOrEqual(1);
		}
	});

	test("caps catch-up at five steps and drops the backlog", () => {
		const clock = createFrameClock(0);
		expect(planSteps(clock, 101)).toBe(MAX_STEPS_PER_FRAME);
		expect(clock.acc).toBeCloseTo(1, 9);
		expect(planSteps(clock, 101 + STEP_MS)).toBe(1);
		expect(planSteps(clock, 5000)).toBe(MAX_STEPS_PER_FRAME);
	});

	test("ignores clock regressions and resets on resume", () => {
		const clock = createFrameClock(100);
		expect(planSteps(clock, 50)).toBe(0);
		resetFrameClock(clock, 5000);
		expect(planSteps(clock, 5000 + STEP_MS * 2.5)).toBe(2);
		expect(frameAlpha(clock)).toBeCloseTo(0.5, 9);
	});
});
