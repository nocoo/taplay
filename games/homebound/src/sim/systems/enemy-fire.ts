import {
	CAPACITY,
	DEG,
	DT,
	ENEMY_FIRE,
	MIL,
	SIM_HZ,
} from "../../content/tunables";
import { FLAG, hasFlag, MODE } from "../config";
import { EV, emitEvent } from "../events";
import { bearingClock, detCos, detSin, elevationBand } from "../math";
import {
	AI,
	MIS_END_TICK,
	MIS_OUTCOME,
	OUTCOME,
	WOUND,
	type World,
} from "../world";
import { isAttacking } from "./fighters-ai";

const TAIL_AZ_RAD = ENEMY_FIRE.tailAzDeg * DEG;
const TAIL_EL_RAD = ENEMY_FIRE.tailElDeg * DEG;
const COS_FIRE_CONE = detCos(ENEMY_FIRE.coneDeg * DEG);
const TAN_TAIL_AZ = detSin(TAIL_AZ_RAD) / detCos(TAIL_AZ_RAD);
const TAN_TAIL_EL = detSin(TAIL_EL_RAD) / detCos(TAIL_EL_RAD);
const FIRE_EVENT_TICKS = Math.max(
	1,
	Math.round(ENEMY_FIRE.fireEventSeconds * SIM_HZ),
);
const NEAR_MISS_TICKS = Math.max(
	1,
	Math.round(ENEMY_FIRE.nearMissEventSeconds * SIM_HZ),
);
const OPPOSED_TICKS = Math.round(ENEMY_FIRE.opposedWindowSeconds * SIM_HZ);
const WALK_ON_TICKS = Math.round(ENEMY_FIRE.walkOnSeconds * SIM_HZ);

function resetFirePass(w: World, i: number): void {
	const f = w.fighters;
	f.fireTick[i] = 0;
	f.unopposedTicks[i] = 0;
	f.exposureDealt[i] = 0;
	f.minFireRange[i] = 1e9;
	f.hitCockpit[i] = 0;
}

function flushIncident(w: World, i: number, woundAfter: number): void {
	const f = w.fighters;
	if (f.exposureDealt[i] < ENEMY_FIRE.minIncidentExposure) {
		resetFirePass(w, i);
		return;
	}
	const inc = w.incidents;
	const n = inc.count[0];
	if (n < CAPACITY.incidents) {
		inc.count[0] = n + 1;
		inc.tick[n] = w.tick;
		inc.fighterType[n] = f.type[i];
		inc.pattern[n] = f.pattern[i];
		inc.clock[n] = bearingClock(f.px[i], f.pz[i]);
		inc.elevation[n] = elevationBand(f.px[i], f.py[i], f.pz[i]);
		inc.minRange[n] = f.minFireRange[i];
		inc.fireTicks[n] = f.fireTick[i];
		inc.unopposedTicks[n] = f.unopposedTicks[i];
		inc.exposure[n] = f.exposureDealt[i];
		inc.woundAfter[n] = woundAfter;
		inc.inCockpit[n] = f.hitCockpit[i];
	}
	resetFirePass(w, i);
}

function flushAllIncidents(w: World, killerSlot: number): void {
	const f = w.fighters;
	const wound = w.gunner.wound[0];
	for (let j = 0; j < f.alive.length; j++) {
		if (j === killerSlot) continue;
		if (f.exposureDealt[j] >= ENEMY_FIRE.minIncidentExposure) {
			flushIncident(w, j, wound);
		}
	}
	if (killerSlot >= 0) flushIncident(w, killerSlot, WOUND.kia);
}

function woundForExposure(exposure: number): number {
	if (exposure >= ENEMY_FIRE.woundKia) return WOUND.kia;
	if (exposure >= ENEMY_FIRE.woundHeavy) return WOUND.heavy;
	if (exposure >= ENEMY_FIRE.woundLight) return WOUND.light;
	return WOUND.none;
}

function updateWoundSway(w: World): void {
	const g = w.gunner;
	if (g.wound[0] < WOUND.light) {
		g.swayAz[0] = 0;
		g.swayEl[0] = 0;
		return;
	}
	const t = w.tick * DT;
	const amp = ENEMY_FIRE.woundJitterMil * MIL;
	g.swayAz[0] = amp * (0.62 * detSin(t * 7.3) + 0.38 * detSin(t * 17.1 + 1.2));
	g.swayEl[0] =
		amp * (0.62 * detCos(t * 6.7 + 0.5) + 0.38 * detSin(t * 15.9 + 2.4));
}

