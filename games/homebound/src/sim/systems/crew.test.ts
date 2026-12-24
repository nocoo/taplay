import { describe, expect, test } from "bun:test";

import { FIGHTER_TYPE } from "../../content/fighters";
import { PATTERN } from "../../content/patterns";
import {
	CALLOUT_INTENT,
	CREW,
	MISSION_PHASE,
	SIM_HZ,
	SPEAKER,
} from "../../content/tunables";
import { MODE } from "../config";
import { clearEvents, type GameEvent, readEvent } from "../events";
import { bearingClock, elevationBand } from "../math";
import { createWorld, MIS_PHASE, MIS_PHASE_TICK } from "../world";
import { updateCrew } from "./crew";
import { spawnFighter } from "./fighters-ai";

type CalloutEvent = Extract<GameEvent, { kind: "Callout" }>;

function drainCallouts(w: ReturnType<typeof createWorld>): CalloutEvent[] {
	const out: CalloutEvent[] = [];
	for (let n = 0; n < w.events.count; n++) {
		const e = readEvent(w.events, n);
		if (e.kind === "Callout") out.push(e);
	}
	clearEvents(w.events);
	return out;
}

describe("crew callouts and clock bearings", () => {
	test("maps bomber coordinates to 12-hour clock and elevation bands", () => {
		expect(bearingClock(0, -100)).toBe(12);
		expect(bearingClock(-100, 0)).toBe(3);
		expect(bearingClock(0, 100)).toBe(6);
		expect(bearingClock(100, 0)).toBe(9);
		expect(bearingClock(-150, 300)).toBe(5);
		expect(bearingClock(150, 300)).toBe(7);
		expect(elevationBand(0, 200, 300)).toBe(1);
		expect(elevationBand(0, -200, 300)).toBe(-1);
		expect(elevationBand(0, 10, 300)).toBe(0);
	});

	test("stays silent in range mode without touching rng.crew", () => {
		const w = createWorld(5, { mode: MODE.range });
		spawnFighter(w, FIGHTER_TYPE.bf109, PATTERN.a1, 1);
		const before = w.rng.slice();
		for (let t = 0; t < SIM_HZ * 5; t++) {
			updateCrew(w);
			w.tick++;
		}
		expect(w.events.count).toBe(0);
		expect(w.rng).toEqual(before);
	});

	test("announces phases, bombs away, and prioritizes outside-cone A2/A3 with cooldown", () => {
		const w = createWorld(9, { mode: MODE.mission });
		const callouts: CalloutEvent[] = [];
		for (let t = 0; t < SIM_HZ * 2; t++) {
			w.mission[MIS_PHASE_TICK] = t;
			updateCrew(w);
			callouts.push(...drainCallouts(w));
			w.tick++;
		}
		expect(callouts[0]?.speaker).toBe(SPEAKER.pilot);
		expect(callouts[0]?.intent).toBe(CALLOUT_INTENT.phaseClimb);

		w.mission[MIS_PHASE] = MISSION_PHASE.ingress;
		w.mission[MIS_PHASE_TICK] = 0;
		updateCrew(w);
		const ingressCalls = drainCallouts(w);
		expect(ingressCalls[0]?.intent).toBe(CALLOUT_INTENT.phaseIngress);

		spawnFighter(w, FIGHTER_TYPE.bf109, PATTERN.a5, 1);
		spawnFighter(w, FIGHTER_TYPE.bf109, PATTERN.a3, 1);
		const threatCalls: CalloutEvent[] = [];
		for (let t = 0; t < SIM_HZ * 6; t++) {
			updateCrew(w);
			threatCalls.push(...drainCallouts(w));
			w.tick++;
		}
		expect(threatCalls.length).toBeGreaterThanOrEqual(2);
		expect(threatCalls[0]?.speaker).toBe(SPEAKER.ballTurret);
		expect(threatCalls[0]?.elevation).toBe(-1);
		expect(threatCalls[0]?.intent).toBe(CALLOUT_INTENT.comingIn);
		expect(threatCalls[1]!.tick - threatCalls[0]!.tick).toBeGreaterThanOrEqual(
			Math.round(CREW.cooldownSeconds * SIM_HZ),
		);

		w.mission[MIS_PHASE] = MISSION_PHASE.bombRun;
		w.mission[MIS_PHASE_TICK] = Math.round(CREW.bombsAwaySeconds * SIM_HZ);
		updateCrew(w);
		const bombCalls = drainCallouts(w);
		expect(bombCalls[0]?.intent).toBe(CALLOUT_INTENT.phaseBombRun);
		w.tick++;
		updateCrew(w);
		const awayCalls = drainCallouts(w);
		expect(awayCalls[0]?.intent).toBe(CALLOUT_INTENT.phaseBombsAway);
	});
});
