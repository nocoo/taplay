import { describe, expect, test } from "bun:test";

import { CMD, createCommand } from "./commands";
import { ALL_M1_FLAGS, FLAG, MODE } from "./config";
import { createRecorder, hashWorld, runReplay } from "./replay";
import { step } from "./step";
import { createWorld } from "./world";

describe("replay and state hash", () => {
	test("hash is stable for identical worlds and sensitive to state, mode, flags and tuning", () => {
		const a = createWorld(5);
		const b = createWorld(5);
		expect(hashWorld(a)).toBe(hashWorld(b));
		expect(hashWorld(a)).toMatch(/^[0-9a-f]{8}$/);
		b.mount[0] = 1e-9;
		expect(hashWorld(a)).not.toBe(hashWorld(b));
		expect(hashWorld(createWorld(6))).not.toBe(hashWorld(a));
		expect(hashWorld(createWorld(5, { mode: MODE.mission }))).not.toBe(
			hashWorld(a),
		);
		expect(hashWorld(createWorld(5, { flags: 0 }))).not.toBe(hashWorld(a));
		expect(
			hashWorld(createWorld(5, { tuning: { hitboxScale: 1.25 } })),
		).not.toBe(hashWorld(a));
	});

	test("recorder stores only aim deltas and button transitions", () => {
		const recorder = createRecorder();
		const cmd = createCommand();
		recorder.record(0, cmd);
		cmd.fire = true;
		recorder.record(1, cmd);
		recorder.record(2, cmd);
		cmd.aimDx = 12;
		recorder.record(3, cmd);
		cmd.aimDx = 0;
		cmd.fire = false;
		cmd.lookDown = true;
		cmd.chargeLeft = true;
		recorder.record(4, cmd);
		cmd.lookDown = false;
		cmd.chargeLeft = false;
		recorder.record(5, cmd);
		expect(recorder.inputs).toEqual([
			[1, 0, 0, CMD.fire],
			[3, 12, 0, CMD.fire],
			[4, 0, 0, CMD.lookDown | CMD.chargeLeft],
			[5, 0, 0, 0],
		]);
	});

	test("replaying recorded inputs reproduces the live run with flags and tuning", () => {
		const config = {
			mode: MODE.range,
			flags: ALL_M1_FLAGS & ~FLAG.barrelBurn,
			tuning: { heatRise: 0.25 },
		};
		const live = createWorld(77, config);
		const cmd = createCommand();
		const recorder = createRecorder();
		for (let t = 0; t < 1500; t++) {
			cmd.aimDx = t % 7 === 0 ? 900 : 0;
			cmd.aimDy = t % 11 === 0 ? -400 : 0;
			cmd.fire = t % 300 < 120;
			recorder.record(live.tick, cmd);
			step(live, cmd);
		}
		const replayed = runReplay({
			seed: 77,
			mode: config.mode,
			flags: config.flags,
			tuning: config.tuning,
			ticks: 1500,
			inputs: recorder.inputs,
		});
		expect(replayed.final).toBe(hashWorld(live));
		expect(replayed.checkpoints).toHaveLength(1);
	});
});
