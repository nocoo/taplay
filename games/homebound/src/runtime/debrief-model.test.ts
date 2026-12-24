import { describe, expect, test } from "bun:test";

import { FIGHTER_TYPE } from "../content/fighters";
import { PATTERN } from "../content/patterns";
import { MISSION_PHASE, SIM_HZ } from "../content/tunables";
import { ALL_M1_FLAGS, MODE } from "../sim/config";
import { snapshotOf } from "../sim/snapshot";
import {
	createWorld,
	MIS_END_TICK,
	MIS_OUTCOME,
	MIS_PHASE,
	OUTCOME,
	STAT,
	WOUND,
} from "../sim/world";
import { buildDebriefReport } from "./debrief-model";

describe("debrief report viewmodel", () => {
	test("builds KIA report with complete cause-of-death chain and optional ammo/jam stats", () => {
		const w = createWorld(99, { mode: MODE.mission, flags: ALL_M1_FLAGS });
		w.mission[MIS_PHASE] = MISSION_PHASE.egress;
		w.mission[MIS_OUTCOME] = OUTCOME.kia;
		w.mission[MIS_END_TICK] = 265 * SIM_HZ;
		w.stats[STAT.kills] = 3;
		w.stats[STAT.killsBf109] = 2;
		w.stats[STAT.killsFw190] = 1;
		w.stats[STAT.damaged] = 1;
		w.stats[STAT.aborted] = 2;
		w.stats[STAT.spawned] = 12;
		w.stats[STAT.shots] = 400;
		w.stats[STAT.hits] = 60;
		w.stats[STAT.jams] = 2;
		w.stats[STAT.jamsCleared] = 1;
		w.stats[STAT.reloads] = 1;
		w.guns.barrel[0] = 1;
		w.gunner.exposure[0] = 3.12;
		w.gunner.wound[0] = WOUND.kia;

		w.incidents.count[0] = 3;
		w.incidents.fighterType[0] = FIGHTER_TYPE.bf109;
		w.incidents.pattern[0] = PATTERN.a2;
		w.incidents.clock[0] = 6;
		w.incidents.elevation[0] = 1;
		w.incidents.minRange[0] = 185;
		w.incidents.unopposedTicks[0] = 3 * SIM_HZ;
		w.incidents.exposure[0] = 1.05;
		w.incidents.woundAfter[0] = WOUND.light;

		w.incidents.fighterType[1] = FIGHTER_TYPE.fw190;
		w.incidents.pattern[1] = PATTERN.a3;
		w.incidents.clock[1] = 6;
		w.incidents.elevation[1] = -1;
		w.incidents.minRange[1] = 160;
		w.incidents.unopposedTicks[1] = Math.round(3.4 * SIM_HZ);
		w.incidents.exposure[1] = 1.02;
		w.incidents.woundAfter[1] = WOUND.heavy;

		w.incidents.fighterType[2] = FIGHTER_TYPE.bf109;
		w.incidents.pattern[2] = PATTERN.a1;
		w.incidents.clock[2] = 6;
		w.incidents.elevation[2] = 0;
		w.incidents.minRange[2] = 210;
		w.incidents.unopposedTicks[2] = Math.round(2.8 * SIM_HZ);
		w.incidents.exposure[2] = 1.05;
		w.incidents.woundAfter[2] = WOUND.kia;
		w.incidents.inCockpit[2] = 1;

		const report = buildDebriefReport(snapshotOf(w), true);
		expect(report.outcome).toBe("kia");
		expect(report.headline).toBe("KILLED IN ACTION");
		expect(report.subtitle).toContain("04:25");
		expect(report.subtitle).toContain("EGRESS");
		expect(report.subtitle).toContain("SEED 99");
		expect(report.combatLines[0]).toContain("BF 109 G: 2");
		expect(report.combatLines[0]).toContain("FW 190 A: 1");
		expect(report.gunneryLines.join("\n")).toContain("15.0%");
		expect(report.gunneryLines.join("\n")).toContain("RELOADS");
		expect(report.gunneryLines.join("\n")).toContain("JAMS");
		expect(report.causeHeading).toBe("CAUSE OF DEATH CHAIN");
		expect(report.causeLines).toHaveLength(3);
		expect(report.causeLines[0]).toContain("BF 109 G · 6 O'CLOCK HIGH (A2)");
		expect(report.causeLines[0]).toContain("LIGHT WOUND");
		expect(report.causeLines[1]).toContain("FW 190 A · 6 O'CLOCK LOW (A3)");
		expect(report.causeLines[1]).toContain("HEAVY WOUND");
		expect(report.causeLines[2]).toContain("FATAL");
		expect(report.causeLines[2]).toContain("[HEAD DOWN]");
	});

	test("builds clean victory report without seed in non-debug and marks disabled wounds", () => {
		const w = createWorld(42, { mode: MODE.mission, flags: 0 });
		w.mission[MIS_PHASE] = MISSION_PHASE.rtb;
		w.mission[MIS_OUTCOME] = OUTCOME.victory;
		w.mission[MIS_END_TICK] = 360 * SIM_HZ;
		w.gunner.exposure[0] = 0.4;

		const report = buildDebriefReport(snapshotOf(w), false);
		expect(report.outcome).toBe("victory");
		expect(report.headline).toContain("MISSION COMPLETE");
		expect(report.subtitle).not.toContain("SEED");
		expect(report.statusLines.join("\n")).toContain("UNSCATHED");
		expect(report.statusLines.join("\n")).toContain("WOUNDS OFF");
		expect(report.causeHeading).toBe("");
		expect(report.causeLines).toEqual([]);

		w.gunner.wound[0] = WOUND.light;
		w.incidents.count[0] = 1;
		w.incidents.exposure[0] = 0.4;
		const damaged = buildDebriefReport(snapshotOf(w), false);
		expect(damaged.statusLines.join("\n")).toContain("LIGHT WOUND");
		expect(damaged.causeHeading).toBe("ENEMY FIRE RECEIVED");
	});
});
