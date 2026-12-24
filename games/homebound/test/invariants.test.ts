import { describe, expect, test } from "bun:test";

import { CAPACITY, GUN, MISSION, SIM_HZ } from "../src/content/tunables";
import { createCommand } from "../src/sim/commands";
import {
	ALL_M1_FLAGS,
	M1_DEFAULT_FLAGS,
	MODE,
	RANGE_DEFAULT_FLAGS,
} from "../src/sim/config";
import { clearEvents } from "../src/sim/events";
import { step } from "../src/sim/step";
import { BULLET_LIFE_TICKS } from "../src/sim/systems/ballistics";
import { AZ_LIMIT, EL_MAX, EL_MIN } from "../src/sim/systems/mount";
import {
	createWorld,
	MIS_OUTCOME,
	MOUNT_AZ,
	MOUNT_EL,
	OUTCOME,
	STAT,
	type World,
	type WorldConfig,
} from "../src/sim/world";
import {
	type AimBotConfig,
	AVERAGE_BOT,
	createAimBot,
	EXPERT_BOT,
	SHARP_BOT,
	SPRAY_BOT,
} from "./bots/aim-bot";

function finite(values: ArrayLike<number>, n = values.length): boolean {
	for (let i = 0; i < n; i++) {
		if (!Number.isFinite(values[i])) return false;
	}
	return true;
}

function checkInvariants(w: World, prevExposure: number): string | null {
	const b = w.bullets;
	const f = w.fighters;
	if (b.count > CAPACITY.bullets) return "bullet capacity";
	if (!finite(w.mount) || !finite(w.guns.heat)) return "mount/heat NaN";
	if (Math.abs(w.mount[MOUNT_AZ]!) > AZ_LIMIT) return "azimuth limit";
	if (w.mount[MOUNT_EL]! < EL_MIN || w.mount[MOUNT_EL]! > EL_MAX)
		return "elevation limit";
	for (const field of [b.px, b.py, b.pz, b.vx, b.vy, b.vz]) {
		if (!finite(field, b.count)) return "bullet NaN";
	}
	for (let i = 0; i < b.count; i++) {
		if (b.age[i]! > BULLET_LIFE_TICKS) return "bullet age";
	}
	for (const field of [f.px, f.py, f.pz, f.fx, f.ux, f.nerve, f.hermite]) {
		if (!finite(field)) return "fighter NaN";
	}
	for (const h of w.guns.heat) {
		if (h < 0 || h > 1) return "heat range";
	}
	for (const belt of w.guns.belt) {
		if (belt > GUN.beltCapacity) return "belt capacity";
	}
	const exp = w.gunner.exposure[0]!;
	if (!Number.isFinite(exp) || exp < prevExposure) return "exposure monotonic";
	const blend = w.gunner.viewBlend[0]!;
	if (!Number.isFinite(blend) || blend < 0 || blend > 1) return "viewBlend";
	if (w.incidents.count[0]! > CAPACITY.incidents) return "incident capacity";
	return null;
}

function play(
	seed: number,
	cfg: AimBotConfig,
	seconds: number,
	worldConfig: WorldConfig = { mode: MODE.range, flags: RANGE_DEFAULT_FLAGS },
): World {
	const w = createWorld(seed, worldConfig);
	const cmd = createCommand();
	const bot = createAimBot(cfg);
	let prevExp = 0;
	for (let t = 0; t < seconds * SIM_HZ; t++) {
		if (w.mode === MODE.mission && w.mission[MIS_OUTCOME] !== OUTCOME.active) {
			break;
		}
		bot.decide(w, cmd);
		step(w, cmd);
		clearEvents(w.events);
		const broken = checkInvariants(w, prevExp);
		if (broken) throw new Error(`tick ${w.tick}: ${broken}`);
		prevExp = w.gunner.exposure[0]!;
	}
	return w;
}

describe("sim invariants under bot play", () => {
	test("a disciplined, leading gunner scores kills and deterrence", () => {
		const w = play(5, SHARP_BOT, 180);
		expect(w.stats[STAT.kills]).toBeGreaterThanOrEqual(2);
		expect(w.stats[STAT.aborted] + w.stats[STAT.damaged]).toBeGreaterThan(0);
		expect(w.guns.barrel[0]).toBe(0);
	});

	test("a sprayer burns ammo and hits far less often", () => {
		const sharp = play(6, SHARP_BOT, 180);
		const spray = play(6, SPRAY_BOT, 180);
		const rate = (w: World) =>
			w.stats[STAT.hits]! / Math.max(1, w.stats[STAT.shots]!);
		expect(spray.stats[STAT.shots]).toBeGreaterThan(sharp.stats[STAT.shots]!);
		expect(rate(spray)).toBeLessThan(rate(sharp) / 2);
	});

	test("mission runs uphold all invariants under M1 default and all-flags configs", () => {
		const totalSec = MISSION.phaseSeconds.reduce((a, b) => a + b, 0) + 2;
		const def = play(11, EXPERT_BOT, totalSec, {
			mode: MODE.mission,
			flags: M1_DEFAULT_FLAGS,
		});
		expect(def.mission[MIS_OUTCOME]).toBe(OUTCOME.victory);
		expect(def.stats[STAT.kills]).toBeGreaterThanOrEqual(2);

		const allOn = play(
			12,
			{
				...AVERAGE_BOT,
				fireRange: 680,
				burstUpdates: 260,
				restUpdates: 2,
				heatCeiling: 1.01,
				seed: 712,
			},
			totalSec,
			{ mode: MODE.mission, flags: ALL_M1_FLAGS },
		);
		expect(allOn.mission[MIS_OUTCOME]).not.toBe(OUTCOME.active);
	});
});
