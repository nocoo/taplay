import { DT, GUN, SIM_HZ, WORLD } from "../../content/tunables";
import type { Bullets, World } from "../world";

export const BULLET_LIFE_TICKS = Math.round(GUN.lifeSeconds * SIM_HZ);
const MAX_RANGE2 = GUN.maxRange * GUN.maxRange;
const K = GUN.dragK;
const G = WORLD.gravity;
const AIR_Z = WORLD.bomberSpeed;

export function spawnBullet(
	w: World,
	gun: number,
	tracer: boolean,
	qx: number,
	qy: number,
	qz: number,
	vx: number,
	vy: number,
	vz: number,
	lead: number,
): number {
	const b = w.bullets;
	if (b.count >= b.px.length) return -1;
	const i = b.count++;
	b.qx[i] = qx;
	b.qy[i] = qy;
	b.qz[i] = qz;
	b.px[i] = qx + vx * lead;
	b.py[i] = qy + vy * lead;
	b.pz[i] = qz + vz * lead;
	b.vx[i] = vx;
	b.vy[i] = vy;
	b.vz[i] = vz;
	b.age[i] = 0;
	b.tracer[i] = tracer ? 1 : 0;
	b.gun[i] = gun;
	b.nerveMask[i] = 0;
	return i;
}

export function removeBullet(b: Bullets, i: number): void {
	const last = --b.count;
	if (i === last) return;
	b.px[i] = b.px[last];
	b.py[i] = b.py[last];
	b.pz[i] = b.pz[last];
	b.qx[i] = b.qx[last];
	b.qy[i] = b.qy[last];
	b.qz[i] = b.qz[last];
	b.vx[i] = b.vx[last];
	b.vy[i] = b.vy[last];
	b.vz[i] = b.vz[last];
	b.age[i] = b.age[last];
	b.tracer[i] = b.tracer[last];
	b.gun[i] = b.gun[last];
	b.nerveMask[i] = b.nerveMask[last];
}

export function integrateBullets(w: World): void {
	const b = w.bullets;
	for (let i = b.count - 1; i >= 0; i--) {
		const age = b.age[i] + 1;
		let vx = b.vx[i];
		let vy = b.vy[i];
		let vz = b.vz[i];
		const rz = vz - AIR_Z;
		const drag = K * Math.sqrt(vx * vx + vy * vy + rz * rz) * DT;
		vx -= drag * vx;
		vy -= drag * vy + G * DT;
		vz -= drag * rz;
		const px = b.px[i];
		const py = b.py[i];
		const pz = b.pz[i];
		b.qx[i] = px;
		b.qy[i] = py;
		b.qz[i] = pz;
		const nx = px + vx * DT;
		const ny = py + vy * DT;
		const nz = pz + vz * DT;
		if (age > BULLET_LIFE_TICKS || nx * nx + ny * ny + nz * nz > MAX_RANGE2) {
			removeBullet(b, i);
			continue;
		}
		b.px[i] = nx;
		b.py[i] = ny;
		b.pz[i] = nz;
		b.vx[i] = vx;
		b.vy[i] = vy;
		b.vz[i] = vz;
		b.age[i] = age;
	}
}
