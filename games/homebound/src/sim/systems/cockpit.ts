import {
	COCKPIT,
	DEG,
	DT,
	ENEMY_FIRE,
	GUN,
	SIM_HZ,
} from "../../content/tunables";
import type { Command } from "../commands";
import { cockpitEnabled, FLAG, hasFlag } from "../config";
import { clamp } from "../math";
import { nextRange, RNG } from "../rng";
import {
	JAM,
	MOUNT_AZ_TARGET,
	MOUNT_EL_TARGET,
	RELOAD,
	STAT,
	WOUND,
	type World,
} from "../world";
import { AZ_LIMIT, EL_MAX, EL_MIN } from "./mount";

const BLEND_STEP = DT / COCKPIT.transitionSeconds;
const FIRE_BUFFER_TICKS = Math.max(
	1,
	Math.round(COCKPIT.fireBufferSeconds * SIM_HZ),
);
const DRIFT_RAD = COCKPIT.driftDegPerSec * DEG;
const DRIFT_TICKS = Math.max(
	1,
	Math.round(COCKPIT.driftIntervalSeconds * SIM_HZ),
);

function gunNeedsR(w: World, gun: number, hasAmmo: boolean): boolean {
	const guns = w.guns;
	if (guns.jam[gun] === JAM.ruptured) return true;
	if (guns.coverOpen[gun] === 1) return true;
	if (
		hasAmmo &&
		guns.belt[gun] < GUN.beltLowThreshold &&
		w.gunner.spareCans[0] > 0 &&
		guns.reloadStep[gun] === RELOAD.none
	) {
		return true;
	}
	return false;
}

function clearJam(w: World, gun: number): void {
	const guns = w.guns;
	guns.jam[gun] = JAM.none;
	guns.jamStress[gun] = 0;
	guns.jamProgress[gun] = 0;
	guns.jamThreshold[gun] = nextRange(
		w.rng,
		RNG.jam,
		GUN.jamThresholdRange[0],
		GUN.jamThresholdRange[1],
	);
	w.stats[STAT.jamsCleared]++;
}

export function updateCockpit(w: World, cmd: Command): void {
	const g = w.gunner;
	g.prevViewBlend[0] = g.viewBlend[0];
	if (!cockpitEnabled(w.flags)) return;

	let blend = g.viewBlend[0];
	if (cmd.lookDown) {
		blend = blend + BLEND_STEP;
		if (blend > 1) blend = 1;
		g.fireBuffer[0] = 0;
	} else {
		blend = blend - BLEND_STEP;
		if (blend < 0) blend = 0;
		if (blend > 0 && cmd.fire) g.fireBuffer[0] = FIRE_BUFFER_TICKS;
	}
	g.viewBlend[0] = blend;

	if (blend >= 0.5) {
		if (g.driftTimer[0] === 0) {
			g.driftAz[0] = nextRange(w.rng, RNG.ai, -DRIFT_RAD, DRIFT_RAD);
			g.driftEl[0] = nextRange(w.rng, RNG.ai, -DRIFT_RAD, DRIFT_RAD);
			g.driftTimer[0] = DRIFT_TICKS;
		} else {
			g.driftTimer[0]--;
		}
		w.mount[MOUNT_AZ_TARGET] = clamp(
			w.mount[MOUNT_AZ_TARGET] + g.driftAz[0] * DT,
			-AZ_LIMIT,
			AZ_LIMIT,
		);
		w.mount[MOUNT_EL_TARGET] = clamp(
			w.mount[MOUNT_EL_TARGET] + g.driftEl[0] * DT,
			EL_MIN,
			EL_MAX,
		);
	} else {
		g.driftTimer[0] = 0;
		g.driftAz[0] = 0;
		g.driftEl[0] = 0;
	}

	const guns = w.guns;
	const rEdge = cmd.actionR && g.prevActionR[0] === 0;
	g.prevActionR[0] = cmd.actionR ? 1 : 0;

	if (blend < 1) {
		guns.jamProgress[0] = 0;
		guns.jamProgress[1] = 0;
		return;
	}

	const hasAmmo = hasFlag(w.flags, FLAG.ammo);
	const taskDt = g.wound[0] >= WOUND.heavy ? DT / ENEMY_FIRE.woundTaskMult : DT;

	if (cmd.chargeLeft && !cmd.chargeRight) g.selectedGun[0] = 0;
	else if (cmd.chargeRight && !cmd.chargeLeft) g.selectedGun[0] = 1;

	for (let gun = 0; gun < 2; gun++) {
		const held = gun === 0 ? cmd.chargeLeft : cmd.chargeRight;
		const jam = guns.jam[gun];
		if (jam === JAM.feed) {
			if (held) {
				const p = guns.jamProgress[gun] + taskDt / COCKPIT.clearFeedSeconds;
				if (p >= 1) clearJam(w, gun);
				else guns.jamProgress[gun] = p;
			} else {
				guns.jamProgress[gun] = 0;
			}
		} else if (jam === JAM.ruptured) {
			if (held && guns.coverOpen[gun] === 1) {
				const p = guns.jamProgress[gun] + taskDt / COCKPIT.clearRupturedSeconds;
				if (p >= 1) clearJam(w, gun);
				else guns.jamProgress[gun] = p;
			} else {
				guns.jamProgress[gun] = 0;
			}
		} else {
			guns.jamProgress[gun] = 0;
			if (guns.reloadStep[gun] === RELOAD.needsCharge && held) {
				const p = guns.reloadProgress[gun] + taskDt / COCKPIT.chamberSeconds;
				if (p >= 1) {
					guns.reloadProgress[gun] = 0;
					guns.reloadStep[gun] = RELOAD.none;
					w.stats[STAT.reloads]++;
				} else {
					guns.reloadProgress[gun] = p;
				}
			}
		}
	}

	let sel = g.selectedGun[0];
	if (!gunNeedsR(w, sel, hasAmmo) && gunNeedsR(w, 1 - sel, hasAmmo)) {
		sel = 1 - sel;
		g.selectedGun[0] = sel;
	}

	if (rEdge) {
		if (guns.coverOpen[sel] === 0) {
			if (guns.jam[sel] === JAM.ruptured) {
				guns.coverOpen[sel] = 1;
			} else if (
				hasAmmo &&
				guns.belt[sel] < GUN.beltLowThreshold &&
				g.spareCans[0] > 0 &&
				guns.reloadStep[sel] === RELOAD.none
			) {
				guns.coverOpen[sel] = 1;
				guns.reloadStep[sel] = RELOAD.feeding;
			}
		} else if (guns.reloadStep[sel] === RELOAD.needsClose) {
			guns.coverOpen[sel] = 0;
			guns.reloadStep[sel] = RELOAD.needsCharge;
		} else if (
			guns.jam[sel] === JAM.none &&
			guns.reloadStep[sel] === RELOAD.none
		) {
			guns.coverOpen[sel] = 0;
		}
	}

	if (
		cmd.actionR &&
		guns.coverOpen[sel] === 1 &&
		guns.reloadStep[sel] === RELOAD.feeding &&
		g.spareCans[0] > 0
	) {
		const p = guns.reloadProgress[sel] + taskDt / COCKPIT.feedBeltSeconds;
		if (p >= 1) {
			guns.reloadProgress[sel] = 0;
			g.spareCans[0]--;
			guns.belt[sel] = GUN.spareCanRounds;
			guns.emptyWarned[sel] = 0;
			guns.reloadStep[sel] = RELOAD.needsClose;
		} else {
			guns.reloadProgress[sel] = p;
		}
	}
}
