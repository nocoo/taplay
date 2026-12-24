import type { World } from "./world";

export {
	cockpitEnabled,
	FLAG,
	formatFlags,
	type GameMode,
	hasFlag,
	MODE,
} from "./config";
export { clamp, lerp, mountBasis } from "./math";
export {
	AI,
	MOUNT_AZ,
	MOUNT_EL,
	MOUNT_PREV_AZ,
	MOUNT_PREV_EL,
	STAT,
} from "./world";

export interface ReadonlyNumbers {
	readonly [index: number]: number;
	readonly length: number;
}

type ReadonlyState<T> = {
	readonly [K in keyof T]: T[K] extends ArrayBufferView
		? ReadonlyNumbers
		: T[K] extends object
			? ReadonlyState<T[K]>
			: T[K];
};

export type Snapshot = ReadonlyState<
	Pick<
		World,
		| "seed"
		| "mode"
		| "flags"
		| "tick"
		| "mount"
		| "guns"
		| "bullets"
		| "fighters"
		| "director"
		| "stats"
	>
>;

export function snapshotOf(w: World): Snapshot {
	return w;
}
