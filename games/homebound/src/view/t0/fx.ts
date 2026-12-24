import { MIL } from "../../content/tunables";

export const SPARK_SLOTS = 32;
export const SPARK_MS = 160;
export const KICK_RAD = 2 * MIL;
export const RECOIL_CAP_MIL = 1.5;

export interface ViewFx {
	now: number;
	readonly flash: Uint8Array;
	readonly barrelStage: Uint8Array;
	recoilMil: number;
	kickAz: number;
	kickEl: number;
	readonly sparks: Float64Array;
	sparkHead: number;
}

export function createViewFx(): ViewFx {
	const sparks = new Float64Array(SPARK_SLOTS * 5);
	for (let i = 0; i < SPARK_SLOTS; i++) sparks[i * 5 + 3] = -1e9;
	return {
		now: 0,
		flash: new Uint8Array(2),
		barrelStage: new Uint8Array(2),
		recoilMil: 0,
		kickAz: 0,
		kickEl: 0,
		sparks,
		sparkHead: 0,
	};
}

export function addSpark(
	fx: ViewFx,
	x: number,
	y: number,
	z: number,
	size: number,
): void {
	const o = fx.sparkHead * 5;
	fx.sparks[o] = x;
	fx.sparks[o + 1] = y;
	fx.sparks[o + 2] = z;
	fx.sparks[o + 3] = fx.now;
	fx.sparks[o + 4] = size;
	fx.sparkHead = (fx.sparkHead + 1) % SPARK_SLOTS;
}

export function decayFx(fx: ViewFx, dtMs: number): void {
	const k = Math.exp(-dtMs / 60);
	fx.recoilMil *= k;
	fx.kickAz *= k;
	fx.kickEl *= k;
}
