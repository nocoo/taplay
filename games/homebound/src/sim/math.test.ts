import { describe, expect, test } from "bun:test";

import {
	bearingClock,
	detCos,
	detSin,
	elevationBand,
	mountBasis,
} from "./math";

describe("deterministic sim math", () => {
	test("detSin and detCos stay within 1e-15 of Math.sin/cos across quadrants and wide ranges", () => {
		let maxSin = 0;
		let maxCos = 0;
		for (let i = -2000; i <= 2000; i++) {
			const x = i * 0.017;
			const se = Math.abs(detSin(x) - Math.sin(x));
			const ce = Math.abs(detCos(x) - Math.cos(x));
			if (se > maxSin) maxSin = se;
			if (ce > maxCos) maxCos = ce;
		}
		for (const x of [
			-1e5,
			-6200,
			-Math.PI,
			-Math.PI / 2,
			Math.PI / 2,
			Math.PI,
			6200,
			1e5,
		]) {
			const se = Math.abs(detSin(x) - Math.sin(x));
			const ce = Math.abs(detCos(x) - Math.cos(x));
			if (se > maxSin) maxSin = se;
			if (ce > maxCos) maxCos = ce;
		}
		expect(maxSin).toBeLessThan(1e-15);
		expect(maxCos).toBeLessThan(1e-15);
		expect(Object.is(detSin(-0), -0)).toBe(true);
		expect(detSin(0)).toBe(0);
		expect(detCos(0)).toBe(1);
		expect(Number.isNaN(detSin(Number.NaN))).toBe(true);
		expect(Number.isNaN(detCos(Number.POSITIVE_INFINITY))).toBe(true);
	});

	test("mountBasis produces an orthonormal frame", () => {
		const out = new Float64Array(9);
		mountBasis(0.3, -0.2, out);
		const fwdLen = Math.hypot(out[0]!, out[1]!, out[2]!);
		const rightLen = Math.hypot(out[3]!, out[4]!, out[5]!);
		const upLen = Math.hypot(out[6]!, out[7]!, out[8]!);
		expect(Math.abs(fwdLen - 1)).toBeLessThan(1e-15);
		expect(Math.abs(rightLen - 1)).toBeLessThan(1e-15);
		expect(Math.abs(upLen - 1)).toBeLessThan(1e-15);
	});

	test("bearingClock and elevationBand map bearings to discrete bands", () => {
		expect(bearingClock(0, -100)).toBe(12);
		expect(bearingClock(-100, 0)).toBe(3);
		expect(bearingClock(0, 100)).toBe(6);
		expect(elevationBand(0, 50, 100)).toBe(1);
		expect(elevationBand(0, -50, 100)).toBe(-1);
		expect(elevationBand(0, 0, 100)).toBe(0);
	});
});
