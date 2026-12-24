import { describe, expect, test } from "bun:test";

import { createTuning, TUNE } from "../sim/tuning";
import {
	applyTuningToSim,
	clearDebugTuning,
	DEFAULT_DEBUG_TUNING,
	loadDebugTuning,
	sanitizeTuning,
	saveDebugTuning,
	type StorageLike,
	TUNING_STORAGE_KEY,
} from "./tuning";

function memoryStorage(): StorageLike {
	const map = new Map<string, string>();
	return {
		getItem: (k) => map.get(k) ?? null,
		setItem: (k, v) => {
			map.set(k, v);
		},
		removeItem: (k) => {
			map.delete(k);
		},
	};
}

describe("debug tuning persistence", () => {
	test("clamps out-of-range values and ignores invalid fields", () => {
		const cleaned = sanitizeTuning({
			hitboxScale: 99,
			patternSpeedScale: -3,
			nearMissRadius: "bad",
			recoilMil: Number.NaN,
			sensitivityUrad: 1200,
		});
		expect(cleaned.hitboxScale).toBe(2.5);
		expect(cleaned.patternSpeedScale).toBe(0.4);
		expect(cleaned.nearMissRadius).toBe(DEFAULT_DEBUG_TUNING.nearMissRadius);
		expect(cleaned.recoilMil).toBe(DEFAULT_DEBUG_TUNING.recoilMil);
		expect(cleaned.sensitivityUrad).toBe(1200);
	});

	test("round-trips through storage and clears back to defaults", () => {
		const storage = memoryStorage();
		expect(loadDebugTuning(storage)).toEqual(DEFAULT_DEBUG_TUNING);
		const custom = {
			...DEFAULT_DEBUG_TUNING,
			hitboxScale: 1.5,
			sensitivityUrad: 1100,
		};
		saveDebugTuning(storage, custom);
		expect(loadDebugTuning(storage)).toEqual(custom);
		clearDebugTuning(storage);
		expect(loadDebugTuning(storage)).toEqual(DEFAULT_DEBUG_TUNING);
	});

	test("handles corrupt JSON and unavailable storage gracefully", () => {
		const storage = memoryStorage();
		storage.setItem(TUNING_STORAGE_KEY, "{not-json");
		expect(loadDebugTuning(storage)).toEqual(DEFAULT_DEBUG_TUNING);
		expect(loadDebugTuning(null)).toEqual(DEFAULT_DEBUG_TUNING);
	});

	test("applies sim fields into the world tuning array", () => {
		const sim = createTuning();
		applyTuningToSim(sim, {
			...DEFAULT_DEBUG_TUNING,
			hitboxScale: 1.4,
			patternSpeedScale: 0.75,
			mountTauMs: 40,
		});
		expect(sim[TUNE.hitboxScale]).toBe(1.4);
		expect(sim[TUNE.patternSpeedScale]).toBe(0.75);
		expect(sim[TUNE.mountTauMs]).toBe(40);
	});
});
