import {
	FIGHTER_TYPE,
	FIGHTER_TYPES,
	ZONE,
	ZONE_COUNT,
} from "../../content/fighters";
import { PATTERNS } from "../../content/patterns";
import { CAPACITY, GUN, NERVE } from "../../content/tunables";
import { DESTROYED_BY_TOTAL, EV, emitEvent } from "../events";
import { TUNE } from "../tuning";
import { AI, STAT, type World } from "../world";
import { removeBullet } from "./ballistics";
import { beginBreak, isAttacking } from "./fighters-ai";

const centers = new Float64Array(CAPACITY.fighters * ZONE_COUNT * 3);
const collidable = new Uint8Array(CAPACITY.fighters);

function prepareSpheres(w: World): void {
	const f = w.fighters;
	for (let i = 0; i < f.alive.length; i++) {
		collidable[i] = f.alive[i] === 1 && f.state[i] !== AI.destroyed ? 1 : 0;
		if (collidable[i] === 0) continue;
		const fx = f.fx[i];
		const fy = f.fy[i];
		const fz = f.fz[i];
		const ux = f.ux[i];
		const uy = f.uy[i];
		const uz = f.uz[i];
		const rx = fy * uz - fz * uy;
		const ry = fz * ux - fx * uz;
		const rz = fx * uy - fy * ux;
		const spheres = FIGHTER_TYPES[f.type[i]].spheres;
		for (let z = 0; z < ZONE_COUNT; z++) {
			const so = z * 4;
			const co = (i * ZONE_COUNT + z) * 3;
			const a = spheres[so];
			const b = spheres[so + 1];
			const c = spheres[so + 2];
			centers[co] = fx * a + rx * b + ux * c;
			centers[co + 1] = fy * a + ry * b + uy * c;
			centers[co + 2] = fz * a + rz * b + uz * c;
		}
	}
}

function abortAttack(w: World, i: number): void {
	const f = w.fighters;
	beginBreak(w, i);
	emitEvent(
		w.events,
		EV.FighterAborted,
		w.tick,
		i,
		0,
		f.px[i],
		f.py[i],
		f.pz[i],
		0,
	);
	w.stats[STAT.aborted]++;
}

function shakeNerve(w: World, i: number, amount: number): void {
	const f = w.fighters;
	if (!PATTERNS[f.pattern[i]].canAbort) return;
	f.nerve[i] -= amount;
	if (f.nerve[i] < NERVE.abortBelow && isAttacking(f.state[i])) {
		abortAttack(w, i);
	}
}

function destroy(w: World, i: number, cause: number): void {
	const f = w.fighters;
	f.state[i] = AI.destroyed;
	f.stateTick[i] = 0;
	collidable[i] = 0;
	emitEvent(
		w.events,
		EV.FighterDestroyed,
		w.tick,
		i,
		cause,
		f.px[i],
		f.py[i],
		f.pz[i],
		0,
	);
	w.stats[STAT.kills]++;
	if (f.type[i] === FIGHTER_TYPE.fw190) w.stats[STAT.killsFw190]++;
	else w.stats[STAT.killsBf109]++;
}

function applyHit(
	w: World,
	i: number,
	zone: number,
	damage: number,
	x: number,
	y: number,
	z: number,
): void {
	const f = w.fighters;
	const type = FIGHTER_TYPES[f.type[i]];
	const k = type.durability;
	const o = i * ZONE_COUNT + zone;
	f.damage[o] += damage;
	f.damageTotal[i] += damage;
	f.lastOpposedTick[i] = w.tick + 1;
	w.stats[STAT.hits]++;
	emitEvent(w.events, EV.BulletHit, w.tick, i, zone, x, y, z, damage);
	if (zone !== ZONE.engine && f.damage[o] >= type.zoneHits[zone] * k) {
		destroy(w, i, zone);
		return;
	}
	if (f.damageTotal[i] >= type.totalHits * k) {
		destroy(w, i, DESTROYED_BY_TOTAL);
		return;
	}
	if (
		zone === ZONE.engine &&
		f.smoking[i] === 0 &&
		f.damage[o] >= type.zoneHits[ZONE.engine] * k
	) {
		f.smoking[i] = 1;
		w.stats[STAT.damaged]++;
		emitEvent(
			w.events,
			EV.FighterDamaged,
			w.tick,
			i,
			0,
			f.px[i],
			f.py[i],
			f.pz[i],
			0,
		);
		if (isAttacking(f.state[i])) beginBreak(w, i);
		return;
	}
	shakeNerve(w, i, NERVE.hit);
}

