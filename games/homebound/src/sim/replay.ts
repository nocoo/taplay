import {
	type Command,
	createCommand,
	packButtons,
	unpackButtons,
} from "./commands";
import { defaultFlagsForMode, type GameMode, MODE } from "./config";
import { clearEvents } from "./events";
import { step } from "./step";
import type { SimTuning } from "./tuning";
import { createWorld, type World } from "./world";

export const REPLAY_VERSION = 2;
export const CHECKPOINT_EVERY = 1000;

export type ReplayInput = readonly [
	tick: number,
	aimDx: number,
	aimDy: number,
	buttons: number,
];

export interface ReplayScript {
	seed: number;
	mode?: GameMode;
	flags?: number;
	tuning?: Partial<SimTuning>;
	ticks: number;
	inputs: readonly ReplayInput[];
}

export interface ReplayFile extends ReplayScript {
	version: number;
	note: string;
	mode: GameMode;
	flags: number;
	tuning: SimTuning;
	checkpoints: string[];
	final: string;
}

export interface ReplayResult {
	checkpoints: string[];
	final: string;
}

export interface ReplayRecorder {
	readonly inputs: ReplayInput[];
	record(tick: number, cmd: Command): void;
}

const HEADER = new Float64Array(5);
const HEADER_BYTES = new Uint8Array(HEADER.buffer);

function fnv1a(hash: number, bytes: Uint8Array): number {
	let h = hash;
	for (const byte of bytes) {
		h = Math.imul(h ^ byte, 0x01000193);
	}
	return h;
}

export function hashWorld(w: World): string {
	HEADER[0] = w.tick;
	HEADER[1] = w.bullets.count;
	HEADER[2] = w.seed;
	HEADER[3] = w.mode;
	HEADER[4] = w.flags;
	let h = fnv1a(0x811c9dc5, HEADER_BYTES);
	for (const view of w.hashViews) h = fnv1a(h, view);
	return (h >>> 0).toString(16).padStart(8, "0");
}

export function createRecorder(): ReplayRecorder {
	const inputs: ReplayInput[] = [];
	let lastButtons = 0;
	return {
		inputs,
		record(tick, cmd) {
			const buttons = packButtons(cmd);
			if (cmd.aimDx === 0 && cmd.aimDy === 0 && buttons === lastButtons) return;
			lastButtons = buttons;
			inputs.push([tick, cmd.aimDx, cmd.aimDy, buttons]);
		},
	};
}

export function runReplay(
	script: ReplayScript,
	onTick?: (w: World) => void,
): ReplayResult {
	const mode = script.mode ?? MODE.range;
	const flags =
		script.flags === undefined ? defaultFlagsForMode(mode) : script.flags;
	const w = createWorld(script.seed, {
		mode,
		flags,
		tuning: script.tuning,
	});
	const cmd = createCommand();
	const checkpoints: string[] = [];
	let next = 0;
	let buttons = 0;
	for (let t = 0; t < script.ticks; t++) {
		cmd.aimDx = 0;
		cmd.aimDy = 0;
		const input = script.inputs[next];
		if (input && input[0] === w.tick) {
			cmd.aimDx = input[1];
			cmd.aimDy = input[2];
			buttons = input[3];
			next++;
		}
		unpackButtons(buttons, cmd);
		step(w, cmd);
		clearEvents(w.events);
		onTick?.(w);
		if (w.tick % CHECKPOINT_EVERY === 0) checkpoints.push(hashWorld(w));
	}
	return { checkpoints, final: hashWorld(w) };
}
