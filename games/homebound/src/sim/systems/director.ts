import { FIGHTER_TYPE } from "../../content/fighters";
import { PATTERNS } from "../../content/patterns";
import {
	DIRECTOR,
	DT,
	MISSION,
	MISSION_PHASE,
	SIM_HZ,
} from "../../content/tunables";
import { MODE } from "../config";
import { EV, emitEvent } from "../events";
import { nextFloat, nextRange, RNG } from "../rng";
import {
	AI,
	DIR_PHASE,
	DIR_TIMER,
	DIR_TO_SPAWN,
	DIR_WAVE,
	MIS_END_TICK,
	MIS_OUTCOME,
	MIS_PHASE,
	MIS_PHASE_TICK,
	OUTCOME,
	PHASE_BREATHER,
	PHASE_WAVE,
	STAT,
	type World,
} from "../world";
import { beginBreak, isAttacking, spawnFighter } from "./fighters-ai";

const RANGE_PATTERN_WEIGHT_TOTAL = PATTERNS.reduce(
	(sum, p) => sum + p.weight,
	0,
);
const INGRESS_WEIGHT_TOTAL = MISSION.ingressPatternWeights.reduce(
	(sum, w) => sum + w,
	0,
);
const EGRESS_WEIGHT_TOTAL = MISSION.egressPatternWeights.reduce(
	(sum, w) => sum + w,
	0,
);
const PHASE_TICKS = MISSION.phaseSeconds.map((s) => Math.round(s * SIM_HZ));
const PHASE_CUTOFF_TICKS = Math.round(MISSION.phaseEndCutoffSeconds * SIM_HZ);

function ticks(seconds: number): number {
	return Math.round(seconds * SIM_HZ);
}

export function countThreats(w: World): number {
	const f = w.fighters;
	let n = 0;
	for (let i = 0; i < f.alive.length; i++) {
		if (
			f.alive[i] === 1 &&
			f.state[i] !== AI.leave &&
			f.state[i] !== AI.destroyed
		) {
			n++;
		}
	}
	return n;
}

function anyAlive(w: World): boolean {
	for (const alive of w.fighters.alive) {
		if (alive === 1) return true;
	}
	return false;
}

export function waveSize(wave: number, roll: number): number {
	const base = 1 + Math.floor((wave - 1) / DIRECTOR.growthEveryWaves);
	const extra = roll < DIRECTOR.extraFighterChance ? 1 : 0;
	return Math.min(DIRECTOR.maxThreats, base + extra);
}

function pickRangePattern(w: World): number {
	let roll = nextFloat(w.rng, RNG.director) * RANGE_PATTERN_WEIGHT_TOTAL;
	for (let p = 0; p < PATTERNS.length; p++) {
		const weight = PATTERNS[p].weight;
		if (weight <= 0) continue;
		roll -= weight;
		if (roll < 0) return p;
	}
	return 1;
}

function pickWeightedPattern(
	w: World,
	weights: readonly number[],
	total: number,
): number {
	let roll = nextFloat(w.rng, RNG.director) * total;
	for (let p = 0; p < weights.length - 1; p++) {
		roll -= weights[p];
		if (roll < 0) return p;
	}
	return weights.length - 1;
}

function breakAllAttackers(w: World): void {
	const f = w.fighters;
	for (let i = 0; i < f.alive.length; i++) {
		if (f.alive[i] === 1 && isAttacking(f.state[i])) {
			beginBreak(w, i);
		}
	}
}

function enterMissionPhase(w: World, phase: number): void {
	const m = w.mission;
	const d = w.director;
	m[MIS_PHASE] = phase;
	m[MIS_PHASE_TICK] = 0;
	d[DIR_TO_SPAWN] = 0;
	d[DIR_PHASE] = PHASE_BREATHER;
	emitEvent(w.events, EV.PhaseChanged, w.tick, phase, 0, 0, 0, 0, 0);
	if (phase === MISSION_PHASE.ingress) {
		w.directorBudget[0] = MISSION.ingressInitialBudget;
		d[DIR_TIMER] = ticks(MISSION.firstWaveDelaySeconds);
	} else if (phase === MISSION_PHASE.egress) {
		w.directorBudget[0] = MISSION.egressInitialBudget;
		d[DIR_TIMER] = ticks(MISSION.firstWaveDelaySeconds);
	} else if (phase === MISSION_PHASE.bombRun || phase === MISSION_PHASE.rtb) {
		w.directorBudget[0] = 0;
		breakAllAttackers(w);
	}
}

