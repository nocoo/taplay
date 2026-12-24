import { DT, GUN, MIL } from "../../content/tunables";
import type { Command } from "../commands";
import { FLAG, hasFlag } from "../config";
import { EV, emitEvent } from "../events";
import { mountBasis } from "../math";
import { TUNE } from "../tuning";
import { MOUNT_AZ, MOUNT_EL, STAT, type World } from "../world";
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

function fireRound(w: World, g: number, lead: number): void {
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
	const ox = r * Math.cos(TWO_PI * v);
	const oy = r * Math.sin(TWO_PI * v);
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
}

export function updateGuns(w: World, cmd: Command): void {
	const guns = w.guns;
	mountBasis(
		w.mount[MOUNT_AZ] + w.gunner.swayAz[0],
		w.mount[MOUNT_EL] + w.gunner.swayEl[0],
		basis,
	);
	for (let g = 0; g < 2; g++) {
		let heat = guns.heat[g];
		const interval = heat > GUN.slowHeat ? SLOW_INTERVAL : BASE_INTERVAL;
		let cool = guns.cool[g] - DT;
		if (cmd.fire) {
			while (cool <= 0) {
				fireRound(w, g, -cool);
				cool += interval;
			}
		} else {
			const phase = g * interval * 0.5;
			if (cool < phase) cool = phase;
		}
		guns.cool[g] = cool;
		heat +=
			((cmd.fire ? w.tuning[TUNE.heatRise] : 0) - GUN.heatCool * heat) * DT;
		heat = heat < 0 ? 0 : heat > 1 ? 1 : heat;
		guns.heat[g] = heat;
		if (heat >= 1 && hasFlag(w.flags, FLAG.barrelBurn)) guns.barrel[g] = 1;
		const stage = heatStage(heat);
		if (stage !== guns.stage[g]) {
			guns.stage[g] = stage;
			emitEvent(w.events, EV.GunHeatStage, w.tick, g, stage, 0, 0, 0, heat);
		}
	}
}
