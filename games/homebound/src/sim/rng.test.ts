import { describe, expect, test } from "bun:test";

import {
	createRngState,
	nextFloat,
	nextRange,
	nextU32,
	RNG,
	seedRng,
} from "./rng";

function seeded(seed: number): Uint32Array {
	const state = createRngState();
	seedRng(state, seed);
	return state;
}

describe("sfc32 streams", () => {
	test("same seed yields the same sequence", () => {
		const a = seeded(42);
		const b = seeded(42);
		for (let i = 0; i < 100; i++) {
			expect(nextU32(a, RNG.ai)).toBe(nextU32(b, RNG.ai));
		}
	});

	test("different seeds diverge", () => {
		const a = seeded(1);
		const b = seeded(2);
		expect(nextU32(a, RNG.director)).not.toBe(nextU32(b, RNG.director));
	});

	test("streams are independent of each other's consumption", () => {
		const a = seeded(7);
		const b = seeded(7);
		for (let i = 0; i < 50; i++) nextU32(b, RNG.ai);
		for (let i = 0; i < 50; i++) {
			expect(nextU32(a, RNG.director)).toBe(nextU32(b, RNG.director));
		}
	});

	test("streams differ from each other under one seed", () => {
		const state = seeded(9);
		const first = [RNG.director, RNG.ai, RNG.damage, RNG.jam, RNG.crew].map(
			(stream) => nextU32(state, stream),
		);
		expect(new Set(first).size).toBe(first.length);
	});

	test("floats are uniform in [0, 1) and ranges respect bounds", () => {
		const state = seeded(123);
		let sum = 0;
		for (let i = 0; i < 10000; i++) {
			const f = nextFloat(state, RNG.crew);
			expect(f >= 0 && f < 1).toBe(true);
			sum += f;
		}
		expect(Math.abs(sum / 10000 - 0.5)).toBeLessThan(0.02);
		for (let i = 0; i < 100; i++) {
			const r = nextRange(state, RNG.jam, 0.6, 1.4);
			expect(r >= 0.6 && r < 1.4).toBe(true);
		}
	});
});