function updateRangeDirector(w: World): void {
	const d = w.director;
	if (d[DIR_PHASE] === PHASE_BREATHER) {
		d[DIR_TIMER]--;
		if (d[DIR_TIMER] > 0) return;
		d[DIR_WAVE]++;
		w.stats[STAT.waves]++;
		d[DIR_TO_SPAWN] = waveSize(d[DIR_WAVE], nextFloat(w.rng, RNG.director));
		d[DIR_PHASE] = PHASE_WAVE;
		d[DIR_TIMER] = 0;
	}
	if (d[DIR_TO_SPAWN] > 0) {
		if (d[DIR_TIMER] > 0) d[DIR_TIMER]--;
		if (d[DIR_TIMER] > 0 || countThreats(w) >= DIRECTOR.maxThreats) return;
		const pattern = pickRangePattern(w);
		const mirror = nextFloat(w.rng, RNG.director) < 0.5 ? -1 : 1;
		if (spawnFighter(w, FIGHTER_TYPE.bf109, pattern, mirror) < 0) return;
		d[DIR_TO_SPAWN]--;
		d[DIR_TIMER] = ticks(
			nextRange(
				w.rng,
				RNG.director,
				DIRECTOR.spawnGapSeconds[0],
				DIRECTOR.spawnGapSeconds[1],
			),
		);
		return;
	}
	if (!anyAlive(w)) {
		d[DIR_PHASE] = PHASE_BREATHER;
		d[DIR_TIMER] = ticks(
			nextRange(
				w.rng,
				RNG.director,
				DIRECTOR.breatherSeconds[0],
				DIRECTOR.breatherSeconds[1],
			),
		);
	}
}

function updateMissionDirector(w: World): void {
	const m = w.mission;
	const phase = m[MIS_PHASE];
	const elapsed = m[MIS_PHASE_TICK] + 1;
	m[MIS_PHASE_TICK] = elapsed;
	const duration = PHASE_TICKS[phase];
	if (elapsed >= duration) {
		if (phase >= MISSION_PHASE.rtb) {
			m[MIS_OUTCOME] = OUTCOME.victory;
			m[MIS_END_TICK] = w.tick;
			return;
		}
		enterMissionPhase(w, phase + 1);
		return;
	}
	if (phase !== MISSION_PHASE.ingress && phase !== MISSION_PHASE.egress) {
		return;
	}
	const isEgress = phase === MISSION_PHASE.egress;
	const rate = isEgress
		? MISSION.egressBudgetPerMin
		: MISSION.ingressBudgetPerMin;
	const maxThreats = isEgress
		? MISSION.egressMaxThreats
		: MISSION.ingressMaxThreats;
	const maxBudget = maxThreats * 1.4;
	const budget = Math.min(maxBudget, w.directorBudget[0] + (rate / 60) * DT);
	w.directorBudget[0] = budget;

	const remaining = duration - elapsed;
	const d = w.director;
	if (d[DIR_PHASE] === PHASE_BREATHER) {
		if (d[DIR_TIMER] > 0) {
			d[DIR_TIMER]--;
			return;
		}
		if (remaining < PHASE_CUTOFF_TICKS || budget < 0.8) return;
		d[DIR_WAVE]++;
		w.stats[STAT.waves]++;
		const extra = nextFloat(w.rng, RNG.director) < 0.35 ? 1 : 0;
		const desired = Math.min(maxThreats, (isEgress ? 3 : 2) + extra);
		d[DIR_TO_SPAWN] = desired;
		d[DIR_PHASE] = PHASE_WAVE;
		d[DIR_TIMER] = 0;
	}
	if (d[DIR_TO_SPAWN] > 0) {
		if (remaining < PHASE_CUTOFF_TICKS) {
			d[DIR_TO_SPAWN] = 0;
			return;
		}
		if (d[DIR_TIMER] > 0) d[DIR_TIMER]--;
		if (d[DIR_TIMER] > 0 || countThreats(w) >= maxThreats) return;
		if (w.directorBudget[0] < 0.4) {
			d[DIR_TO_SPAWN] = 0;
			return;
		}
		const pattern = isEgress
			? pickWeightedPattern(
					w,
					MISSION.egressPatternWeights,
					EGRESS_WEIGHT_TOTAL,
				)
			: pickWeightedPattern(
					w,
					MISSION.ingressPatternWeights,
					INGRESS_WEIGHT_TOTAL,
				);
		const fwChance = isEgress
			? MISSION.egressFw190Chance
			: MISSION.ingressFw190Chance;
		const type =
			nextFloat(w.rng, RNG.director) < fwChance
				? FIGHTER_TYPE.fw190
				: FIGHTER_TYPE.bf109;
		const mirror = nextFloat(w.rng, RNG.director) < 0.5 ? -1 : 1;
		if (spawnFighter(w, type, pattern, mirror) < 0) return;
		const cost =
			PATTERNS[pattern].threatCost *
			(type === FIGHTER_TYPE.fw190 ? MISSION.fw190CostMult : 1);
		w.directorBudget[0] = Math.max(0, w.directorBudget[0] - cost);
		d[DIR_TO_SPAWN]--;
		d[DIR_TIMER] = ticks(
			nextRange(
				w.rng,
				RNG.director,
				MISSION.spawnGapSeconds[0],
				MISSION.spawnGapSeconds[1],
			),
		);
		return;
	}
	if (!anyAlive(w)) {
		d[DIR_PHASE] = PHASE_BREATHER;
		d[DIR_TIMER] = ticks(
			nextRange(
				w.rng,
				RNG.director,
				MISSION.breatherSeconds[0],
				MISSION.breatherSeconds[1],
			),
		);
	}
}

export function updateDirector(w: World): void {
	if (w.mode === MODE.mission) updateMissionDirector(w);
	else updateRangeDirector(w);
}
