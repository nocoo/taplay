import { FIGHTER_TYPES, ZONE_COUNT } from "../../content/fighters";
import { type LegState, PATTERNS } from "../../content/patterns";
import { DT, FIGHTER_AI, NERVE, SIM_HZ, WORLD } from "../../content/tunables";
import { clamp } from "../math";
import { nextFloat, nextRange, RNG } from "../rng";
import { TUNE } from "../tuning";
import { AI, DIR_NEXT_UID, HERMITE_STRIDE, STAT, type World } from "../world";

const LEG_STATE: Readonly<Record<LegState, number>> = {
	approach: AI.approach,
	setup: AI.setup,
	run: AI.run,
	break: AI.break,
};
const LEAVE_TICKS = Math.round(FIGHTER_AI.leaveSeconds * SIM_HZ);
const DEBRIS_TICKS = Math.round(FIGHTER_AI.debrisSeconds * SIM_HZ);
const DESPAWN2 = FIGHTER_AI.despawnRange * FIGHTER_AI.despawnRange;
const G = WORLD.gravity;
const AIR_Z = WORLD.bomberSpeed;
const kin = new Float64Array(3);

export function isAttacking(state: number): boolean {
	return (
		state === AI.approach ||
		state === AI.setup ||
		state === AI.run ||
		state === AI.reattack
	);
}

function jitter(w: World, span: number): number {
	return nextRange(w.rng, RNG.ai, -span, span);
}

function beginLeg(w: World, i: number, leg: number, state: number): void {
	const f = w.fighters;
	const spec = PATTERNS[f.pattern[i]].legs[leg];
	const m = f.mirror[i];
	const s = f.speed[i];
	const r = w.tuning[TUNE.patternRangeScale];
	const tx = m * (spec.to[0] * r + jitter(w, spec.jitter[0]));
	const ty = spec.to[1] * r + jitter(w, spec.jitter[1]);
	const tz = spec.to[2] * r + jitter(w, spec.jitter[2]);
	const tvx = m * spec.vel[0] * s;
	const tvy = spec.vel[1] * s;
	const tvz = spec.vel[2] * s;
	const px = f.px[i];
	const py = f.py[i];
	const pz = f.pz[i];
	const vx = f.vx[i];
	const vy = f.vy[i];
	const vz = f.vz[i];
	const h = f.hermite;
	const o = i * HERMITE_STRIDE;
	h[o] = px;
	h[o + 1] = py;
	h[o + 2] = pz;
	h[o + 3] = vx;
	h[o + 4] = vy;
	h[o + 5] = vz;
	h[o + 6] = tx;
	h[o + 7] = ty;
	h[o + 8] = tz;
	h[o + 9] = tvx;
	h[o + 10] = tvy;
	h[o + 11] = tvz;
	const dx = tx - px;
	const dy = ty - py;
	const dz = tz - pz;
	const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
	const avg = Math.max(
		FIGHTER_AI.legMinSpeed,
		(Math.sqrt(vx * vx + vy * vy + vz * vz) +
			Math.sqrt(tvx * tvx + tvy * tvy + tvz * tvz)) *
			0.5,
	);
	const seconds = clamp(
		dist / avg,
		FIGHTER_AI.legMinSeconds,
		FIGHTER_AI.legMaxSeconds,
	);
	f.legTicks[i] = Math.max(1, Math.round(seconds * SIM_HZ));
	f.legTick[i] = 0;
	f.leg[i] = leg;
	f.state[i] = state;
	f.stateTick[i] = 0;
}

function orient(w: World, i: number, ax: number, ay: number, az: number) {
	const f = w.fighters;
	const wx = f.vx[i];
	const wy = f.vy[i];
	const wz = f.vz[i] - AIR_Z;
	const speed = Math.sqrt(wx * wx + wy * wy + wz * wz);
	if (speed < 1e-6) return;
	const fx = wx / speed;
	const fy = wy / speed;
	const fz = wz / speed;
	let lx = ax;
	let ly = ay + G;
	let lz = az;
	const along = lx * fx + ly * fy + lz * fz;
	lx -= along * fx;
	ly -= along * fy;
	lz -= along * fz;
	let len = Math.sqrt(lx * lx + ly * ly + lz * lz);
	if (len < 1e-6) {
		lx = -fy * fx;
		ly = 1 - fy * fy;
		lz = -fy * fz;
		len = Math.sqrt(lx * lx + ly * ly + lz * lz);
	}
	f.fx[i] = fx;
	f.fy[i] = fy;
	f.fz[i] = fz;
	f.ux[i] = lx / len;
	f.uy[i] = ly / len;
	f.uz[i] = lz / len;
}