export function resolveHits(w: World): void {
	const b = w.bullets;
	const f = w.fighters;
	const hitboxScale = w.tuning[TUNE.hitboxScale];
	const nearRadius = w.tuning[TUNE.nearMissRadius];
	const near2 = nearRadius * nearRadius;
	const nearNerve = w.tuning[TUNE.nearMissNerve];
	prepareSpheres(w);
	for (let bi = b.count - 1; bi >= 0; bi--) {
		let bestT = 2;
		let bestF = -1;
		let bestZ = -1;
		let near = 0;
		const mask = b.nerveMask[bi];
		for (let fi = 0; fi < collidable.length; fi++) {
			if (collidable[fi] === 0) continue;
			const ax = b.qx[bi] - f.qx[fi];
			const ay = b.qy[bi] - f.qy[fi];
			const az = b.qz[bi] - f.qz[fi];
			const dx = b.px[bi] - f.px[fi] - ax;
			const dy = b.py[bi] - f.py[fi] - ay;
			const dz = b.pz[bi] - f.pz[fi] - az;
			const dd = dx * dx + dy * dy + dz * dz;
			const ad = ax * dx + ay * dy + az * dz;
			let t = dd > 0 ? -ad / dd : 0;
			t = t < 0 ? 0 : t > 1 ? 1 : t;
			const cx = ax + dx * t;
			const cy = ay + dy * t;
			const cz = az + dz * t;
			const closest2 = cx * cx + cy * cy + cz * cz;
			if (closest2 > near2) continue;
			if ((mask & (1 << fi)) === 0) near |= 1 << fi;
			const bound = FIGHTER_TYPES[f.type[fi]].boundRadius * hitboxScale;
			if (closest2 > bound * bound || dd === 0) continue;
			const spheres = FIGHTER_TYPES[f.type[fi]].spheres;
			for (let z = 0; z < ZONE_COUNT; z++) {
				const co = (fi * ZONE_COUNT + z) * 3;
				const ox = ax - centers[co];
				const oy = ay - centers[co + 1];
				const oz = az - centers[co + 2];
				const r = spheres[z * 4 + 3] * hitboxScale;
				const c = ox * ox + oy * oy + oz * oz - r * r;
				const half = ox * dx + oy * dy + oz * dz;
				let hit = -1;
				if (c <= 0) {
					hit = 0;
				} else {
					const disc = half * half - dd * c;
					if (disc >= 0) hit = (-half - Math.sqrt(disc)) / dd;
				}
				if (hit >= 0 && hit <= 1 && hit < bestT) {
					bestT = hit;
					bestF = fi;
					bestZ = z;
				}
			}
		}
		if (near !== 0) {
			for (let fi = 0; fi < collidable.length; fi++) {
				if ((near & (1 << fi)) === 0 || fi === bestF) continue;
				if (collidable[fi] === 0) continue;
				w.stats[STAT.nearMisses]++;
				shakeNerve(w, fi, nearNerve);
			}
		}
		if (bestF >= 0) {
			const tracer = b.tracer[bi] === 1;
			applyHit(
				w,
				bestF,
				bestZ,
				tracer ? GUN.tracerDamage : GUN.damage,
				b.qx[bi] + (b.px[bi] - b.qx[bi]) * bestT,
				b.qy[bi] + (b.py[bi] - b.qy[bi]) * bestT,
				b.qz[bi] + (b.pz[bi] - b.qz[bi]) * bestT,
			);
			removeBullet(b, bi);
		} else {
			b.nerveMask[bi] = mask | near;
		}
	}
}
