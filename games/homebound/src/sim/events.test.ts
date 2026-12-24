import { describe, expect, test } from "bun:test";

import {
	clearEvents,
	createEventBuffer,
	EV,
	EVENT_KINDS,
	emitEvent,
	packCalloutA,
	packCalloutB,
	readEvent,
} from "./events";

describe("event ring buffer", () => {
	test("kind codes match the kind list", () => {
		EVENT_KINDS.forEach((name, index) => {
			expect<number>(EV[name]).toBe(index);
		});
	});

	test("emits, reads and clears without reallocating", () => {
		const buf = createEventBuffer(4);
		const kindArray = buf.kind;
		emitEvent(buf, EV.ShotFired, 3, 1, 1, 0.1, 0.2, 1.2, 0.4);
		emitEvent(buf, EV.GunHeatStage, 4, 0, 2, 0, 0, 0, 0);
		expect(buf.count).toBe(2);
		expect(readEvent(buf, 0)).toEqual({
			kind: "ShotFired",
			tick: 3,
			gun: 1,
			tracer: true,
			x: 0.1,
			y: 0.2,
			z: 1.2,
			heat: 0.4,
		});
		expect(readEvent(buf, 1)).toEqual({
			kind: "GunHeatStage",
			tick: 4,
			gun: 0,
			stage: 2,
		});
		clearEvents(buf);
		expect(buf.count).toBe(0);
		expect(buf.kind).toBe(kindArray);
	});

	test("overwrites the oldest entry when full and counts drops", () => {
		const buf = createEventBuffer(2);
		emitEvent(buf, EV.BulletHit, 1, 0, 1, 0, 0, 0, 1);
		emitEvent(buf, EV.FighterAborted, 2, 3, 0, 4, 5, 6, 0);
		emitEvent(buf, EV.FighterDestroyed, 3, 3, 1, 7, 8, 9, 0);
		expect(buf.dropped).toBe(1);
		expect(readEvent(buf, 0)).toEqual({
			kind: "FighterAborted",
			tick: 2,
			fighter: 3,
			x: 4,
			y: 5,
			z: 6,
		});
		expect(readEvent(buf, 1)).toEqual({
			kind: "FighterDestroyed",
			tick: 3,
			fighter: 3,
			zone: 1,
			x: 7,
			y: 8,
			z: 9,
		});
	});

	test("decodes the remaining kinds", () => {
		const buf = createEventBuffer(12);
		emitEvent(buf, EV.BulletHit, 1, 2, 3, 4, 5, 6, 0.8);
		emitEvent(buf, EV.TraverseLimit, 2, 1, -1, 0, 0, 0, 0);
		emitEvent(buf, EV.PhaseChanged, 3, 2, 0, 0, 0, 0, 0);
		emitEvent(buf, EV.TailHit, 4, 1, 2, 10, 20, 300, 0.7);
		emitEvent(buf, EV.GunnerWounded, 5, 2, 3, 1, 2, 200, 2.1);
		emitEvent(
			buf,
			EV.Callout,
			6,
			packCalloutA(1, 0),
			packCalloutB(6, -1, 2),
			0,
			0,
			0,
			0,
		);
		emitEvent(buf, EV.GunJammed, 7, 1, 2, 0, 0, 0, 0.9);
		emitEvent(buf, EV.BeltLow, 8, 0, 49, 0, 0, 0, 0);
		emitEvent(buf, EV.BeltEmpty, 9, 0, 0, 0, 0, 0, 0);
		expect(readEvent(buf, 0)).toEqual({
			kind: "BulletHit",
			tick: 1,
			fighter: 2,
			zone: 3,
			x: 4,
			y: 5,
			z: 6,
			damage: 0.8,
		});
		expect(readEvent(buf, 1)).toEqual({
			kind: "TraverseLimit",
			tick: 2,
			axis: 1,
			side: -1,
		});
		expect(readEvent(buf, 2)).toEqual({
			kind: "PhaseChanged",
			tick: 3,
			phase: 2,
		});
		expect(readEvent(buf, 3)).toEqual({
			kind: "TailHit",
			tick: 4,
			crack: 1,
			fighter: 2,
			x: 10,
			y: 20,
			z: 300,
			exposure: 0.7,
		});
		expect(readEvent(buf, 4)).toEqual({
			kind: "GunnerWounded",
			tick: 5,
			wound: 2,
			fighter: 3,
			x: 1,
			y: 2,
			z: 200,
			exposure: 2.1,
		});
		expect(readEvent(buf, 5)).toEqual({
			kind: "Callout",
			tick: 6,
			speaker: 1,
			intent: 0,
			clock: 6,
			elevation: -1,
			count: 2,
		});
		expect(readEvent(buf, 6)).toEqual({
			kind: "GunJammed",
			tick: 7,
			gun: 1,
			jam: 2,
		});
		expect(readEvent(buf, 7)).toEqual({
			kind: "BeltLow",
			tick: 8,
			gun: 0,
			remaining: 49,
		});
		expect(readEvent(buf, 8)).toEqual({
			kind: "BeltEmpty",
			tick: 9,
			gun: 0,
		});
	});
});
