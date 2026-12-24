import { GUN, MOUNT, NERVE } from "../content/tunables";
import { FLAG, type MechanicFlagKey } from "../sim/config";
import { TUNE } from "../sim/tuning";

export const TUNING_STORAGE_KEY = "taplay.homebound.debug-tuning.v1";

export interface DebugTuning {
	enemyFire: boolean;
	barrelBurn: boolean;
	ammo: boolean;
	jams: boolean;
	hitboxScale: number;
	patternSpeedScale: number;
	patternRangeScale: number;
	nearMissRadius: number;
	nearMissNerve: number;
	spreadBaseMil: number;
	recoilMil: number;
	heatRise: number;
	mountTauMs: number;
	sensitivityUrad: number;
	tracerStreakMs: number;
	sparkMs: number;
	sparkScale: number;
}

export type NumericTuningKey = Exclude<keyof DebugTuning, MechanicFlagKey>;

export interface MechanicField {
	readonly key: MechanicFlagKey;
	readonly label: string;
	readonly hint: string;
}

export interface TuningField {
	readonly key: NumericTuningKey;
	readonly group: "TARGET" | "GUN & MOUNT" | "INPUT & VIEW";
	readonly label: string;
	readonly unit: string;
	readonly min: number;
	readonly max: number;
	readonly step: number;
	readonly digits: number;
}

export const DEFAULT_DEBUG_TUNING: Readonly<DebugTuning> = {
	enemyFire: true,
	barrelBurn: true,
	ammo: false,
	jams: false,
	hitboxScale: 1,
	patternSpeedScale: 1,
	patternRangeScale: 1,
	nearMissRadius: NERVE.nearMissRadius,
	nearMissNerve: NERVE.nearMiss,
	spreadBaseMil: GUN.spreadBaseMil,
	recoilMil: GUN.recoilMil,
	heatRise: GUN.heatRise,
	mountTauMs: MOUNT.tau * 1000,
	sensitivityUrad: 800,
	tracerStreakMs: 28,
	sparkMs: 160,
	sparkScale: 1,
};

export const MECHANIC_FIELDS: readonly MechanicField[] = [
	{
		key: "enemyFire",
		label: "ENEMY FIRE",
		hint: "Exposure, wounds & KIA",
	},
	{
		key: "barrelBurn",
		label: "BARREL BURN",
		hint: "Permanent +3 mil at 1.0 heat",
	},
	{
		key: "ammo",
		label: "LIMITED AMMO",
		hint: "565-rd belts + 2x250 cans",
	},
	{
		key: "jams",
		label: "GUN JAMS",
		hint: "Heat stress jams & clearing",
	},
];

export const TUNING_FIELDS: readonly TuningField[] = [
	{
		key: "hitboxScale",
		group: "TARGET",
		label: "HITBOX SCALE",
		unit: "x",
		min: 0.5,
		max: 2.5,
		step: 0.05,
		digits: 2,
	},
	{
		key: "patternSpeedScale",
		group: "TARGET",
		label: "FIGHTER SPEED",
		unit: "x",
		min: 0.4,
		max: 1.6,
		step: 0.05,
		digits: 2,
	},
	{
		key: "patternRangeScale",
		group: "TARGET",
		label: "ENGAGE RANGE",
		unit: "x",
		min: 0.5,
		max: 1.5,
		step: 0.05,
		digits: 2,
	},
	{
		key: "nearMissRadius",
		group: "TARGET",
		label: "NEAR-MISS RADIUS",
		unit: "m",
		min: 5,
		max: 35,
		step: 1,
		digits: 0,
	},
	{
		key: "nearMissNerve",
		group: "TARGET",
		label: "NEAR-MISS NERVE",
		unit: "",
		min: 0,
		max: 0.08,
		step: 0.005,
		digits: 3,
	},
	{
		key: "spreadBaseMil",
		group: "GUN & MOUNT",
		label: "BASE SPREAD",
		unit: "mil",
		min: 0.5,
		max: 6,
		step: 0.1,
		digits: 1,
	},
	{
		key: "recoilMil",
		group: "GUN & MOUNT",
		label: "RECOIL / SHOT",
		unit: "mil",
		min: 0,
		max: 1,
		step: 0.05,
		digits: 2,
	},
	{
		key: "heatRise",
		group: "GUN & MOUNT",
		label: "HEAT RISE",
		unit: "/s",
		min: 0.05,
		max: 0.35,
		step: 0.01,
		digits: 2,
	},
	{
		key: "mountTauMs",
		group: "GUN & MOUNT",
		label: "MOUNT SPRING",
		unit: "ms",
		min: 15,
		max: 120,
		step: 5,
		digits: 0,
	},
	{
		key: "sensitivityUrad",
		group: "INPUT & VIEW",
		label: "MOUSE SENS",
		unit: "urad",
		min: 200,
		max: 2000,
		step: 25,
		digits: 0,
	},
	{
		key: "tracerStreakMs",
		group: "INPUT & VIEW",
		label: "TRACER STREAK",
		unit: "ms",
		min: 5,
		max: 60,
		step: 1,
		digits: 0,
	},
	{
		key: "sparkMs",
		group: "INPUT & VIEW",
		label: "SPARK DURATION",
		unit: "ms",
		min: 50,
		max: 350,
		step: 10,
		digits: 0,
	},
	{
		key: "sparkScale",
		group: "INPUT & VIEW",
		label: "SPARK SIZE",
		unit: "x",
		min: 0.5,
		max: 2.5,
		step: 0.1,
		digits: 1,
	},
];

