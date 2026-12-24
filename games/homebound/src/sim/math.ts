import { CREW, DEG } from "../content/tunables";

const RAD_TO_DEG = 180 / Math.PI;
const INV_HALF_PI = 2 / Math.PI;
// 3-part Cody-Waite split of pi/2 (PIO2_1: 31 sig bits, PIO2_2: 32 sig bits,
// exact products for |x| < ~3.29e6 rad) for bit-exact reduction across engines.
const PIO2_1 = 1.5707963267341256;
const PIO2_2 = 6.077100506303966e-11;
const PIO2_3 = 2.0222662487959506e-21;
const HIGH_EL_RAD = CREW.highElDeg * DEG;
const LOW_EL_RAD = CREW.lowElDeg * DEG;

function polySin(t: number): number {
	const t2 = t * t;
	return (
		t *
		(1 +
			t2 *
				(-1 / 6 +
					t2 *
						(1 / 120 +
							t2 *
								(-1 / 5040 +
									t2 *
										(1 / 362880 +
											t2 *
												(-1 / 39916800 +
													t2 * (1 / 6227020800 - t2 / 1307674368000)))))))
	);
}

function polyCos(t: number): number {
	const t2 = t * t;
	return (
		1 +
		t2 *
			(-0.5 +
				t2 *
					(1 / 24 +
						t2 *
							(-1 / 720 +
								t2 *
									(1 / 40320 +
										t2 *
											(-1 / 3628800 +
												t2 *
													(1 / 479001600 +
														t2 * (-1 / 87178291200 + t2 / 20922789888000)))))))
	);
}

export function detSin(x: number): number {
	if (x === 0) return x;
	const q = Math.round(x * INV_HALF_PI);
	const t = x - q * PIO2_1 - q * PIO2_2 - q * PIO2_3;
	const quad = q & 3;
	if (quad === 0) return polySin(t);
	if (quad === 1) return polyCos(t);
	if (quad === 2) return -polySin(t);
	return -polyCos(t);
}

export function detCos(x: number): number {
	const q = Math.round(x * INV_HALF_PI);
	const t = x - q * PIO2_1 - q * PIO2_2 - q * PIO2_3;
	const quad = q & 3;
	if (quad === 0) return polyCos(t);
	if (quad === 1) return -polySin(t);
	if (quad === 2) return -polyCos(t);
	return polySin(t);
}

export function clamp(value: number, lo: number, hi: number): number {
	return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

export function mountBasis(az: number, el: number, out: Float64Array): void {
	const sa = detSin(az);
	const ca = detCos(az);
	const se = detSin(el);
	const ce = detCos(el);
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
