import { PATTERN } from "../../content/patterns";
import {
	CALLOUT_INTENT,
	CREW,
	DEG,
	MISSION_PHASE,
	MOUNT,
	SIM_HZ,
	SPEAKER,
} from "../../content/tunables";
import { MODE } from "../config";
import { EV, emitEvent, packCalloutA, packCalloutB } from "../events";
import { bearingClock, elevationBand } from "../math";
import { nextRange, RNG } from "../rng";
import {
	CREW_BOMBS_CALLED,
	CREW_COOLDOWN,
	CREW_LAST_PHASE,
	MIS_PHASE,
	MIS_PHASE_TICK,
	type World,
} from "../world";
import { isAttacking } from "./fighters-ai";

const SPOT_RANGE2 = CREW.spotRange * CREW.spotRange;
const COOLDOWN_TICKS = Math.round(CREW.cooldownSeconds * SIM_HZ);
const CLIMB_CALLOUT_TICK = Math.round(CREW.climbCalloutSeconds * SIM_HZ);
const BOMBS_AWAY_TICK = Math.round(CREW.bombsAwaySeconds * SIM_HZ);
const HIGH_OUTSIDE_RAD = (MOUNT.elMaxDeg - 5) * DEG;
const LOW_OUTSIDE_RAD = (MOUNT.elMinDeg + 5) * DEG;

function emitCallout(
	w: World,
	speaker: number,
	intent: number,
	clock: number,
	elevation: number,
	count: number,
): void {
	emitEvent(
		w.events,
		EV.Callout,
		w.tick,
		packCalloutA(speaker, intent),
		packCalloutB(clock, elevation, count),
		0,
		0,
		0,
		0,
	);
	w.crew[CREW_COOLDOWN] = COOLDOWN_TICKS;
}

function phaseIntent(phase: number): number {
	if (phase === MISSION_PHASE.climb) return CALLOUT_INTENT.phaseClimb;
	if (phase === MISSION_PHASE.ingress) return CALLOUT_INTENT.phaseIngress;
	if (phase === MISSION_PHASE.bombRun) return CALLOUT_INTENT.phaseBombRun;
	if (phase === MISSION_PHASE.egress) return CALLOUT_INTENT.phaseEgress;
	return CALLOUT_INTENT.phaseRtb;
}

function fighterPriority(
	pattern: number,
	px: number,
	py: number,
	pz: number,
): number {
	const el = Math.atan2(py, Math.sqrt(px * px + pz * pz));
	if (
		(pattern === PATTERN.a2 && el > HIGH_OUTSIDE_RAD) ||
		(pattern === PATTERN.a3 && el < LOW_OUTSIDE_RAD)
	) {
		return 3;
	}
	if (
		pattern === PATTERN.a1 ||
		pattern === PATTERN.a2 ||
		pattern === PATTERN.a3
	) {
		return 2;
	}
	return 1;
}

function fighterIntent(pattern: number): number {
	if (pattern === PATTERN.a4) return CALLOUT_INTENT.passingOver;
	if (pattern === PATTERN.a5) return CALLOUT_INTENT.crossing;
	return CALLOUT_INTENT.comingIn;
}

function speakerFor(px: number, elev: number): number {
	if (elev > 0) return SPEAKER.topTurret;
	if (elev < 0) return SPEAKER.ballTurret;
	return px >= 0 ? SPEAKER.leftWaist : SPEAKER.rightWaist;
}

function clockNear(a: number, b: number): boolean {
	let diff = a - b;
	if (diff < 0) diff = -diff;
	return diff <= 1 || diff >= 11;
}

export function updateCrew(w: World): void {
	if (w.mode !== MODE.mission) return;
	const c = w.crew;
	const phase = w.mission[MIS_PHASE];
	const phaseTick = w.mission[MIS_PHASE_TICK];
	if (c[CREW_COOLDOWN] > 0) c[CREW_COOLDOWN]--;

	if (phase !== c[CREW_LAST_PHASE]) {
		if (phase !== MISSION_PHASE.climb || phaseTick >= CLIMB_CALLOUT_TICK) {
			c[CREW_LAST_PHASE] = phase;
			emitCallout(w, SPEAKER.pilot, phaseIntent(phase), 12, 0, 0);
			return;
		}
	}
	if (
		phase === MISSION_PHASE.bombRun &&
		c[CREW_BOMBS_CALLED] === 0 &&
		phaseTick >= BOMBS_AWAY_TICK
	) {
		c[CREW_BOMBS_CALLED] = 1;
		emitCallout(w, SPEAKER.pilot, CALLOUT_INTENT.phaseBombsAway, 12, 0, 0);
		return;
	}

	const f = w.fighters;
	let best = -1;
	let bestPriority = -1;
	let bestR2 = 1e18;
	for (let i = 0; i < f.alive.length; i++) {
		if (f.alive[i] === 0 || !isAttacking(f.state[i])) continue;
		const px = f.px[i];
		const py = f.py[i];
		const pz = f.pz[i];
		const r2 = px * px + py * py + pz * pz;
		if (f.spotted[i] === 0) {
			if (r2 > SPOT_RANGE2) continue;
			f.spotted[i] = 1;
			const delay = nextRange(
				w.rng,
				RNG.crew,
				CREW.delaySeconds[0],
				CREW.delaySeconds[1],
			);
			f.spotReadyTick[i] = w.tick + Math.round(delay * SIM_HZ);
		}
		if (f.spotted[i] !== 1 || w.tick < f.spotReadyTick[i]) continue;
		const prio = fighterPriority(f.pattern[i], px, py, pz);
		if (prio > bestPriority || (prio === bestPriority && r2 < bestR2)) {
			best = i;
			bestPriority = prio;
			bestR2 = r2;
		}
	}
	if (best < 0 || c[CREW_COOLDOWN] > 0) return;

	const bx = f.px[best];
	const by = f.py[best];
	const bz = f.pz[best];
	const clock = bearingClock(bx, bz);
	const elev = elevationBand(bx, by, bz);
	let count = 0;
	for (let i = 0; i < f.alive.length; i++) {
		if (f.alive[i] === 0 || f.spotted[i] !== 1 || w.tick < f.spotReadyTick[i]) {
			continue;
		}
		const ic = bearingClock(f.px[i], f.pz[i]);
		const ie = elevationBand(f.px[i], f.py[i], f.pz[i]);
		if (ie === elev && clockNear(ic, clock)) {
			f.spotted[i] = 2;
			count++;
		}
	}
	emitCallout(
		w,
		speakerFor(bx, elev),
		fighterIntent(f.pattern[best]),
		clock,
		elev,
		count,
	);
}
