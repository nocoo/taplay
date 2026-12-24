import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { type ReplayFile, REPLAY_VERSION, runReplay } from "../src/sim/replay";

const DIR = resolve(import.meta.dir, "replays");
const REBASELINE =
	"sim behavior changed: document it in docs/design/0001-homebound.md and run `bun --cwd games/homebound replays:record` in the same commit";

function loadReplays(): { name: string; file: ReplayFile }[] {
	if (!existsSync(DIR)) return [];
	return readdirSync(DIR)
		.filter((name) => name.endsWith(".json"))
		.sort()
		.map((name) => ({
			name,
			file: JSON.parse(readFileSync(join(DIR, name), "utf8")) as ReplayFile,
		}));
}

describe("golden replays (playbook C3)", () => {
	test("an empty replay is deterministic", () => {
		const script = { seed: 1, ticks: 2500, inputs: [] };
		const a = runReplay(script);
		const b = runReplay(script);
		expect(a.checkpoints).toHaveLength(2);
		expect(a).toEqual(b);
	});

	for (const { name, file } of loadReplays()) {
		test(`${name} matches its recorded hashes`, () => {
			expect(file.version).toBe(REPLAY_VERSION);
			const result = runReplay(file);
			expect(result.checkpoints, REBASELINE).toEqual(file.checkpoints);
			expect(result.final, REBASELINE).toBe(file.final);
		});
	}
});
