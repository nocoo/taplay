import { PATTERN } from "../../src/content/patterns";
import { GUN, MOUNT, SIM_HZ, WORLD } from "../../src/content/tunables";
import type { Command } from "../../src/sim/commands";
import { cockpitEnabled, FLAG, hasFlag } from "../../src/sim/config";
import {
	AI,
	JAM,
	MOUNT_AZ,
	MOUNT_AZ_TARGET,
	MOUNT_EL,
	MOUNT_EL_TARGET,
	RELOAD,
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
	reactionMs?: number;
	prioritizeThreats?: boolean;
	useCockpit?: boolean;
	ignoreFeintRange?: number;
	dropBreaking?: boolean;
	iterativeLead?: boolean;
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

export const NOVICE_BOT: AimBotConfig = {
	leadFraction: 0,
	aimErrorMil: 15,
	maxStepUrad: 18_000,
	fireConeMil: 24,
	fireRange: 650,
	burstUpdates: 55,
	restUpdates: 10,
	heatCeiling: 0.96,
	updateEvery: 4,
	seed: 301,
	reactionMs: 400,
	prioritizeThreats: false,
	useCockpit: true,
	dropBreaking: true,
};

export const AVERAGE_BOT: AimBotConfig = {
	leadFraction: 0.5,
	aimErrorMil: 8,
	maxStepUrad: 24_000,
	fireConeMil: 16,
	fireRange: 520,
	burstUpdates: 42,
	restUpdates: 14,
	heatCeiling: 0.78,
	updateEvery: 4,
	seed: 302,
	reactionMs: 250,
	prioritizeThreats: false,
	useCockpit: true,
	dropBreaking: true,
	iterativeLead: true,
};

export const EXPERT_BOT: AimBotConfig = {
	leadFraction: 1,
	aimErrorMil: 3,
	maxStepUrad: 32_000,
	fireConeMil: 14,
	fireRange: 560,
	burstUpdates: 56,
	restUpdates: 12,
	heatCeiling: 0.8,
	updateEvery: 4,
	seed: 303,
	reactionMs: 150,
	prioritizeThreats: true,
	useCockpit: true,
	ignoreFeintRange: 540,
	dropBreaking: false,
	iterativeLead: true,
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

function isGunUsable(w: World, g: number): boolean {
	const guns = w.guns;
	if (guns.jam[g] !== JAM.none) return false;
	if (guns.coverOpen[g] === 1 || guns.reloadStep[g] !== RELOAD.none) {
		return false;
	}
	if (hasFlag(w.flags, FLAG.ammo) && guns.belt[g] === 0) return false;
	return true;
}

function gunNeedsService(w: World, g: number): boolean {
	const guns = w.guns;
	if (guns.jam[g] !== JAM.none) return true;
	if (guns.coverOpen[g] === 1 || guns.reloadStep[g] !== RELOAD.none) {
		return true;
	}
	if (
		hasFlag(w.flags, FLAG.ammo) &&
		guns.belt[g] < GUN.beltLowThreshold &&
		w.gunner.spareCans[0] > 0
	) {
		return true;
	}
	return false;
}

function closestThreatRange(w: World): number {
	const f = w.fighters;
	let best = Number.POSITIVE_INFINITY;
	for (let i = 0; i < f.alive.length; i++) {
		if (
			f.alive[i] === 0 ||
			f.state[i] === AI.destroyed ||
			f.state[i] === AI.leave ||
			f.state[i] === AI.break
		) {
			continue;
		}
		if (f.pattern[i] === PATTERN.a4 || f.pattern[i] === PATTERN.a6) continue;
		const d = Math.hypot(f.px[i], f.py[i], f.pz[i]);
		if (d < best) best = d;
	}
	return best;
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
	const reactionTicks = Math.round(((cfg.reactionMs ?? 0) / 1000) * SIM_HZ);
	let targetUid = -1;
	let acquiredTick = 0;
	let errAz = 0;
	let errEl = 0;
	let burst = 0;
	let rest = 0;
	let inService = false;
	let rCooldown = false;

	function pick(w: World): number {
		const f = w.fighters;
		if (!cfg.prioritizeThreats) {
			let best = -1;
			let bestDist = Number.POSITIVE_INFINITY;
			for (let i = 0; i < f.alive.length; i++) {
				if (f.alive[i] === 0 || f.state[i] === AI.destroyed) continue;
				if (
					cfg.dropBreaking &&
					(f.state[i] === AI.leave || f.state[i] === AI.break)
				) {
					continue;
				}
				if (f.pz[i] < 60) continue;
				const d = Math.hypot(f.px[i], f.py[i], f.pz[i]);
				if (!cfg.dropBreaking && f.uid[i] === targetUid && d < 1400) return i;
				if (d < bestDist && d < 1400) {
					best = i;
					bestDist = d;
				}
			}
			return best;
		}
		let best = -1;
		let bestScore = Number.NEGATIVE_INFINITY;
		for (let i = 0; i < f.alive.length; i++) {
			if (
				f.alive[i] === 0 ||
				f.state[i] === AI.destroyed ||
				f.state[i] === AI.leave ||
				(cfg.dropBreaking && f.state[i] === AI.break)
			) {
				continue;
			}
			if (f.pz[i] < 60) continue;
			const d = Math.hypot(f.px[i], f.py[i], f.pz[i]);
			if (d > 1400) continue;
			if (
				cfg.ignoreFeintRange &&
				f.pattern[i] === PATTERN.a6 &&
				d > cfg.ignoreFeintRange
			) {
				continue;
			}
			let score = 1000 - d;
			if (f.firing[i] === 1) score += 1200;
			const tailAttack =
				f.pattern[i] === PATTERN.a1 ||
				f.pattern[i] === PATTERN.a2 ||
				f.pattern[i] === PATTERN.a3;
			if (tailAttack && f.state[i] !== AI.break) score += 600;
			if (f.pattern[i] === PATTERN.a4) score -= 250;
			if (f.state[i] === AI.break) score -= 500;
			if (f.uid[i] === targetUid) score += 120;
			if (score > bestScore) {
				bestScore = score;
				best = i;
			}
		}
		return best;
	}

	function handleCockpit(w: World, cmd: Command): boolean {
		if (!cfg.useCockpit || !cockpitEnabled(w.flags)) return false;
		const usable0 = isGunUsable(w, 0);
		const usable1 = isGunUsable(w, 1);
		const need0 = gunNeedsService(w, 0);
		const need1 = gunNeedsService(w, 1);
		const anyNeed = need0 || need1;
		const bothDown = !usable0 && !usable1;
		const threatDist = closestThreatRange(w);

		if (!inService) {
			if ((bothDown && anyNeed) || (anyNeed && threatDist > 520)) {
				inService = true;
			}
		} else if (!anyNeed || (!bothDown && threatDist < 360)) {
			inService = false;
		}

		if (!inService) {
			cmd.lookDown = false;
			cmd.chargeLeft = false;
			cmd.chargeRight = false;
			cmd.actionR = false;
			rCooldown = false;
			return w.gunner.viewBlend[0] > 0;
		}

		cmd.fire = false;
		cmd.lookDown = true;
		cmd.chargeLeft = false;
		cmd.chargeRight = false;
		cmd.actionR = false;

		if (w.gunner.viewBlend[0] < 1) return true;

		const guns = w.guns;
		let g = need0 ? 0 : 1;
		if (need0 && need1) {
			if (guns.coverOpen[1] === 1 || guns.reloadStep[1] !== RELOAD.none) g = 1;
			else if (guns.coverOpen[0] === 1 || guns.reloadStep[0] !== RELOAD.none)
				g = 0;
		}

		const jam = guns.jam[g];
		const cover = guns.coverOpen[g];
		const rel = guns.reloadStep[g];
		const setCharge = (gun: number) => {
			if (gun === 0) cmd.chargeLeft = true;
			else cmd.chargeRight = true;
		};
		const pulseR = () => {
			if (rCooldown) {
				rCooldown = false;
				cmd.actionR = false;
			} else {
				rCooldown = true;
				cmd.actionR = true;
			}
		};

		if (jam === JAM.feed) {
			rCooldown = false;
			setCharge(g);
		} else if (jam === JAM.ruptured) {
			if (cover === 0) {
				if (w.gunner.selectedGun[0] !== g) setCharge(g);
				else pulseR();
			} else {
				rCooldown = false;
				setCharge(g);
			}
		} else if (rel === RELOAD.feeding) {
			rCooldown = false;
			cmd.actionR = true;
		} else if (rel === RELOAD.needsClose) {
			if (w.gunner.selectedGun[0] !== g) setCharge(g);
			else pulseR();
		} else if (rel === RELOAD.needsCharge) {
			rCooldown = false;
			setCharge(g);
		} else if (cover === 1) {
			if (w.gunner.selectedGun[0] !== g) setCharge(g);
			else pulseR();
		} else if (
			hasFlag(w.flags, FLAG.ammo) &&
			guns.belt[g] < GUN.beltLowThreshold &&
			w.gunner.spareCans[0] > 0
		) {
			if (w.gunner.selectedGun[0] !== g) setCharge(g);
			else pulseR();
		}
		return true;
	}

	return {
		decide(w, cmd) {
			cmd.aimDx = 0;
			cmd.aimDy = 0;
			if (w.tick % cfg.updateEvery !== 0) return;
			if (handleCockpit(w, cmd)) return;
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
				acquiredTick = w.tick;
				errAz = (rand() * 2 - 1) * cfg.aimErrorMil * 1e-3;
				errEl = (rand() * 2 - 1) * cfg.aimErrorMil * 1e-3;
			}
			if (w.tick - acquiredTick < reactionTicks) {
				cmd.fire = false;
				return;
			}
			const range = Math.hypot(f.px[i], f.py[i], f.pz[i]);
			let rawTof = timeOfFlight(range);
			let slipZ = 0;
			if (cfg.iterativeLead) {
				for (let k = 0; k < 2; k++) {
					rawTof = timeOfFlight(
						Math.hypot(
							f.px[i] + f.vx[i] * rawTof,
							f.py[i] + f.vy[i] * rawTof,
							f.pz[i] + f.vz[i] * rawTof,
						),
					);
				}
				const dragFactor = Math.log(1 + K * U0 * rawTof) / (K * U0);
				slipZ = (rawTof - dragFactor) * WORLD.bomberSpeed * cfg.leadFraction;
			}
			const tof = rawTof * cfg.leadFraction;
			const x = f.px[i] + f.vx[i] * tof;
			const y = f.py[i] + f.vy[i] * tof + 0.5 * WORLD.gravity * tof * tof;
			const z = Math.max(1, f.pz[i] + f.vz[i] * tof - slipZ);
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
