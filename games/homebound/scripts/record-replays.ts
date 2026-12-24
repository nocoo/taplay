import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { MISSION, SIM_HZ } from "../src/content/tunables";
import { type Command, createCommand } from "../src/sim/commands";
import {
	ALL_M1_FLAGS,
	type GameMode,
	M1_DEFAULT_FLAGS,
	MODE,
	RANGE_DEFAULT_FLAGS,
} from "../src/sim/config";
import { clearEvents } from "../src/sim/events";
import {
	createRecorder,
	hashWorld,
	type ReplayFile,
	REPLAY_VERSION,
	runReplay,
} from "../src/sim/replay";
import { step } from "../src/sim/step";
import { tuningToObject } from "../src/sim/tuning";
import {
	createWorld,
	MIS_OUTCOME,
	OUTCOME,
	type World,
} from "../src/sim/world";
import {
	createAimBot,
	EXPERT_BOT,
	SHARP_BOT,
	SPRAY_BOT,
} from "../test/bots/aim-bot";

type Driver = (w: World, cmd: Command) => void;

const MISSION_TICKS = MISSION.phaseSeconds.reduce((a, b) => a + b, 0) * SIM_HZ;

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
	mode: GameMode;
	flags: number;
	ticks: number;
	note: string;
	driver: () => Driver;
}[] = [
	{
		name: "m0-sweep",
		seed: 20261224,
		mode: MODE.range,
		flags: RANGE_DEFAULT_FLAGS,
		ticks: 7200,
		note: "Scripted traverse to all four stops, 10 s burst to burn the barrels, then 3 s bursts",
		driver: sweepDriver,
	},
	{
		name: "m0-sharp",
		seed: 101,
		mode: MODE.range,
		flags: RANGE_DEFAULT_FLAGS,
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
		mode: MODE.range,
		flags: RANGE_DEFAULT_FLAGS,
		ticks: 14400,
		note: "No-lead bot that holds the trigger near targets for 2 minutes",
		driver: () => {
			const bot = createAimBot(SPRAY_BOT);
			return (w, cmd) => bot.decide(w, cmd);
		},
	},
	{
		name: "m1-default",
		seed: 404,
		mode: MODE.mission,
		flags: M1_DEFAULT_FLAGS,
		ticks: MISSION_TICKS,
		note: "Full 5-phase M1 mission with default flags (enemyFire + barrelBurn) driven by expert bot",
		driver: () => {
			const bot = createAimBot(EXPERT_BOT);
			return (w, cmd) => bot.decide(w, cmd);
		},
	},
	{
		name: "m1-all-flags",
		seed: 505,
		mode: MODE.mission,
		flags: ALL_M1_FLAGS,
		ticks: MISSION_TICKS,
		note: "Full 5-phase M1 mission with all mechanic flags (enemyFire + barrelBurn + ammo + jams) exercising cockpit jams and reloads",
		driver: () => {
			const bot = createAimBot({
				...SPRAY_BOT,
				fireConeMil: 50,
				fireRange: 1200,
				useCockpit: true,
				dropBreaking: true,
				seed: 505,
			});
			return (w, cmd) => bot.decide(w, cmd);
		},
	},
];

for (const scenario of SCENARIOS) {
	const w = createWorld(scenario.seed, {
		mode: scenario.mode,
		flags: scenario.flags,
	});
	const cmd = createCommand();
	const drive = scenario.driver();
	const recorder = createRecorder();
	let ranTicks = 0;
	for (let t = 0; t < scenario.ticks; t++) {
		if (w.mode === MODE.mission && w.mission[MIS_OUTCOME] !== OUTCOME.active) {
			break;
		}
		drive(w, cmd);
		recorder.record(w.tick, cmd);
		step(w, cmd);
		clearEvents(w.events);
		ranTicks++;
	}
	const tuning = tuningToObject(w.tuning);
	const script = {
		seed: scenario.seed,
		mode: scenario.mode,
		flags: scenario.flags,
		tuning,
		ticks: ranTicks,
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
		`${scenario.name}: ${ranTicks} ticks · ${recorder.inputs.length} inputs · ${result.checkpoints.length} checkpoints · final ${result.final}\n`,
	);
}
