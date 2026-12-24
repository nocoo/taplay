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
