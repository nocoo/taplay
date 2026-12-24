import { DT, GUN, MIL } from "../../content/tunables";
import type { Command } from "../commands";
import { FLAG, hasFlag } from "../config";
import { EV, emitEvent } from "../events";
import { detCos, detSin, mountBasis } from "../math";
import { TUNE } from "../tuning";
import { JAM, MOUNT_AZ, MOUNT_EL, RELOAD, STAT, type World } from "../world";
import { spawnBullet } from "./ballistics";
import { kickMount } from "./mount";

export const BASE_INTERVAL = 60 / GUN.rpm;
export const SLOW_INTERVAL = BASE_INTERVAL / GUN.slowFactor;
const R2_G = 1.324717957244746;
const R2_A1 = 1 / R2_G;
const R2_A2 = 1 / (R2_G * R2_G);
const TWO_PI = Math.PI * 2;
const STAGES = GUN.heatStages;
const basis = new Float64Array(9);

export function heatStage(heat: number): number {
	if (heat >= STAGES[2]) return 3;
	if (heat >= STAGES[1]) return 2;
	if (heat >= STAGES[0]) return 1;
	return 0;
}

export function spreadMil(
	heat: number,
	barrelDamaged: boolean,
	baseMil: number = GUN.spreadBaseMil,
): number {
	let mil = baseMil;
	if (heat > GUN.spreadHeatStart) {
		mil +=
			((heat - GUN.spreadHeatStart) / (1 - GUN.spreadHeatStart)) *
			(GUN.spreadMaxMil - baseMil);
	}
	return barrelDamaged ? mil + GUN.barrelDamageMil : mil;
}

function triggerJam(w: World, g: number): void {
	const guns = w.guns;
	const type = guns.barrel[g] === 1 ? JAM.ruptured : JAM.feed;
	guns.jam[g] = type;
	w.stats[STAT.jams]++;
	emitEvent(w.events, EV.GunJammed, w.tick, g, type, 0, 0, 0, guns.heat[g]);
}

function fireRound(
	w: World,
	g: number,
	lead: number,
	hasAmmo: boolean,
	hasJams: boolean,
): void {
	const guns = w.guns;
	const shot = guns.shots[g];
	guns.shots[g] = shot + 1;
	const tracer = shot % GUN.tracerEvery === 0;
	const u = (0.5 + shot * R2_A1) % 1;
	const v = (0.5 + shot * R2_A2) % 1;
	const r =
		Math.sqrt(u) *
		spreadMil(
			guns.heat[g],
			guns.barrel[g] === 1,
			w.tuning[TUNE.spreadBaseMil],
		) *
		MIL;
	const ox = r * detCos(TWO_PI * v);
	const oy = r * detSin(TWO_PI * v);
	let dx = basis[0] + basis[3] * ox + basis[6] * oy;
	let dy = basis[1] + basis[4] * ox + basis[7] * oy;
	let dz = basis[2] + basis[5] * ox + basis[8] * oy;
	const n = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
	dx *= n;
	dy *= n;
	dz *= n;
	const side = g === 0 ? -GUN.offsetX : GUN.offsetX;
	const mx = basis[3] * side + basis[0] * GUN.barrelLength;
	const my = basis[4] * side + basis[1] * GUN.barrelLength;
	const mz = basis[5] * side + basis[2] * GUN.barrelLength;
	const mv = GUN.muzzleVelocity;
	spawnBullet(w, g, tracer, mx, my, mz, dx * mv, dy * mv, dz * mv, lead);
	emitEvent(
		w.events,
		EV.ShotFired,
		w.tick,
		g,
		tracer ? 1 : 0,
		mx,
		my,
		mz,
		guns.heat[g],
	);
	w.stats[STAT.shots]++;
	if (tracer) w.stats[STAT.tracers]++;
	kickMount(w, w.tuning[TUNE.recoilMil] * MIL);
	if (hasAmmo) {
		const left = guns.belt[g] - 1;
		guns.belt[g] = left;
		if (left === GUN.beltLowThreshold - 1) {
			emitEvent(w.events, EV.BeltLow, w.tick, g, left, 0, 0, 0, 0);
		} else if (left === 0) {
			guns.emptyWarned[g] = 1;
			emitEvent(w.events, EV.BeltEmpty, w.tick, g, 0, 0, 0, 0, 0);
		}
	}
	if (hasJams && guns.heat[g] > GUN.jamHeatStart) {
		guns.jamStress[g] += (guns.heat[g] - GUN.jamHeatStart) * GUN.jamStressScale;
		if (guns.jamStress[g] >= guns.jamThreshold[g]) {
			triggerJam(w, g);
		}
	}
}

export function updateGuns(w: World, cmd: Command): void {
	const guns = w.guns;
	const hasAmmo = hasFlag(w.flags, FLAG.ammo);
	const hasJams = hasFlag(w.flags, FLAG.jams);
	const hasBurn = hasFlag(w.flags, FLAG.barrelBurn);
	let wantFire = false;
	if (w.gunner.viewBlend[0] === 0) {
		if (cmd.fire) {
			wantFire = true;
			w.gunner.fireBuffer[0] = 0;
		} else if (w.gunner.fireBuffer[0] > 0) {
			wantFire = true;
			w.gunner.fireBuffer[0]--;
		}
	}
	mountBasis(
		w.mount[MOUNT_AZ] + w.gunner.swayAz[0],
		w.mount[MOUNT_EL] + w.gunner.swayEl[0],
		basis,
	);
	for (let g = 0; g < 2; g++) {
		let heat = guns.heat[g];
		const interval = heat > GUN.slowHeat ? SLOW_INTERVAL : BASE_INTERVAL;
		let cool = guns.cool[g] - DT;
		const ready =
			guns.jam[g] === JAM.none &&
			guns.coverOpen[g] === 0 &&
			guns.reloadStep[g] === RELOAD.none;
		const hasRounds = !hasAmmo || guns.belt[g] > 0;
		if (wantFire && ready && !hasRounds) {
			if (guns.emptyWarned[g] === 0) {
				guns.emptyWarned[g] = 1;
				emitEvent(w.events, EV.BeltEmpty, w.tick, g, 0, 0, 0, 0, 0);
			}
		} else if (!wantFire) {
			guns.emptyWarned[g] = 0;
		}
		const firing = wantFire && ready && hasRounds;
		if (firing) {
			while (cool <= 0) {
				fireRound(w, g, -cool, hasAmmo, hasJams);
				cool += interval;
				if (guns.jam[g] !== JAM.none || (hasAmmo && guns.belt[g] === 0)) break;
			}
		} else {
			const phase = g * interval * 0.5;
			if (cool < phase) cool = phase;
		}
		guns.cool[g] = cool;
		heat += ((firing ? w.tuning[TUNE.heatRise] : 0) - GUN.heatCool * heat) * DT;
		heat = heat < 0 ? 0 : heat > 1 ? 1 : heat;
		guns.heat[g] = heat;
		if (heat >= 1) {
			if (hasBurn) guns.barrel[g] = 1;
			if (hasJams && guns.jam[g] === JAM.none) triggerJam(w, g);
		}
		const stage = heatStage(heat);
		if (stage !== guns.stage[g]) {
			guns.stage[g] = stage;
			emitEvent(w.events, EV.GunHeatStage, w.tick, g, stage, 0, 0, 0, heat);
		}
	}
}
