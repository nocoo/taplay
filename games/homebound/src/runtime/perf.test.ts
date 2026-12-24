import { describe, expect, test } from "bun:test";

import { createPerfWindow, percentile, pushSample } from "./perf";

describe("perf window", () => {
	test("reports percentiles over a rolling window", () => {
		const w = createPerfWindow(100);
		expect(percentile(w, 0.5)).toBe(0);
		for (let i = 1; i <= 150; i++) pushSample(w, i);
		expect(w.count).toBe(100);
		expect(percentile(w, 0)).toBe(51);
		expect(percentile(w, 0.95)).toBe(146);
		expect(percentile(w, 1)).toBe(150);
	});
});
