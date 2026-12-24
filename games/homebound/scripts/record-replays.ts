import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Command, createCommand } from "../src/sim/commands";
import { clearEvents } from "../src/sim/events";
import {
	createRecorder,
	hashWorld,
	type ReplayFile,
	REPLAY_VERSION,
	runReplay,
} from "../src/sim/replay";
import { step } from "../src/sim/step";
import { createWorld, type World } from "../src/sim/world";
import { createAimBot, SHARP_BOT, SPRAY_BOT } from "../test/bots/aim-bot";

type Driver = (w: World, cmd: Command) => void;

function sweepDriver(): Driver {
	return (w, cmd) => {
		const t = w.tick;
		cmd.aimDx = 0;
		cmd.aimDy = 0;
		cmd.fire = false;
		if (t % 4 !== 0) return;
		if (t < 1200) cmd.aimDx = 2000;
		else if (t < 2400) cmd.aimDx = -2000;
		else if (t < 3000) cmd.aimDy = 3000;
		else if (t < 3600) cmd.aimDy = -4000;
		else if (t < 4200) {
			cmd.aimDx = 450;
			cmd.aimDy = 2000;
		}
		cmd.fire = (t >= 4200 && t < 5400) || (t >= 5400 && t % 720 < 360);
	};
}

const SCENARIOS: {
	name: string;
	seed: number;
	ticks: number;
	note: string;
	driver: () => Driver;
}[] = [
	{
		name: "m0-sweep",
		seed: 20261224,
		ticks: 7200,
		note: "Scripted traverse to all four stops, 10 s burst to burn the barrels, then 3 s bursts",
		driver: sweepDriver,
	},
	{
		name: "m0-sharp",
		seed: 101,
		ticks: 21600,
		note: "Leading bot with burst discipline over A1/A5 waves for 3 minutes",
		driver: () => {
			const bot = createAimBot(SHARP_BOT);
			return (w, cmd) => bot.decide(w, cmd);
		},
	},
	{
		name: "m0-spray",
		seed: 202,
		ticks: 14400,
		note: "No-lead bot that holds the trigger near targets for 2 minutes",
		driver: () => {
			const bot = createAimBot(SPRAY_BOT);
			return (w, cmd) => bot.decide(w, cmd);
		},
	},
];

for (const scenario of SCENARIOS) {
	const w = createWorld(scenario.seed);
	const cmd = createCommand();
	const drive = scenario.driver();
	const recorder = createRecorder();
	for (let t = 0; t < scenario.ticks; t++) {
		drive(w, cmd);
		recorder.record(w.tick, cmd);
		step(w, cmd);
		clearEvents(w.events);
	}
	const script = {
		seed: scenario.seed,
		ticks: scenario.ticks,
		inputs: recorder.inputs,
	};
	const result = runReplay(script);
	if (result.final !== hashWorld(w)) {
		throw new Error(`${scenario.name}: replay diverged from the live run`);
	}
	const file: ReplayFile = {
		version: REPLAY_VERSION,
		note: scenario.note,
		...script,
		checkpoints: result.checkpoints,
		final: result.final,
	};
	const path = resolve(
		import.meta.dir,
		"../test/replays",
		`${scenario.name}.json`,
	);
	writeFileSync(path, `${JSON.stringify(file)}\n`);
	process.stdout.write(
		`${scenario.name}: ${recorder.inputs.length} inputs · ${result.checkpoints.length} checkpoints · final ${result.final}\n`,
	);
}
