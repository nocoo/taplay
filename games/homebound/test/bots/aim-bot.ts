import { GUN, MOUNT, WORLD } from "../../src/content/tunables";
import type { Command } from "../../src/sim/commands";
import {
	AI,
	MOUNT_AZ,
	MOUNT_AZ_TARGET,
	MOUNT_EL,
	MOUNT_EL_TARGET,
	type World,
} from "../../src/sim/world";

export interface AimBotConfig {
	leadFraction: number;
	aimErrorMil: number;
	maxStepUrad: number;
	fireConeMil: number;
	fireRange: number;
	burstUpdates: number;
	restUpdates: number;
	heatCeiling: number;
	updateEvery: number;
	seed: number;
}

export const SHARP_BOT: AimBotConfig = {
	leadFraction: 1,
	aimErrorMil: 3,
	maxStepUrad: 30_000,
	fireConeMil: 6,
	fireRange: 650,
	burstUpdates: 20,
	restUpdates: 12,
	heatCeiling: 0.6,
	updateEvery: 4,
	seed: 101,
};

export const SPRAY_BOT: AimBotConfig = {
	leadFraction: 0,
	aimErrorMil: 15,
	maxStepUrad: 20_000,
	fireConeMil: 30,
	fireRange: 900,
	burstUpdates: 1_000_000,
	restUpdates: 0,
	heatCeiling: 1.01,
	updateEvery: 4,
	seed: 202,
};

const K = GUN.dragK;
const U0 = GUN.muzzleVelocity - WORLD.bomberSpeed;

export function timeOfFlight(range: number): number {
	let t = range / GUN.muzzleVelocity;
	for (let k = 0; k < 6; k++) {
		const f = WORLD.bomberSpeed * t + Math.log(1 + K * U0 * t) / K - range;
		const df = WORLD.bomberSpeed + U0 / (1 + K * U0 * t);
		t -= f / df;
	}
	return t;
}

export interface AimBot {
	decide(w: World, cmd: Command): void;
}

export function createAimBot(cfg: AimBotConfig): AimBot {
	let seed = cfg.seed >>> 0;
	const rand = () => {
		seed = (seed + 0x6d2b79f5) >>> 0;
		let t = seed;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	let targetUid = -1;
	let errAz = 0;
	let errEl = 0;
	let burst = 0;
	let rest = 0;

	function pick(w: World): number {
		const f = w.fighters;
		let best = -1;
		let bestDist = Number.POSITIVE_INFINITY;
		for (let i = 0; i < f.alive.length; i++) {
			if (f.alive[i] === 0 || f.state[i] === AI.destroyed) continue;
			if (f.pz[i] < 60) continue;
			const d = Math.hypot(f.px[i], f.py[i], f.pz[i]);
			if (f.uid[i] === targetUid && d < 1400) return i;
			if (d < bestDist && d < 1400) {
				best = i;
				bestDist = d;
			}
		}
		return best;
	}

	return {
		decide(w, cmd) {
			cmd.aimDx = 0;
			cmd.aimDy = 0;
			if (w.tick % cfg.updateEvery !== 0) return;
			const m = w.mount;
			const i = pick(w);
			if (i < 0) {
				targetUid = -1;
				cmd.fire = false;
				cmd.aimDx = Math.round(-m[MOUNT_AZ_TARGET] * 1e6 * 0.05);
				cmd.aimDy = Math.round(-m[MOUNT_EL_TARGET] * 1e6 * 0.05);
				return;
			}
			const f = w.fighters;
			if (f.uid[i] !== targetUid) {
				targetUid = f.uid[i];
				errAz = (rand() * 2 - 1) * cfg.aimErrorMil * 1e-3;
				errEl = (rand() * 2 - 1) * cfg.aimErrorMil * 1e-3;
			}
			const range = Math.hypot(f.px[i], f.py[i], f.pz[i]);
			const tof = timeOfFlight(range) * cfg.leadFraction;
			const x = f.px[i] + f.vx[i] * tof;
			const y = f.py[i] + f.vy[i] * tof + 0.5 * WORLD.gravity * tof * tof;
			const z = f.pz[i] + f.vz[i] * tof;
			const h2 = x * x + z * z;
			const azRate = (f.vx[i] * z - f.vz[i] * x) / h2;
			const elRate =
				(f.vy[i] * h2 - y * (x * f.vx[i] + z * f.vz[i])) /
				((h2 + y * y) * Math.sqrt(h2));
			const lag = 2 * MOUNT.tau;
			const leadAz = Math.atan2(x, z) + errAz;
			const leadEl = Math.atan2(y, Math.sqrt(h2)) + errEl;
			const wantAz = leadAz + azRate * lag;
			const wantEl = leadEl + elRate * lag;
			const clampStep = (v: number) =>
				Math.max(-cfg.maxStepUrad, Math.min(cfg.maxStepUrad, Math.round(v)));
			cmd.aimDx = clampStep((wantAz - m[MOUNT_AZ_TARGET]) * 1e6);
			cmd.aimDy = clampStep((wantEl - m[MOUNT_EL_TARGET]) * 1e6);
			const off = Math.hypot(leadAz - m[MOUNT_AZ], leadEl - m[MOUNT_EL]);
			const hot = Math.max(w.guns.heat[0], w.guns.heat[1]) >= cfg.heatCeiling;
			if (rest > 0) {
				rest--;
				cmd.fire = false;
				return;
			}
			const shoot =
				!hot && range < cfg.fireRange && off < cfg.fireConeMil * 1e-3;
			cmd.fire = shoot;
			if (!shoot) return;
			burst++;
			if (burst >= cfg.burstUpdates) {
				burst = 0;
				rest = cfg.restUpdates;
			}
		},
	};
}
