import { describe, expect, test } from "bun:test";

import { createCommand } from "../src/sim/commands";
import { clearEvents } from "../src/sim/events";
import { snapshotOf } from "../src/sim/snapshot";
import { step } from "../src/sim/step";
import { createWorld } from "../src/sim/world";
import { createSkyView } from "../src/view/t0/sky";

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
		cmd.fire = true;
		view.debugLines = ["debug"];
		for (let t = 0; t < 120 * 12; t++) {
			cmd.aimDx = t % 240 < 120 ? 2500 : -2500;
			cmd.aimDy = t % 400 < 200 ? 1200 : -1200;
			step(w, cmd);
			if (t % 2 === 0) {
				view.consume(w.events, t * 8.33);
				clearEvents(w.events);
				view.render(snapshotOf(w), 0.5, t * 8.33);
			}
		}
		expect(stats.calls).toBeGreaterThan(10_000);
		expect(stats.nonFinite).toBe(0);
	});
});
