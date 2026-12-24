import { mountBasis } from "../../sim/snapshot";

export interface Camera {
	readonly basis: Float64Array;
	cx: number;
	cy: number;
	focal: number;
	near: number;
}

export function createCamera(): Camera {
	return { basis: new Float64Array(9), cx: 0, cy: 0, focal: 1, near: 0.5 };
}

export function aimCamera(
	cam: Camera,
	az: number,
	el: number,
	width: number,
	height: number,
	fovRad: number,
): void {
	mountBasis(az, el, cam.basis);
	cam.cx = width / 2;
	cam.cy = height / 2;
	cam.focal = width / 2 / Math.tan(fovRad / 2);
}

export function cameraDepth(cam: Camera, x: number, y: number, z: number) {
	const b = cam.basis;
	return x * b[0] + y * b[1] + z * b[2];
}

export function projectPoint(
	cam: Camera,
	x: number,
	y: number,
	z: number,
	out: Float64Array,
): boolean {
	const b = cam.basis;
	const depth = x * b[0] + y * b[1] + z * b[2];
	if (depth < cam.near) return false;
	const s = cam.focal / depth;
	out[0] = cam.cx + (x * b[3] + y * b[4] + z * b[5]) * s;
	out[1] = cam.cy - (x * b[6] + y * b[7] + z * b[8]) * s;
	out[2] = depth;
	return true;
}

export function projectSegment(
	cam: Camera,
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
	out: Float64Array,
): boolean {
	const b = cam.basis;
	const da = ax * b[0] + ay * b[1] + az * b[2];
	const db = bx * b[0] + by * b[1] + bz * b[2];
	const near = cam.near;
	if (da < near && db < near) return false;
	let x0 = ax;
	let y0 = ay;
	let z0 = az;
	let x1 = bx;
	let y1 = by;
	let z1 = bz;
	if (da < near) {
		const t = (near - da) / (db - da);
		x0 = ax + (bx - ax) * t;
		y0 = ay + (by - ay) * t;
		z0 = az + (bz - az) * t;
	} else if (db < near) {
		const t = (near - db) / (da - db);
		x1 = bx + (ax - bx) * t;
		y1 = by + (ay - by) * t;
		z1 = bz + (az - bz) * t;
	}
	const d0 = Math.max(x0 * b[0] + y0 * b[1] + z0 * b[2], near);
	const d1 = Math.max(x1 * b[0] + y1 * b[1] + z1 * b[2], near);
	const s0 = cam.focal / d0;
	const s1 = cam.focal / d1;
	out[0] = cam.cx + (x0 * b[3] + y0 * b[4] + z0 * b[5]) * s0;
	out[1] = cam.cy - (x0 * b[6] + y0 * b[7] + z0 * b[8]) * s0;
	out[2] = cam.cx + (x1 * b[3] + y1 * b[4] + z1 * b[5]) * s1;
	out[3] = cam.cy - (x1 * b[6] + y1 * b[7] + z1 * b[8]) * s1;
	return true;
}
