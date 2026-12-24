import { describe, expect, test } from "bun:test";

import { createCommand } from "../src/sim/commands";
import { clearEvents } from "../src/sim/events";
import { snapshotOf } from "../src/sim/snapshot";
import { step } from "../src/sim/step";
import { createWorld, STAT } from "../src/sim/world";
import { createSkyView } from "../src/view/t0/sky";
import { createAimBot, SHARP_BOT } from "./bots/aim-bot";

function recordingCanvas() {
	const stats = { calls: 0, nonFinite: 0 };
	const ctx = new Proxy(
		{},
		{
			get:
				() =>
				(...args: unknown[]) => {
					stats.calls++;
					for (const arg of args) {
						if (typeof arg === "number" && !Number.isFinite(arg))
							stats.nonFinite++;
					}
				},
			set: () => true,
		},
	);
	const canvas = {
		width: 0,
		height: 0,
		getContext: () => ctx,
	} as unknown as HTMLCanvasElement;
	return { canvas, stats };
}

describe("T0 sky view smoke", () => {
	test("renders a firing session with finite draw calls", () => {
		const { canvas, stats } = recordingCanvas();
		const view = createSkyView(canvas, "amber");
		view.resize(1280, 720, 2);
		expect(canvas.width).toBe(2560);
		const w = createWorld(3);
		const cmd = createCommand();
		const bot = createAimBot(SHARP_BOT);
		view.debugLines = ["debug"];
		for (let t = 0; t < 120 * 90; t++) {
			bot.decide(w, cmd);
			step(w, cmd);
			if (t % 4 === 0) {
				view.consume(w.events, t * 8.33);
				clearEvents(w.events);
				view.render(snapshotOf(w), 0.5, t * 8.33);
			}
		}
		expect(stats.calls).toBeGreaterThan(50_000);
		expect(stats.nonFinite).toBe(0);
		expect(w.stats[STAT.kills]).toBeGreaterThan(0);
	});
});
