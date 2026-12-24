export const MODE = {
	range: 0,
	mission: 1,
} as const;

export type GameMode = (typeof MODE)[keyof typeof MODE];

export const FLAG = {
	enemyFire: 1 << 0,
	barrelBurn: 1 << 1,
	ammo: 1 << 2,
	jams: 1 << 3,
} as const;

export type MechanicFlagKey = keyof typeof FLAG;

export const MECHANIC_FLAG_KEYS: readonly MechanicFlagKey[] = [
	"enemyFire",
	"barrelBurn",
	"ammo",
	"jams",
];

export const RANGE_DEFAULT_FLAGS = FLAG.barrelBurn;
export const M1_DEFAULT_FLAGS = FLAG.enemyFire | FLAG.barrelBurn;
export const ALL_M1_FLAGS =
	FLAG.enemyFire | FLAG.barrelBurn | FLAG.ammo | FLAG.jams;

export function defaultFlagsForMode(mode: GameMode): number {
	return mode === MODE.mission ? M1_DEFAULT_FLAGS : RANGE_DEFAULT_FLAGS;
}

export function hasFlag(flags: number, flag: number): boolean {
	return (flags & flag) !== 0;
}

export function cockpitEnabled(flags: number): boolean {
	return (flags & (FLAG.ammo | FLAG.jams)) !== 0;
}

export function sanitizeFlags(flags: number): number {
	return flags & ALL_M1_FLAGS;
}

export function formatFlags(flags: number): string {
	const active: string[] = [];
	if (hasFlag(flags, FLAG.enemyFire)) active.push("FIRE");
	if (hasFlag(flags, FLAG.barrelBurn)) active.push("BURN");
	if (hasFlag(flags, FLAG.ammo)) active.push("AMMO");
	if (hasFlag(flags, FLAG.jams)) active.push("JAMS");
	return active.length > 0 ? active.join(" ") : "NONE";
}
