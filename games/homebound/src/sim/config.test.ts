import { describe, expect, test } from "bun:test";

import {
	ALL_M1_FLAGS,
	cockpitEnabled,
	defaultFlagsForMode,
	FLAG,
	formatFlags,
	hasFlag,
	M1_DEFAULT_FLAGS,
	MODE,
	RANGE_DEFAULT_FLAGS,
	sanitizeFlags,
} from "./config";
import {
	applySimTuning,
	createTuning,
	defaultSimTuning,
	TUNE,
	tuningToObject,
} from "./tuning";

describe("sim config, flags and tuning serialization", () => {
	test("defaults match M0 range and M1 mission contracts", () => {
		expect(defaultFlagsForMode(MODE.range)).toBe(RANGE_DEFAULT_FLAGS);
		expect(defaultFlagsForMode(MODE.mission)).toBe(M1_DEFAULT_FLAGS);
		expect(hasFlag(M1_DEFAULT_FLAGS, FLAG.enemyFire)).toBe(true);
		expect(hasFlag(M1_DEFAULT_FLAGS, FLAG.barrelBurn)).toBe(true);
		expect(hasFlag(M1_DEFAULT_FLAGS, FLAG.ammo)).toBe(false);
		expect(hasFlag(M1_DEFAULT_FLAGS, FLAG.jams)).toBe(false);
	});

	test("cockpit is enabled iff ammo or jams is active", () => {
		expect(cockpitEnabled(0)).toBe(false);
		expect(cockpitEnabled(M1_DEFAULT_FLAGS)).toBe(false);
		expect(cockpitEnabled(FLAG.ammo)).toBe(true);
		expect(cockpitEnabled(FLAG.jams)).toBe(true);
		expect(cockpitEnabled(ALL_M1_FLAGS)).toBe(true);
	});

	test("sanitizes unknown bits and formats active flags", () => {
		expect(sanitizeFlags(0xffff)).toBe(ALL_M1_FLAGS);
		expect(formatFlags(0)).toBe("NONE");
		expect(formatFlags(M1_DEFAULT_FLAGS)).toBe("FIRE BURN");
		expect(formatFlags(ALL_M1_FLAGS)).toBe("FIRE BURN AMMO JAMS");
	});

	test("round-trips tuning objects and typed arrays", () => {
		const defaults = defaultSimTuning();
		const target = createTuning();
		applySimTuning(target, { hitboxScale: 1.5, heatRise: 0.22 });
		expect(target[TUNE.hitboxScale]).toBe(1.5);
		expect(target[TUNE.heatRise]).toBe(0.22);
		expect(target[TUNE.spreadBaseMil]).toBe(defaults.spreadBaseMil);
		expect(tuningToObject(target).hitboxScale).toBe(1.5);
		const copy = createTuning();
		applySimTuning(copy, target);
		expect(tuningToObject(copy)).toEqual(tuningToObject(target));
	});
});
