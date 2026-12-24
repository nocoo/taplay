import { PATTERNS } from "../../content/patterns";
import { DIRECTOR, SIM_HZ } from "../../content/tunables";
import { nextFloat, nextRange, RNG } from "../rng";
import {
	AI,
	DIR_PHASE,
	DIR_TIMER,
	DIR_TO_SPAWN,
	DIR_WAVE,
	PHASE_BREATHER,
	PHASE_WAVE,
	STAT,
	type World,
} from "../world";
import { spawnFighter } from "./fighters-ai";

const PATTERN_WEIGHT_TOTAL = PATTERNS.reduce((sum, p) => sum + p.weight, 0);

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

function pickPattern(w: World): number {
	let roll = nextFloat(w.rng, RNG.director) * PATTERN_WEIGHT_TOTAL;
	for (let p = 0; p < PATTERNS.length - 1; p++) {
		roll -= PATTERNS[p].weight;
		if (roll < 0) return p;
	}
	return PATTERNS.length - 1;
}

export function updateDirector(w: World): void {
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
		const pattern = pickPattern(w);
		const mirror = nextFloat(w.rng, RNG.director) < 0.5 ? -1 : 1;
		if (spawnFighter(w, 0, pattern, mirror) < 0) return;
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
