import { CREW, DEG } from "../content/tunables";

const RAD_TO_DEG = 180 / Math.PI;
const HIGH_EL_RAD = CREW.highElDeg * DEG;
const LOW_EL_RAD = CREW.lowElDeg * DEG;

export function clamp(value: number, lo: number, hi: number): number {
	return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

export function mountBasis(az: number, el: number, out: Float64Array): void {
	const sa = Math.sin(az);
	const ca = Math.cos(az);
	const se = Math.sin(el);
	const ce = Math.cos(el);
	out[0] = sa * ce;
	out[1] = se;
	out[2] = ca * ce;
	out[3] = ca;
	out[4] = 0;
	out[5] = -sa;
	out[6] = -se * sa;
	out[7] = ce;
	out[8] = -se * ca;
}

export function bearingClock(x: number, z: number): number {
	let deg = Math.atan2(-x, -z) * RAD_TO_DEG;
	if (deg < 0) deg += 360;
	const hour = Math.round(deg / 30) % 12;
	return hour === 0 ? 12 : hour;
}

export function elevationBand(x: number, y: number, z: number): number {
	const el = Math.atan2(y, Math.sqrt(x * x + z * z));
	if (el > HIGH_EL_RAD) return 1;
	if (el < LOW_EL_RAD) return -1;
	return 0;
}
