export const RNG = {
	director: 0,
	ai: 1,
	damage: 2,
	jam: 3,
	crew: 4,
} as const;

export type RngStream = (typeof RNG)[keyof typeof RNG];

export const RNG_STREAMS = 5;
const GOLDEN = 0x9e3779b9;

export function createRngState(): Uint32Array {
	return new Uint32Array(RNG_STREAMS * 4);
}

export function seedRng(state: Uint32Array, seed: number): void {
	for (let s = 0; s < RNG_STREAMS; s++) {
		let z = (seed ^ Math.imul(s + 1, GOLDEN)) | 0;
		for (let k = 0; k < 4; k++) {
			z = (z + GOLDEN) | 0;
			let t = z ^ (z >>> 16);
			t = Math.imul(t, 0x21f0aaad);
			t ^= t >>> 15;
			t = Math.imul(t, 0x735a2d97);
			t ^= t >>> 15;
			state[s * 4 + k] = t >>> 0;
		}
		for (let k = 0; k < 12; k++) nextU32(state, s as RngStream);
	}
}

export function nextU32(state: Uint32Array, stream: RngStream): number {
	const o = stream * 4;
	let a = state[o] | 0;
	let b = state[o + 1] | 0;
	let c = state[o + 2] | 0;
	let d = state[o + 3] | 0;
	const t = (((a + b) | 0) + d) | 0;
	d = (d + 1) | 0;
	a = b ^ (b >>> 9);
	b = (c + (c << 3)) | 0;
	c = (c << 21) | (c >>> 11);
	c = (c + t) | 0;
	state[o] = a;
	state[o + 1] = b;
	state[o + 2] = c;
	state[o + 3] = d;
	return t >>> 0;
}

export function nextFloat(state: Uint32Array, stream: RngStream): number {
	return nextU32(state, stream) / 4294967296;
}

export function nextRange(
	state: Uint32Array,
	stream: RngStream,
	lo: number,
	hi: number,
): number {
	return lo + (hi - lo) * nextFloat(state, stream);
}