export interface StorageLike {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export function sanitizeTuning(raw: unknown): DebugTuning {
	const out: DebugTuning = { ...DEFAULT_DEBUG_TUNING };
	if (!raw || typeof raw !== "object") return out;
	const src = raw as Record<string, unknown>;
	for (const field of MECHANIC_FIELDS) {
		const v = src[field.key];
		if (typeof v === "boolean") out[field.key] = v;
	}
	for (const field of TUNING_FIELDS) {
		const v = src[field.key];
		if (typeof v === "number" && Number.isFinite(v)) {
			out[field.key] = Math.min(field.max, Math.max(field.min, v));
		}
	}
	return out;
}

export function flagsFromTuning(tuning: DebugTuning): number {
	return (
		(tuning.enemyFire ? FLAG.enemyFire : 0) |
		(tuning.barrelBurn ? FLAG.barrelBurn : 0) |
		(tuning.ammo ? FLAG.ammo : 0) |
		(tuning.jams ? FLAG.jams : 0)
	);
}

export function rangeFlagsFromTuning(tuning: DebugTuning): number {
	return flagsFromTuning(tuning) & ~FLAG.enemyFire;
}

export function loadDebugTuning(storage: StorageLike | null): DebugTuning {
	if (!storage) return { ...DEFAULT_DEBUG_TUNING };
	try {
		const text = storage.getItem(TUNING_STORAGE_KEY);
		if (!text) return { ...DEFAULT_DEBUG_TUNING };
		return sanitizeTuning(JSON.parse(text));
	} catch {
		return { ...DEFAULT_DEBUG_TUNING };
	}
}

export function saveDebugTuning(
	storage: StorageLike | null,
	tuning: DebugTuning,
): void {
	if (!storage) return;
	try {
		storage.setItem(TUNING_STORAGE_KEY, JSON.stringify(tuning));
	} catch {
		// Ignore quota or privacy-mode storage errors.
	}
}

export function clearDebugTuning(storage: StorageLike | null): void {
	if (!storage) return;
	try {
		storage.removeItem(TUNING_STORAGE_KEY);
	} catch {
		// Ignore storage errors.
	}
}

export function applyTuningToSim(
	target: Float64Array,
	tuning: DebugTuning,
): void {
	target[TUNE.hitboxScale] = tuning.hitboxScale;
	target[TUNE.patternSpeedScale] = tuning.patternSpeedScale;
	target[TUNE.patternRangeScale] = tuning.patternRangeScale;
	target[TUNE.nearMissRadius] = tuning.nearMissRadius;
	target[TUNE.nearMissNerve] = tuning.nearMissNerve;
	target[TUNE.spreadBaseMil] = tuning.spreadBaseMil;
	target[TUNE.recoilMil] = tuning.recoilMil;
	target[TUNE.heatRise] = tuning.heatRise;
	target[TUNE.mountTauMs] = tuning.mountTauMs;
}
