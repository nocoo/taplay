import { describe, expect, test } from "bun:test";

import { createCommand } from "./commands";
import { createRecorder, hashWorld, runReplay } from "./replay";
import { step } from "./step";
import { createWorld } from "./world";

describe("replay and state hash", () => {
	test("hash is stable for identical worlds and sensitive to state", () => {
		const a = createWorld(5);
		const b = createWorld(5);
		expect(hashWorld(a)).toBe(hashWorld(b));
		expect(hashWorld(a)).toMatch(/^[0-9a-f]{8}$/);
		b.mount[0] = 1e-9;
		expect(hashWorld(a)).not.toBe(hashWorld(b));
		expect(hashWorld(createWorld(6))).not.toBe(hashWorld(a));
	});

	test("recorder stores only aim deltas and fire transitions", () => {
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
		recorder.record(4, cmd);
		expect(recorder.inputs).toEqual([
			[1, 0, 0, 1],
			[3, 12, 0, 1],
			[4, 0, 0, 0],
		]);
	});

	test("replaying recorded inputs reproduces the live run", () => {
		const live = createWorld(77);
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
			ticks: 1500,
			inputs: recorder.inputs,
		});
		expect(replayed.final).toBe(hashWorld(live));
		expect(replayed.checkpoints).toHaveLength(1);
	});
});
