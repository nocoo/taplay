import { FIGHTER_TYPES } from "../content/fighters";
import { PATTERNS } from "../content/patterns";
import { DT, ENEMY_FIRE, MISSION_PHASE_NAMES } from "../content/tunables";
import {
	FLAG,
	formatFlags,
	hasFlag,
	MIS_END_TICK,
	MIS_OUTCOME,
	MIS_PHASE,
	OUTCOME,
	type Snapshot,
	STAT,
	WOUND,
} from "../sim/snapshot";

export interface DebriefReport {
	outcome: "victory" | "kia";
	headline: string;
	subtitle: string;
	combatLines: string[];
	gunneryLines: string[];
	statusLines: string[];
	causeHeading: string;
	causeLines: string[];
}

function formatTime(ticks: number): string {
	const total = Math.max(0, Math.round(ticks * DT));
	const mm = Math.floor(total / 60)
		.toString()
		.padStart(2, "0");
	const ss = (total % 60).toString().padStart(2, "0");
	return `${mm}:${ss}`;
}

function woundLabel(wound: number): string {
	if (wound >= WOUND.kia) return "KILLED IN ACTION";
	if (wound === WOUND.heavy) return "HEAVY WOUND";
	if (wound === WOUND.light) return "LIGHT WOUND";
	return "UNSCATHED";
}

function woundResultTag(wound: number): string {
	if (wound >= WOUND.kia) return " → FATAL";
	if (wound === WOUND.heavy) return " → HEAVY WOUND";
	if (wound === WOUND.light) return " → LIGHT WOUND";
	return "";
}

function elevationWord(e: number): string {
	if (e > 0) return "HIGH";
	if (e < 0) return "LOW";
	return "LEVEL";
}

export function buildDebriefReport(s: Snapshot, debug: boolean): DebriefReport {
	const kia = s.mission[MIS_OUTCOME] === OUTCOME.kia;
	const endTick = s.mission[MIS_END_TICK] || s.tick;
	const phaseName = MISSION_PHASE_NAMES[s.mission[MIS_PHASE]] ?? "MISSION";
	const parts = [
		`FLIGHT ${formatTime(endTick)}`,
		`PHASE ${phaseName}`,
		`MECHANICS ${formatFlags(s.flags)}`,
	];
	if (debug) parts.push(`SEED ${s.seed}`);

	const shots = s.stats[STAT.shots];
	const hits = s.stats[STAT.hits];
	const accuracy = shots > 0 ? ((hits / shots) * 100).toFixed(1) : "0.0";
	const combatLines = [
		`KILLS           ${s.stats[STAT.kills]}  (BF 109 G: ${s.stats[STAT.killsBf109]} · FW 190 A: ${s.stats[STAT.killsFw190]})`,
		`DAMAGED         ${s.stats[STAT.damaged]}`,
		`ABORTED         ${s.stats[STAT.aborted]}`,
		`ENGAGED         ${s.stats[STAT.spawned]}`,
	];
	const gunneryLines = [
		`SHOTS / HITS    ${shots} / ${hits}  (${accuracy}%)`,
		`NEAR MISSES     ${s.stats[STAT.nearMisses]}`,
		`BARRELS         L ${s.guns.barrel[0] ? "BURNT" : "OK"} · R ${s.guns.barrel[1] ? "BURNT" : "OK"}`,
	];
	if (hasFlag(s.flags, FLAG.ammo)) {
		gunneryLines.push(
			`RELOADS         ${s.stats[STAT.reloads]}  (SPARE CANS LEFT: ${s.gunner.spareCans[0]})`,
		);
	}
	if (hasFlag(s.flags, FLAG.jams)) {
		gunneryLines.push(
			`JAMS            ${s.stats[STAT.jams]}  (CLEARED: ${s.stats[STAT.jamsCleared]})`,
		);
	}

	const fireOn = hasFlag(s.flags, FLAG.enemyFire);
	const statusLines = [
		`GUNNER          ${woundLabel(s.gunner.wound[0])}`,
		`EXPOSURE        ${s.gunner.exposure[0].toFixed(2)} / ${ENEMY_FIRE.woundKia.toFixed(2)}${fireOn ? "" : "  (WOUNDS OFF)"}`,
	];

	const inc = s.incidents;
	const n = inc.count[0];
	const causeLines: string[] = [];
	let prevWound = 0;
	for (let i = 0; i < n; i++) {
		const type = FIGHTER_TYPES[inc.fighterType[i]]?.name ?? "FIGHTER";
		const pattern = PATTERNS[inc.pattern[i]]?.id ?? "A?";
		const clock = inc.clock[i];
		const elev = elevationWord(inc.elevation[i]);
		const range = Math.round(inc.minRange[i]);
		const unopp = (inc.unopposedTicks[i] * DT).toFixed(1);
		const exp = inc.exposure[i].toFixed(2);
		const wAfter = inc.woundAfter[i];
		const wTag = wAfter > prevWound ? woundResultTag(wAfter) : "";
		if (wAfter > prevWound) prevWound = wAfter;
		const headDown = inc.inCockpit[i] === 1 ? " · [HEAD DOWN]" : "";
		causeLines.push(
			`${i + 1}. ${type} · ${clock} O'CLOCK ${elev} (${pattern}) · ${range} M · ${unopp} S UNOPPOSED · +${exp}${wTag}${headDown}`,
		);
	}

	return {
		outcome: kia ? "kia" : "victory",
		headline: kia ? "KILLED IN ACTION" : "MISSION COMPLETE — RETURNED TO BASE",
		subtitle: parts.join(" · "),
		combatLines,
		gunneryLines,
		statusLines,
		causeHeading: kia
			? "CAUSE OF DEATH CHAIN"
			: causeLines.length > 0
				? "ENEMY FIRE RECEIVED"
				: "",
		causeLines,
	};
}
