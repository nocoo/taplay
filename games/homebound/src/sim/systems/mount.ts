import { DEG, DT, MOUNT } from "../../content/tunables";
import { AIM_UNIT, type Command } from "../commands";
import { EV, emitEvent } from "../events";
import { clamp } from "../math";
import { TUNE } from "../tuning";
import {
	MOUNT_AZ,
	MOUNT_AZ_TARGET,
	MOUNT_AZ_VEL,
	MOUNT_EL,
	MOUNT_EL_TARGET,
	MOUNT_EL_VEL,
	MOUNT_PREV_AZ,
	MOUNT_PREV_EL,
	type World,
} from "../world";

export const AZ_LIMIT = MOUNT.azLimitDeg * DEG;
export const EL_MIN = MOUNT.elMinDeg * DEG;
export const EL_MAX = MOUNT.elMaxDeg * DEG;
const MAX_RATE = MOUNT.maxRateDeg * DEG;

function noteLimit(w: World, axis: number, side: number): void {
	if (side !== 0 && side !== w.mountLimit[axis]) {
		emitEvent(w.events, EV.TraverseLimit, w.tick, axis, side, 0, 0, 0, 0);
	}
	w.mountLimit[axis] = side;
}

function springAxis(
	m: Float64Array,
	angle: number,
	rate: number,
	target: number,
	omega: number,
	lo: number,
	hi: number,
): void {
	let vel =
		m[rate] + (omega * omega * (target - m[angle]) - 2 * omega * m[rate]) * DT;
	vel = clamp(vel, -MAX_RATE, MAX_RATE);
	let ang = m[angle] + vel * DT;
	if (ang >= hi) {
		ang = hi;
		vel = 0;
	} else if (ang <= lo) {
		ang = lo;
		vel = 0;
	}
	m[angle] = ang;
	m[rate] = vel;
}

export function updateMount(w: World, cmd: Command): void {
	const m = w.mount;
	m[MOUNT_PREV_AZ] = m[MOUNT_AZ];
	m[MOUNT_PREV_EL] = m[MOUNT_EL];
	const inSky = w.gunner.viewBlend[0] === 0;
	const dx = inSky ? cmd.aimDx * AIM_UNIT : 0;
	const dy = inSky ? cmd.aimDy * AIM_UNIT : 0;
	const az = clamp(m[MOUNT_AZ_TARGET] + dx, -AZ_LIMIT, AZ_LIMIT);
	const el = clamp(m[MOUNT_EL_TARGET] + dy, EL_MIN, EL_MAX);
	m[MOUNT_AZ_TARGET] = az;
	m[MOUNT_EL_TARGET] = el;
	noteLimit(w, 0, az >= AZ_LIMIT ? 1 : az <= -AZ_LIMIT ? -1 : 0);
	noteLimit(w, 1, el >= EL_MAX ? 1 : el <= EL_MIN ? -1 : 0);
	const omega = 1000 / Math.max(1, w.tuning[TUNE.mountTauMs]);
	springAxis(m, MOUNT_AZ, MOUNT_AZ_VEL, az, omega, -AZ_LIMIT, AZ_LIMIT);
	springAxis(m, MOUNT_EL, MOUNT_EL_VEL, el, omega, EL_MIN, EL_MAX);
}

export function kickMount(w: World, elevation: number): void {
	const m = w.mount;
	m[MOUNT_EL] = clamp(m[MOUNT_EL] + elevation, EL_MIN, EL_MAX);
}
