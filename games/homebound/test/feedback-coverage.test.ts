import { describe, expect, test } from "bun:test";

import {
	AUDIO_T0_FEEDBACK,
	type AudioPort,
	dispatchAudioEvents,
} from "../src/audio/t0/feedback";
import {
	createEventBuffer,
	EV,
	EVENT_KINDS,
	type EventKindName,
	emitEvent,
} from "../src/sim/events";
import { dispatchViewEvents, VIEW_T0_FEEDBACK } from "../src/view/t0/feedback";
import { createViewFx } from "../src/view/t0/fx";

const NO_VISUAL: readonly EventKindName[] = [
	"FighterAborted",
	"PhaseChanged",
	"NearMiss",
];
const NO_AUDIO: readonly EventKindName[] = ["FighterAborted"];

function everyEvent() {
	const buf = createEventBuffer(32);
	for (const kind of EVENT_KINDS) {
		emitEvent(buf, EV[kind], 10, 1, 1, 5, 6, 300, 0.5);
	}
	return buf;
}

describe("feedback coverage (playbook C5)", () => {
	test("every GameEvent kind has an explicit T0 view and audio entry", () => {
		const kinds = [...EVENT_KINDS].sort();
		expect(Object.keys(VIEW_T0_FEEDBACK).sort()).toEqual(kinds);
		expect(Object.keys(AUDIO_T0_FEEDBACK).sort()).toEqual(kinds);
	});

	test("only the design's 'no channel' cells are left empty", () => {
		for (const kind of EVENT_KINDS) {
			expect(VIEW_T0_FEEDBACK[kind] === null, kind).toBe(
				NO_VISUAL.includes(kind),
			);
			expect(AUDIO_T0_FEEDBACK[kind] === null, kind).toBe(
				NO_AUDIO.includes(kind),
			);
		}
	});

	test("view handlers turn events into visual state", () => {
		const fx = createViewFx();
		fx.now = 1000;
		dispatchViewEvents(fx, everyEvent());
		expect(fx.flash[1]).toBe(1);
		expect(fx.recoilMil).toBeGreaterThan(0);
		expect(fx.barrelStage[1]).toBe(1);
		expect(fx.kickEl).toBeLessThan(0);
		expect(fx.sparkHead).toBe(3);
		expect(fx.enemyFlashUntil[1]).toBeGreaterThan(1000);
		expect(fx.shakePx).toBeGreaterThanOrEqual(4);
		expect(fx.woundFlash).toBeGreaterThan(0);
		expect(fx.callouts).toHaveLength(1);
		expect(fx.jamAlertUntil[1]).toBeGreaterThan(1000);
		expect(fx.beltAlertUntil[1]).toBeGreaterThan(1000);
	});

	test("audio handlers schedule sounds on the event's tick", () => {
		const calls: string[] = [];
		const port: AudioPort = {
			at: (tick) => tick / 120,
			gunShot: (gun, when) => calls.push(`gun:${gun}@${when}`),
			bulletHit: () => calls.push("hit"),
			engineSputter: (fighter) => calls.push(`sputter:${fighter}`),
			explosion: () => calls.push("boom"),
			gunTimbre: (gun, stage) => calls.push(`timbre:${gun}:${stage}`),
			traverseStop: () => calls.push("stop"),
			phaseChanged: (phase) => calls.push(`phase:${phase}`),
			enemyCannon: () => calls.push("enemy-cannon"),
			nearMiss: () => calls.push("near-miss"),
			tailHit: () => calls.push("tail-hit"),
			gunnerWounded: (wound) => calls.push(`wounded:${wound}`),
			callout: () => calls.push("callout"),
			gunJammed: (gun) => calls.push(`jam:${gun}`),
			beltLow: (gun) => calls.push(`low:${gun}`),
			beltEmpty: (gun) => calls.push(`empty:${gun}`),
		};
		dispatchAudioEvents(port, everyEvent());
		expect(calls).toEqual([
			`gun:1@${10 / 120}`,
			"hit",
			"sputter:1",
			"boom",
			"timbre:1:1",
			"stop",
			"phase:1",
			"enemy-cannon",
			"near-miss",
			"tail-hit",
			"wounded:1",
			"callout",
			"jam:1",
			"low:1",
			"empty:1",
		]);
	});
});
