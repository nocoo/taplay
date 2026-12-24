import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createAudioT0 } from "../src/audio/t0/synth";
import { createCommand } from "../src/sim/commands";
import { clearEvents, EV, EVENT_KINDS, emitEvent } from "../src/sim/events";
import { snapshotOf } from "../src/sim/snapshot";
import { step } from "../src/sim/step";
import { createWorld } from "../src/sim/world";
import { createAimBot, SHARP_BOT } from "./bots/aim-bot";

const log = { sources: 0, scheduled: [] as number[], nonFinite: 0 };

function param(initial = 0) {
	const check = (...values: unknown[]) => {
		for (const v of values) {
			if (typeof v === "number" && !Number.isFinite(v)) log.nonFinite++;
		}
	};
	return {
		value: initial,
		setTargetAtTime: check,
		setValueAtTime: check,
		exponentialRampToValueAtTime: check,
	};
}

function node(extra: Record<string, unknown> = {}) {
	const n = {
		connect: (target: unknown) => target,
		start: (when?: number) => {
			if (typeof when === "number") log.scheduled.push(when);
		},
		stop: () => undefined,
		...extra,
	};
	return n;
}

class FakeContext {
	currentTime = 0;
	sampleRate = 8000;
	state = "suspended";
	baseLatency = 0.005;
	outputLatency = 0.01;
	destination = node();
	createGain = () => node({ gain: param(1) });
	createOscillator = () => node({ frequency: param(440), type: "sine" });
	createBiquadFilter = () =>
		node({ frequency: param(350), Q: param(1), type: "lowpass" });
	createStereoPanner = () => node({ pan: param(0) });
	createDynamicsCompressor = () => node();
	createBufferSource = () => {
		log.sources++;
		return node({ buffer: null, loop: false, playbackRate: param(1) });
	};
	createBuffer = (_channels: number, length: number) => {
		const data = new Float32Array(length);
		return { getChannelData: () => data, length };
	};
	resume = () => {
		this.state = "running";
		return Promise.resolve();
	};
	suspend = () => {
		this.state = "suspended";
		return Promise.resolve();
	};
	close = () => Promise.resolve();
	startRendering = () => Promise.resolve(this.createBuffer(1, 8));
}

const globals = globalThis as Record<string, unknown>;
const saved = {
	AudioContext: globals.AudioContext,
	OfflineAudioContext: globals.OfflineAudioContext,
};

beforeAll(() => {
	globals.AudioContext = FakeContext;
	globals.OfflineAudioContext = FakeContext;
});

afterAll(() => {
	globals.AudioContext = saved.AudioContext;
	globals.OfflineAudioContext = saved.OfflineAudioContext;
});

describe("T0 audio smoke", () => {
	test("stays silent before start and schedules finite sounds after", async () => {
		const audio = createAudioT0();
		expect(audio.latencyMs()).toBe(0);
		const w = createWorld(4);
		const cmd = createCommand();
		const bot = createAimBot(SHARP_BOT);
		audio.consume(w.events, 0);
		audio.start();
		await Promise.resolve();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(audio.latencyMs()).toBeCloseTo(15, 6);
		for (let t = 0; t < 120 * 60; t++) {
			bot.decide(w, cmd);
			step(w, cmd);
			if (t % 2 === 1) {
				audio.consume(w.events, w.tick);
				clearEvents(w.events);
				audio.update(snapshotOf(w));
			}
		}
		for (const kind of EVENT_KINDS) {
			emitEvent(w.events, EV[kind], w.tick, 1, 1, 10, 5, 250, 0.8);
		}
		audio.consume(w.events, w.tick);
		clearEvents(w.events);
		audio.reset();
		expect(log.sources).toBeGreaterThan(100);
		expect(log.nonFinite).toBe(0);
		expect(
			log.scheduled.every((when) => Number.isFinite(when) && when >= 0),
		).toBe(true);
		audio.suspend();
		audio.dispose();
	});
});
