import { describe, expect, test } from "bun:test";

import { MISSION, SIM_HZ } from "../src/content/tunables";
import { createCommand } from "../src/sim/commands";
import { ALL_M1_FLAGS, M1_DEFAULT_FLAGS, MODE } from "../src/sim/config";
import { clearEvents } from "../src/sim/events";
import { step } from "../src/sim/step";
import { createWorld, MIS_OUTCOME, OUTCOME, STAT } from "../src/sim/world";
import {
	type AimBotConfig,
	AVERAGE_BOT,
	createAimBot,
	EXPERT_BOT,
	NOVICE_BOT,
} from "./bots/aim-bot";

const MAX_TICKS =
	(MISSION.phaseSeconds.reduce((a, b) => a + b, 0) + 5) * SIM_HZ;
const SEEDS = 200;

interface TierSummary {
	survival: number;
	kills: number;
	aborted: number;
	killToAbort: number;
	jams: number;
	jamsCleared: number;
	reloads: number;
	stuck: number;
}

function runBatch(
	cfg: AimBotConfig,
	flags: number,
	seeds: number,
): TierSummary {
	let survived = 0;
	let kills = 0;
	let aborted = 0;
	let jams = 0;
	let jamsCleared = 0;
	let reloads = 0;
	let stuck = 0;
	for (let s = 1; s <= seeds; s++) {
		const w = createWorld(s * 17 + 3, { mode: MODE.mission, flags });
		const cmd = createCommand();
		const bot = createAimBot({ ...cfg, seed: cfg.seed + s * 31 });
		for (let t = 0; t < MAX_TICKS; t++) {
			if (w.mission[MIS_OUTCOME] !== OUTCOME.active) break;
			bot.decide(w, cmd);
			step(w, cmd);
			clearEvents(w.events);
		}
		if (w.mission[MIS_OUTCOME] === OUTCOME.victory) survived++;
		else if (w.mission[MIS_OUTCOME] === OUTCOME.active) stuck++;
		kills += w.stats[STAT.kills]!;
		aborted += w.stats[STAT.aborted]!;
		jams += w.stats[STAT.jams]!;
		jamsCleared += w.stats[STAT.jamsCleared]!;
		reloads += w.stats[STAT.reloads]!;
	}
	return {
		survival: survived / seeds,
		kills: kills / seeds,
		aborted: aborted / seeds,
		killToAbort: aborted > 0 ? kills / aborted : Number.POSITIVE_INFINITY,
		jams: jams / seeds,
		jamsCleared: jamsCleared / seeds,
		reloads: reloads / seeds,
		stuck,
	};
}

describe("M1 bot playtest gates (playbook C4, design 4.12)", () => {
	test("novice bot meets 4.12 survival and kill bands under M1 default flags (200 seeds)", () => {
		const novice = runBatch(NOVICE_BOT, M1_DEFAULT_FLAGS, SEEDS);
		expect(novice.stuck).toBe(0);
		expect(novice.survival).toBeGreaterThanOrEqual(0.7);
		expect(novice.survival).toBeLessThanOrEqual(0.9);
		expect(novice.kills).toBeGreaterThanOrEqual(0);
		expect(novice.kills).toBeLessThanOrEqual(2);
	}, 20_000);

	test("average bot meets 4.12 bands under M1 default flags (200 seeds)", () => {
		const average = runBatch(AVERAGE_BOT, M1_DEFAULT_FLAGS, SEEDS);
		expect(average.stuck).toBe(0);
		expect(average.survival).toBeGreaterThanOrEqual(0.9);
		expect(average.survival).toBeLessThanOrEqual(0.98);
		expect(average.kills).toBeGreaterThanOrEqual(2);
		expect(average.kills).toBeLessThanOrEqual(5);
		expect(average.killToAbort).toBeGreaterThanOrEqual(0.5);
	}, 20_000);

	test("expert bot meets 4.12 bands under M1 default flags (200 seeds)", () => {
		const expert = runBatch(EXPERT_BOT, M1_DEFAULT_FLAGS, SEEDS);
		expect(expert.stuck).toBe(0);
		expect(expert.survival).toBeGreaterThanOrEqual(0.98);
		expect(expert.kills).toBeGreaterThanOrEqual(4);
		expect(expert.kills).toBeLessThanOrEqual(8);
		expect(expert.killToAbort).toBeGreaterThanOrEqual(0.8);
	}, 20_000);

	test("all-flags mode (ammo + jams) triggers jams and reloads and completes without deadlocks", () => {
		const hotBot: AimBotConfig = {
			leadFraction: 0,
			aimErrorMil: 15,
			maxStepUrad: 20_000,
			fireConeMil: 50,
			fireRange: 1200,
			burstUpdates: 1_000_000,
			restUpdates: 0,
			heatCeiling: 1.01,
			updateEvery: 4,
			seed: 601,
			useCockpit: true,
			dropBreaking: true,
		};
		const stress = runBatch(hotBot, ALL_M1_FLAGS, 20);
		expect(stress.stuck).toBe(0);
		expect(stress.jams).toBeGreaterThan(0);
		expect(stress.jamsCleared).toBeGreaterThan(0);
		expect(stress.reloads).toBeGreaterThan(0);
	}, 15_000);
});
