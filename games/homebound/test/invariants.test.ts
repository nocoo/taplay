import { describe, expect, test } from "bun:test";

import { CAPACITY } from "../src/content/tunables";
import { createCommand } from "../src/sim/commands";
import { clearEvents } from "../src/sim/events";
import { step } from "../src/sim/step";
import { BULLET_LIFE_TICKS } from "../src/sim/systems/ballistics";
import { AZ_LIMIT, EL_MAX, EL_MIN } from "../src/sim/systems/mount";
import {
	createWorld,
	MOUNT_AZ,
	MOUNT_EL,
	STAT,
	type World,
} from "../src/sim/world";
import {
	type AimBotConfig,
	createAimBot,
	SHARP_BOT,
	SPRAY_BOT,
} from "./bots/aim-bot";

function finite(values: ArrayLike<number>, n = values.length): boolean {
	for (let i = 0; i < n; i++) {
		if (!Number.isFinite(values[i])) return false;
	}
	return true;
}

function checkInvariants(w: World): string | null {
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
	return null;
}

function play(seed: number, cfg: AimBotConfig, seconds: number): World {
	const w = createWorld(seed);
	const cmd = createCommand();
	const bot = createAimBot(cfg);
	for (let t = 0; t < seconds * 120; t++) {
		bot.decide(w, cmd);
		step(w, cmd);
		clearEvents(w.events);
		const broken = checkInvariants(w);
		if (broken) throw new Error(`tick ${w.tick}: ${broken}`);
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
		expect(spray.stats[STAT.shots]).toBeGreaterThan(
			sharp.stats[STAT.shots]! * 2,
		);
		expect(rate(spray)).toBeLessThan(rate(sharp) / 2);
	});
});