export function updateEnemyFire(w: World): void {
	updateWoundSway(w);
	const canWound = hasFlag(w.flags, FLAG.enemyFire);
	const canShoot = w.mode === MODE.mission || canWound;
	const f = w.fighters;
	const g = w.gunner;
	for (let i = 0; i < f.alive.length; i++) {
		if (
			f.alive[i] === 0 ||
			f.state[i] === AI.destroyed ||
			!isAttacking(f.state[i])
		) {
			if (f.exposureDealt[i] > 0) flushIncident(w, i, g.wound[0]);
			f.firing[i] = 0;
			continue;
		}
		if (!canShoot) {
			f.firing[i] = 0;
			continue;
		}
		const px = f.px[i];
		const py = f.py[i];
		const pz = f.pz[i];
		const r2 = px * px + py * py + pz * pz;
		if (
			r2 >= ENEMY_FIRE.maxRange * ENEMY_FIRE.maxRange ||
			r2 <= ENEMY_FIRE.minRange * ENEMY_FIRE.minRange
		) {
			if (f.firing[i] === 1 && f.exposureDealt[i] > 0) {
				flushIncident(w, i, g.wound[0]);
			}
			f.firing[i] = 0;
			continue;
		}
		const r = Math.sqrt(r2);
		const dot = -(f.fx[i] * px + f.fy[i] * py + f.fz[i] * pz) / r;
		if (dot < COS_FIRE_CONE) {
			if (f.firing[i] === 1 && f.exposureDealt[i] > 0) {
				flushIncident(w, i, g.wound[0]);
			}
			f.firing[i] = 0;
			continue;
		}
		f.firing[i] = 1;
		const ft = f.fireTick[i];
		f.fireTick[i] = ft + 1;
		if (ft % FIRE_EVENT_TICKS === 0) {
			emitEvent(w.events, EV.EnemyFiring, w.tick, i, 0, px, py, pz, r);
		}
		if (pz <= 0) continue;
		const horiz = Math.sqrt(px * px + pz * pz);
		if (Math.abs(px) > pz * TAN_TAIL_AZ || Math.abs(py) > horiz * TAN_TAIL_EL) {
			continue;
		}
		if (r < f.minFireRange[i]) f.minFireRange[i] = r;
		if (g.viewBlend[0] >= 0.5) f.hitCockpit[i] = 1;
		const lastOpp = f.lastOpposedTick[i];
		const opposed = lastOpp !== 0 && w.tick + 1 - lastOpp <= OPPOSED_TICKS;
		if (!opposed) f.unopposedTicks[i]++;
		if ((ft + i * 7) % NEAR_MISS_TICKS === 0) {
			emitEvent(w.events, EV.NearMiss, w.tick, i, 0, px, py, pz, r);
		}
		if (ft < WALK_ON_TICKS) continue;
		const mult = opposed ? ENEMY_FIRE.opposedFactor : 1;
		const dExp =
			ENEMY_FIRE.exposureRate * Math.sqrt(ENEMY_FIRE.maxRange / r) * mult * DT;
		const exp = g.exposure[0] + dExp;
		g.exposure[0] = exp;
		f.exposureDealt[i] += dExp;
		if (!canWound) continue;
		while (exp >= g.nextTailHit[0]) {
			g.nextTailHit[0] += ENEMY_FIRE.tailHitStep;
			const crack = g.cracks[0];
			if (crack < ENEMY_FIRE.maxCracks) g.cracks[0] = crack + 1;
			emitEvent(w.events, EV.TailHit, w.tick, crack, i, px, py, pz, exp);
		}
		const nextWound = woundForExposure(exp);
		if (nextWound > g.wound[0]) {
			g.wound[0] = nextWound;
			emitEvent(
				w.events,
				EV.GunnerWounded,
				w.tick,
				nextWound,
				i,
				px,
				py,
				pz,
				exp,
			);
			if (nextWound === WOUND.kia) {
				flushAllIncidents(w, i);
				if (w.mode === MODE.mission) {
					w.mission[MIS_OUTCOME] = OUTCOME.kia;
					w.mission[MIS_END_TICK] = w.tick;
				}
				return;
			}
		}
	}
}
