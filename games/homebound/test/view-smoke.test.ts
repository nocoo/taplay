import { describe, expect, test } from "bun:test";

import { createCommand } from "../src/sim/commands";
import { ALL_M1_FLAGS, MODE } from "../src/sim/config";
import {
	clearEvents,
	EV,
	emitEvent,
	packCalloutA,
	packCalloutB,
} from "../src/sim/events";
import { snapshotOf } from "../src/sim/snapshot";
import { step } from "../src/sim/step";
import { createWorld, JAM, STAT } from "../src/sim/world";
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

	test("renders mission cracks, enemy flashes, callouts, jams and cockpit blend", () => {
		const { canvas, stats } = recordingCanvas();
		const view = createSkyView(canvas, "green");
		view.resize(1280, 720, 1);
		const w = createWorld(10, { mode: MODE.mission, flags: ALL_M1_FLAGS });
		const cmd = createCommand();
		w.gunner.cracks[0] = 4;
		w.guns.jam[0] = JAM.feed;
		w.fighters.alive[0] = 1;
		w.fighters.px[0] = 0;
		w.fighters.py[0] = 0;
		w.fighters.pz[0] = 280;
		w.fighters.qx[0] = 0;
		w.fighters.qy[0] = 0;
		w.fighters.qz[0] = 280;
		w.fighters.fz[0] = -1;
		w.fighters.uy[0] = 1;
		w.fighters.firing[0] = 1;
		emitEvent(w.events, EV.EnemyFiring, 1, 0, 0, 0, 0, 280, 280);
		emitEvent(w.events, EV.TailHit, 1, 1, 0, 0, 0, 280, 0.5);
		emitEvent(w.events, EV.GunnerWounded, 1, 1, 0, 0, 0, 280, 1.1);
		emitEvent(
			w.events,
			EV.Callout,
			1,
			packCalloutA(1, 0),
			packCalloutB(6, -1, 1),
			0,
			0,
			0,
			0,
		);
		view.consume(w.events, 100);
		clearEvents(w.events);
		view.render(snapshotOf(w), 0.5, 110);

		cmd.lookDown = true;
		for (let t = 0; t < 40; t++) step(w, cmd);
		view.render(snapshotOf(w), 0.5, 400);
		view.reset();
		view.render(snapshotOf(w), 0.5, 500);
		expect(stats.calls).toBeGreaterThan(200);
		expect(stats.nonFinite).toBe(0);
	});
});
