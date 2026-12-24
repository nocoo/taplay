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