export function spawnFighter(
	w: World,
	typeIndex: number,
	patternIndex: number,
	mirror: number,
): number {
	const f = w.fighters;
	let i = 0;
	while (i < f.alive.length && f.alive[i] === 1) i++;
	if (i === f.alive.length) return -1;
	const type = FIGHTER_TYPES[typeIndex];
	const pattern = PATTERNS[patternIndex];
	const speed =
		(nextRange(w.rng, RNG.ai, type.airspeed[0], type.airspeed[1]) /
			FIGHTER_AI.referenceAirspeed) *
		w.tuning[TUNE.patternSpeedScale];
	const r = w.tuning[TUNE.patternRangeScale];
	const sp = pattern.spawn;
	const sj = pattern.spawnJitter;
	f.alive[i] = 1;
	f.uid[i] = w.director[DIR_NEXT_UID]++;
	f.type[i] = typeIndex;
	f.pattern[i] = patternIndex;
	f.mirror[i] = mirror;
	f.speed[i] = speed;
	f.px[i] = mirror * (sp[0] * r + jitter(w, sj[0]));
	f.py[i] = sp[1] * r + jitter(w, sj[1]);
	f.pz[i] = sp[2] * r + jitter(w, sj[2]);
	f.qx[i] = f.px[i];
	f.qy[i] = f.py[i];
	f.qz[i] = f.pz[i];
	f.vx[i] = mirror * pattern.spawnVel[0] * speed;
	f.vy[i] = pattern.spawnVel[1] * speed;
	f.vz[i] = pattern.spawnVel[2] * speed;
	f.nerve[i] = NERVE.start;
	f.damage.fill(0, i * ZONE_COUNT, (i + 1) * ZONE_COUNT);
	f.damageTotal[i] = 0;
	f.smoking[i] = 0;
	f.firing[i] = 0;
	f.fireTick[i] = 0;
	f.unopposedTicks[i] = 0;
	f.exposureDealt[i] = 0;
	f.minFireRange[i] = 1e9;
	f.lastOpposedTick[i] = 0;
	f.hitCockpit[i] = 0;
	f.spotted[i] = 0;
	f.spotReadyTick[i] = 0;
	beginLeg(w, i, 0, AI.approach);
	orient(w, i, 0, 0, 0);
	w.stats[STAT.spawned]++;
	return i;
}

export function beginBreak(w: World, i: number): void {
	const legs = PATTERNS[w.fighters.pattern[i]].legs;
	beginLeg(w, i, legs.length - 1, AI.break);
}

function hermiteAxis(
	p0: number,
	v0: number,
	p1: number,
	v1: number,
	s: number,
	span: number,
): void {
	const s2 = s * s;
	const s3 = s2 * s;
	const m0 = v0 * span;
	const m1 = v1 * span;
	kin[0] =
		(2 * s3 - 3 * s2 + 1) * p0 +
		(s3 - 2 * s2 + s) * m0 +
		(-2 * s3 + 3 * s2) * p1 +
		(s3 - s2) * m1;
	kin[1] =
		((6 * s2 - 6 * s) * (p0 - p1) +
			(3 * s2 - 4 * s + 1) * m0 +
			(3 * s2 - 2 * s) * m1) /
		span;
	kin[2] =
		((12 * s - 6) * (p0 - p1) + (6 * s - 4) * m0 + (6 * s - 2) * m1) /
		(span * span);
}

function endLeg(w: World, i: number): void {
	const f = w.fighters;
	if (f.state[i] === AI.break) {
		if (
			PATTERNS[f.pattern[i]].canReattack &&
			f.smoking[i] === 0 &&
			f.nerve[i] >= NERVE.reattackMin &&
			nextFloat(w.rng, RNG.ai) < NERVE.reattackChance
		) {
			beginLeg(w, i, 0, AI.reattack);
		} else {
			f.state[i] = AI.leave;
			f.stateTick[i] = 0;
		}
		return;
	}
	const next = f.leg[i] + 1;
	beginLeg(w, i, next, LEG_STATE[PATTERNS[f.pattern[i]].legs[next].state]);
}

function advanceLeg(w: World, i: number): void {
	const f = w.fighters;
	const tick = f.legTick[i] + 1;
	const ticks = f.legTicks[i];
	f.legTick[i] = tick;
	const s = tick / ticks;
	const span = ticks * DT;
	const h = f.hermite;
	const o = i * HERMITE_STRIDE;
	hermiteAxis(h[o], h[o + 3], h[o + 6], h[o + 9], s, span);
	f.px[i] = kin[0];
	f.vx[i] = kin[1];
	const ax = kin[2];
	hermiteAxis(h[o + 1], h[o + 4], h[o + 7], h[o + 10], s, span);
	f.py[i] = kin[0];
	f.vy[i] = kin[1];
	const ay = kin[2];
	hermiteAxis(h[o + 2], h[o + 5], h[o + 8], h[o + 11], s, span);
	f.pz[i] = kin[0];
	f.vz[i] = kin[1];
	orient(w, i, ax, ay, kin[2]);
	if (tick >= ticks) endLeg(w, i);
}

export function updateFighters(w: World): void {
	const f = w.fighters;
	for (let i = 0; i < f.alive.length; i++) {
		if (f.alive[i] === 0) continue;
		f.qx[i] = f.px[i];
		f.qy[i] = f.py[i];
		f.qz[i] = f.pz[i];
		const age = f.stateTick[i] + 1;
		f.stateTick[i] = age;
		const state = f.state[i];
		if (state === AI.destroyed || state === AI.leave) {
			if (state === AI.destroyed) f.vy[i] -= G * DT;
			f.px[i] += f.vx[i] * DT;
			f.py[i] += f.vy[i] * DT;
			f.pz[i] += f.vz[i] * DT;
			const r2 = f.px[i] * f.px[i] + f.py[i] * f.py[i] + f.pz[i] * f.pz[i];
			if (
				(state === AI.destroyed && age >= DEBRIS_TICKS) ||
				(state === AI.leave && (age >= LEAVE_TICKS || r2 > DESPAWN2))
			) {
				f.alive[i] = 0;
			}
		} else {
			advanceLeg(w, i);
		}
	}
}
