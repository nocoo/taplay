import { describe, expect, test } from "bun:test";

import { CALLOUT_INTENT, SPEAKER } from "../../content/tunables";
import { ALL_M1_FLAGS, FLAG, MODE } from "../../sim/config";
import { snapshotOf } from "../../sim/snapshot";
import { createWorld, JAM, RELOAD, WOUND } from "../../sim/world";
import { buildCockpitLines } from "./cockpit";
import { formatCalloutText } from "./fx";

describe("T0 cockpit diagram and intercom text", () => {
	test("renders diegetic belt bars without numbers and contextual prompts for every gun state", () => {
		const w = createWorld(1, { mode: MODE.mission, flags: ALL_M1_FLAGS });
		const base = buildCockpitLines(snapshotOf(w)).join("\n");
		expect(base).toContain("BELT");
		expect(base).toContain("▣ ▣");
		expect(base).toContain("GUNS READY");
		expect(base).not.toMatch(/\b565\b/);

		w.guns.jam[0] = JAM.feed;
		w.guns.jamProgress[0] = 0.5;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"HOLD [Q] CLEAR FEED JAM",
		);

		w.guns.jam[0] = JAM.ruptured;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"PRESS [R] OPEN COVER",
		);
		w.guns.coverOpen[0] = 1;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"HOLD [Q] EXTRACT CASE",
		);
		w.guns.jam[0] = JAM.none;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"PRESS [R] CLOSE COVER",
		);

		w.guns.coverOpen[0] = 0;
		w.guns.belt[0] = 20;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"OPEN COVER TO RELOAD",
		);
		w.guns.coverOpen[0] = 1;
		w.guns.reloadStep[0] = RELOAD.feeding;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"HOLD [R] FEED BELT",
		);
		w.guns.reloadStep[0] = RELOAD.needsClose;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"PRESS [R] CLOSE COVER",
		);
		w.guns.coverOpen[0] = 0;
		w.guns.reloadStep[0] = RELOAD.needsCharge;
		w.gunner.wound[0] = WOUND.heavy;
		const chamber = buildCockpitLines(snapshotOf(w)).join("\n");
		expect(chamber).toContain("HOLD [Q] CHAMBER ROUND");
		expect(chamber).toContain("HEAVY WOUND");

		// Switch alert when only the unselected gun needs attention
		w.guns.reloadStep[0] = RELOAD.none;
		w.guns.belt[0] = 565;
		w.guns.jam[1] = JAM.feed;
		expect(buildCockpitLines(snapshotOf(w)).join("\n")).toContain(
			"PRESS [E] FOR RIGHT GUN",
		);
	});

	test("hides belt row when ammo flag is off", () => {
		const w = createWorld(2, { mode: MODE.mission, flags: FLAG.jams });
		const text = buildCockpitLines(snapshotOf(w)).join("\n");
		expect(text).not.toContain("BELT");
		expect(text).toContain("UNLIMITED");
	});

	test("formats all pilot and crew callout intents", () => {
		for (const intent of [
			CALLOUT_INTENT.phaseClimb,
			CALLOUT_INTENT.phaseIngress,
			CALLOUT_INTENT.phaseBombRun,
			CALLOUT_INTENT.phaseBombsAway,
			CALLOUT_INTENT.phaseEgress,
			CALLOUT_INTENT.phaseRtb,
		]) {
			expect(formatCalloutText(SPEAKER.pilot, intent, 12, 0, 0)).toContain(
				"PILOT:",
			);
		}
		expect(
			formatCalloutText(SPEAKER.ballTurret, CALLOUT_INTENT.comingIn, 6, -1, 2),
		).toBe("BALL TURRET: TWO BANDITS, SIX O'CLOCK LOW, COMING IN");
		expect(
			formatCalloutText(SPEAKER.leftWaist, CALLOUT_INTENT.crossing, 7, 0, 1),
		).toBe("LEFT WAIST: ONE BANDIT, SEVEN O'CLOCK LEVEL, CROSSING");
		expect(
			formatCalloutText(SPEAKER.topTurret, CALLOUT_INTENT.passingOver, 6, 1, 1),
		).toBe("TOP TURRET: ONE BANDIT, SIX O'CLOCK HIGH, PASSING OVERHEAD");
	});
});
