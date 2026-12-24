import { GUN, MOUNT, NERVE } from "../content/tunables";

export const TUNE = {
	hitboxScale: 0,
	patternSpeedScale: 1,
	patternRangeScale: 2,
	nearMissRadius: 3,
	nearMissNerve: 4,
	spreadBaseMil: 5,
	recoilMil: 6,
	heatRise: 7,
	mountTauMs: 8,
} as const;

export const TUNE_COUNT = 9;

export type SimTuningKey = keyof typeof TUNE;

export const TUNE_KEYS: readonly SimTuningKey[] = [
	"hitboxScale",
	"patternSpeedScale",
	"patternRangeScale",
	"nearMissRadius",
	"nearMissNerve",
	"spreadBaseMil",
	"recoilMil",
	"heatRise",
	"mountTauMs",
];

export type SimTuning = Record<SimTuningKey, number>;

export function createTuning(): Float64Array {
	const t = new Float64Array(TUNE_COUNT);
	resetTuning(t);
	return t;
}

export function resetTuning(t: Float64Array): void {
	t[TUNE.hitboxScale] = 1;
	t[TUNE.patternSpeedScale] = 1;
	t[TUNE.patternRangeScale] = 1;
	t[TUNE.nearMissRadius] = NERVE.nearMissRadius;
	t[TUNE.nearMissNerve] = NERVE.nearMiss;
	t[TUNE.spreadBaseMil] = GUN.spreadBaseMil;
	t[TUNE.recoilMil] = GUN.recoilMil;
	t[TUNE.heatRise] = GUN.heatRise;
	t[TUNE.mountTauMs] = MOUNT.tau * 1000;
}

export function defaultSimTuning(): SimTuning {
	return tuningToObject(createTuning());
}

export function tuningToObject(t: ArrayLike<number>): SimTuning {
	return {
		hitboxScale: t[TUNE.hitboxScale],
		patternSpeedScale: t[TUNE.patternSpeedScale],
		patternRangeScale: t[TUNE.patternRangeScale],
		nearMissRadius: t[TUNE.nearMissRadius],
		nearMissNerve: t[TUNE.nearMissNerve],
		spreadBaseMil: t[TUNE.spreadBaseMil],
		recoilMil: t[TUNE.recoilMil],
		heatRise: t[TUNE.heatRise],
		mountTauMs: t[TUNE.mountTauMs],
	};
}

export function applySimTuning(
	target: Float64Array,
	src: Partial<SimTuning> | ArrayLike<number>,
): void {
	if ("length" in src && typeof src.length === "number") {
		const n = Math.min(TUNE_COUNT, src.length);
		for (let i = 0; i < n; i++) {
			const v = src[i];
			if (typeof v === "number" && Number.isFinite(v)) target[i] = v;
		}
		return;
	}
	const record = src as Partial<SimTuning>;
	for (const key of TUNE_KEYS) {
		const v = record[key];
		if (typeof v === "number" && Number.isFinite(v)) {
			target[TUNE[key]] = v;
		}
	}
}
