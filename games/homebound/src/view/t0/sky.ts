import { FIGHTER_TYPES } from "../../content/fighters";
import {
	CAPACITY,
	DT,
	FIGHTER_AI,
	MIL,
	SIGHT,
	WORLD,
} from "../../content/tunables";
import type { EventBuffer } from "../../sim/events";
import {
	AI,
	lerp,
	MOUNT_AZ,
	MOUNT_EL,
	MOUNT_PREV_AZ,
	MOUNT_PREV_EL,
	type Snapshot,
} from "../../sim/snapshot";
import { dispatchViewEvents } from "./feedback";
import { createViewFx, decayFx, SPARK_MS, SPARK_SLOTS } from "./fx";
import {
	aimCamera,
	createCamera,
	projectPoint,
	projectSegment,
} from "./projection";

export const FOV_DEG = 75;
const FOV = (FOV_DEG * Math.PI) / 180;
const HORIZON_DIP = Math.sqrt((2 * WORLD.altitude) / 6_371_000);
const HORIZON_SEGMENTS = 24;
const CLOUDS = 96;
const CLOUD_SPAN = 16_000;
const TRACER_STREAK_S = 0.028;
const BARREL_ALPHA = [0.22, 0.45, 0.7, 1] as const;
const DOT_SPAN_PX = 3;
const DEBRIS_SPEED = 9;
const SMOKE_SAMPLES = 24;
const SMOKE_EVERY_TICKS = 10;
const SMOKE_LIFE_S = 2;

export const PALETTES = {
	green: { ink: "#3dff7a", bg: "#010402" },
	amber: { ink: "#ffb340", bg: "#040201" },
} as const;

export type PaletteName = keyof typeof PALETTES;

export interface SkyTuning {
	tracerStreakMs: number;
	sparkMs: number;
	sparkScale: number;
}

export interface SkyView {
	resize(width: number, height: number, dpr: number): void;
	consume(events: EventBuffer, nowMs: number): void;
	render(s: Snapshot, alpha: number, nowMs: number): void;
	setTuning(tuning: SkyTuning): void;
	debugLines: readonly string[] | null;
}

function cloudField(): Float64Array {
	const out = new Float64Array(CLOUDS * 3);
	let seed = 0x2f6b3a1d;
	const rand = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	for (let i = 0; i < CLOUDS; i++) {
		out[i * 3] = (rand() - 0.5) * 12_000;
		out[i * 3 + 1] = -1300 - rand() * 1300;
		out[i * 3 + 2] = rand() * CLOUD_SPAN;
	}
	return out;
}

export function createSkyView(
	canvas: HTMLCanvasElement,
	palette: PaletteName,
): SkyView {
	const context = canvas.getContext("2d", { alpha: false });
	if (!context) throw new Error("Canvas 2D is unavailable");
	const ctx: CanvasRenderingContext2D = context;
	const colors = PALETTES[palette];
	const cam = createCamera();
	const fx = createViewFx();
	const clouds = cloudField();
	const p = new Float64Array(4);
	let width = 1;
	let height = 1;
	let dpr = 1;
	let lastNow = 0;
	let tracerStreakS = TRACER_STREAK_S;
	let sparkMs = SPARK_MS;
	let sparkScale = 1;
	const solid: number[] = [];
	const burnt = [0, 0];
	const smoke = new Float64Array(CAPACITY.fighters * SMOKE_SAMPLES * 4);
	const smokeHead = new Uint8Array(CAPACITY.fighters);
	const smokeUid = new Int32Array(CAPACITY.fighters).fill(-1);
	const smokeLast = new Int32Array(CAPACITY.fighters);

	function drawFighter(s: Snapshot, i: number, alpha: number): void {
		const f = s.fighters;
		const type = FIGHTER_TYPES[f.type[i]];
		const x = lerp(f.qx[i], f.px[i], alpha);
		const y = lerp(f.qy[i], f.py[i], alpha);
		const z = lerp(f.qz[i], f.pz[i], alpha);
		if (!projectPoint(cam, x, y, z, p)) return;
		if ((type.wingspan / p[2]) * cam.focal < DOT_SPAN_PX) {
			ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2);
			return;
		}
		const hx = f.fx[i];
		const hy = f.fy[i];
		const hz = f.fz[i];
		const ux = f.ux[i];
		const uy = f.uy[i];
		const uz = f.uz[i];
		const rx = hy * uz - hz * uy;
		const ry = hz * ux - hx * uz;
		const rz = hx * uy - hy * ux;
		const destroyed = f.state[i] === AI.destroyed;
		const age = f.stateTick[i] * DT;
		const blast = destroyed ? age * DEBRIS_SPEED : 0;
		if (destroyed) {
			ctx.globalAlpha = Math.max(0, 1 - age / FIGHTER_AI.debrisSeconds);
		}
		const v = type.vertices;
		const e = type.edges;
		ctx.beginPath();
		for (let k = 0; k < e.length; k += 2) {
			const a = e[k] * 3;
			const b = e[k + 1] * 3;
			let of = 0;
			let or = 0;
			let ou = 0;
			if (blast > 0) {
				of = (v[a] + v[b]) * 0.5;
				or = (v[a + 1] + v[b + 1]) * 0.5;
				ou = (v[a + 2] + v[b + 2]) * 0.5 + 0.3;
				const n = blast / Math.sqrt(of * of + or * or + ou * ou);
				of *= n;
				or *= n;
				ou *= n;
			}
			const af = v[a] + of;
			const ar = v[a + 1] + or;
			const au = v[a + 2] + ou;
			const bf = v[b] + of;
			const br = v[b + 1] + or;
			const bu = v[b + 2] + ou;
			if (
				projectSegment(
					cam,
					x + hx * af + rx * ar + ux * au,
					y + hy * af + ry * ar + uy * au,
					z + hz * af + rz * ar + uz * au,
					x + hx * bf + rx * br + ux * bu,
					y + hy * bf + ry * br + uy * bu,
					z + hz * bf + rz * br + uz * bu,
					p,
				)
			) {
				ctx.moveTo(p[0], p[1]);
				ctx.lineTo(p[2], p[3]);
			}
		}
		ctx.lineWidth = 1.2;
		ctx.stroke();
		ctx.globalAlpha = 1;
	}

	function trackSmoke(s: Snapshot, i: number, alpha: number): void {
		const f = s.fighters;
		if (smokeUid[i] !== f.uid[i]) {
			smokeUid[i] = f.uid[i];
			smokeHead[i] = 0;
			smokeLast[i] = -SMOKE_EVERY_TICKS;
			smoke.fill(-1e9, i * SMOKE_SAMPLES * 4, (i + 1) * SMOKE_SAMPLES * 4);
		}
		const burning = f.smoking[i] === 1 || f.state[i] === AI.destroyed;
		if (!burning || s.tick - smokeLast[i] < SMOKE_EVERY_TICKS) return;
		smokeLast[i] = s.tick;
		const o = (i * SMOKE_SAMPLES + smokeHead[i]) * 4;
		smoke[o] = lerp(f.qx[i], f.px[i], alpha);
		smoke[o + 1] = lerp(f.qy[i], f.py[i], alpha);
		smoke[o + 2] = lerp(f.qz[i], f.pz[i], alpha);
		smoke[o + 3] = (s.tick + alpha) * DT;
		smokeHead[i] = (smokeHead[i] + 1) % SMOKE_SAMPLES;
	}

	function drawSmoke(t: number): void {
		const total = CAPACITY.fighters * SMOKE_SAMPLES;
		for (let k = 0; k < total; k++) {
			const o = k * 4;
			const age = t - smoke[o + 3];
			if (age < 0 || age > SMOKE_LIFE_S) continue;
			const drift = WORLD.bomberSpeed * age;
			if (
				!projectPoint(
					cam,
					smoke[o],
					smoke[o + 1] + age * 2,
					smoke[o + 2] + drift,
					p,
				)
			) {
				continue;
			}
			ctx.globalAlpha = 0.6 * (1 - age / SMOKE_LIFE_S);
			const r = Math.max(1, (3 + age * 4) * (cam.focal / p[2]));
			ctx.fillRect(p[0] - r * 0.5, p[1] - r * 0.5, r, r);
		}
		ctx.globalAlpha = 1;
	}

	function drawFighters(s: Snapshot, alpha: number): void {
		const f = s.fighters;
		for (let i = 0; i < f.alive.length; i++) {
			if (f.alive[i] === 0) continue;
			trackSmoke(s, i, alpha);
			drawFighter(s, i, alpha);
		}
		drawSmoke((s.tick + alpha) * DT);
	}

	function drawClouds(t: number): void {
		ctx.globalAlpha = 0.35;
		const drift = WORLD.bomberSpeed * t;
		for (let i = 0; i < CLOUDS; i++) {
			const z = (clouds[i * 3 + 2] + drift) % CLOUD_SPAN;
			if (projectPoint(cam, clouds[i * 3], clouds[i * 3 + 1], z, p)) {
				ctx.fillRect(p[0] - 1, p[1], 2, 1);
			}
		}
		ctx.globalAlpha = 1;
	}

	function drawHorizon(az: number): void {
		const cd = Math.cos(HORIZON_DIP) * 1e5;
		const y = -Math.sin(HORIZON_DIP) * 1e5;
		ctx.beginPath();
		let pen = false;
		for (let k = 0; k <= HORIZON_SEGMENTS; k++) {
			const th = az - 1.3 + (2.6 * k) / HORIZON_SEGMENTS;
			if (projectPoint(cam, Math.sin(th) * cd, y, Math.cos(th) * cd, p)) {
				if (pen) ctx.lineTo(p[0], p[1]);
				else ctx.moveTo(p[0], p[1]);
				pen = true;
			} else {
				pen = false;
			}
		}
		ctx.lineWidth = 1;
		ctx.stroke();
	}

	function drawTracers(s: Snapshot, alpha: number): void {
		const b = s.bullets;
		ctx.beginPath();
		for (let i = 0; i < b.count; i++) {
			if (b.tracer[i] === 0) continue;
			const hx = lerp(b.qx[i], b.px[i], alpha);
			const hy = lerp(b.qy[i], b.py[i], alpha);
			const hz = lerp(b.qz[i], b.pz[i], alpha);
			if (
				projectSegment(
					cam,
					hx,
					hy,
					hz,
					hx - b.vx[i] * tracerStreakS,
					hy - b.vy[i] * tracerStreakS,
					hz - b.vz[i] * tracerStreakS,
					p,
				)
			) {
				ctx.moveTo(p[0], p[1]);
				ctx.lineTo(p[2], p[3]);
			}
		}
		ctx.lineWidth = 1.6;
		ctx.stroke();
	}

	function drawSparks(now: number): void {
		const sp = fx.sparks;
		ctx.beginPath();
		for (let i = 0; i < SPARK_SLOTS; i++) {
			const o = i * 5;
			if (now - sp[o + 3] > sparkMs) continue;
			if (!projectPoint(cam, sp[o], sp[o + 1], sp[o + 2], p)) continue;
			const r = 5 * sparkScale * sp[o + 4];
			ctx.moveTo(p[0] - r, p[1]);
			ctx.lineTo(p[0] + r, p[1]);
			ctx.moveTo(p[0], p[1] - r);
			ctx.lineTo(p[0], p[1] + r);
		}
		ctx.lineWidth = 1.4;
		ctx.stroke();
	}

	function drawSight(): void {
		const radius = cam.focal * Math.tan((SIGHT.ringMil / 2) * MIL);
		const cy = cam.cy - fx.recoilMil * MIL * cam.focal;
		ctx.beginPath();
		ctx.arc(cam.cx, cy, radius, 0, Math.PI * 2);
		ctx.lineWidth = 1.2;
		ctx.stroke();
		ctx.fillRect(cam.cx - 1, cy - 1, 2, 2);
	}

	function drawBarrels(s: Snapshot): void {
		const thick = height * 0.035;
		burnt[0] = thick * 0.6;
		burnt[1] = thick * 0.35;
		ctx.lineWidth = thick;
		ctx.lineCap = "butt";
		for (let g = 0; g < 2; g++) {
			const sign = g === 0 ? -1 : 1;
			const x0 = width * (0.5 + sign * 0.16);
			const x1 = width * (0.5 + sign * 0.045);
			const y1 = height * 0.8;
			ctx.globalAlpha = BARREL_ALPHA[fx.barrelStage[g]] ?? 1;
			ctx.setLineDash(
				s.guns.barrel[g] === 1 ? [thick * 0.6, thick * 0.35] : [],
			);
			ctx.beginPath();
			ctx.moveTo(x0, height + thick);
			ctx.lineTo(x1, y1);
			ctx.stroke();
			if (fx.flash[g] === 1) {
				ctx.globalAlpha = 1;
				ctx.setLineDash(solid);
				ctx.lineWidth = 1.5;
				ctx.beginPath();
				for (let k = 0; k < 6; k++) {
					const a = (k / 6) * Math.PI * 2 + g;
					ctx.moveTo(x1, y1);
					ctx.lineTo(x1 + Math.cos(a) * thick, y1 + Math.sin(a) * thick);
				}
				ctx.stroke();
				ctx.lineWidth = thick;
				fx.flash[g] = 0;
			}
		}
		ctx.globalAlpha = 1;
		ctx.setLineDash(solid);
	}

	function drawDebug(lines: readonly string[]): void {
		ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
		for (let i = 0; i < lines.length; i++) {
			ctx.fillText(lines[i] ?? "", 12, 20 + i * 15);
		}
	}

	const view: SkyView = {
		debugLines: null,
		resize(w, h, ratio) {
			width = Math.max(1, w);
			height = Math.max(1, h);
			dpr = ratio;
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
		},
		consume(events, nowMs) {
			fx.now = nowMs;
			dispatchViewEvents(fx, events);
		},
		setTuning(tuning) {
			tracerStreakS = tuning.tracerStreakMs * 0.001;
			sparkMs = tuning.sparkMs;
			sparkScale = tuning.sparkScale;
		},
		render(s, alpha, nowMs) {
			decayFx(fx, Math.max(0, nowMs - lastNow));
			lastNow = nowMs;
			fx.now = nowMs;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.fillStyle = colors.bg;
			ctx.fillRect(0, 0, width, height);
			ctx.fillStyle = colors.ink;
			ctx.strokeStyle = colors.ink;
			const m = s.mount;
			const az = lerp(m[MOUNT_PREV_AZ], m[MOUNT_AZ], alpha) + fx.kickAz;
			const el = lerp(m[MOUNT_PREV_EL], m[MOUNT_EL], alpha) + fx.kickEl;
			aimCamera(cam, az, el, width, height, FOV);
			drawClouds((s.tick + alpha) * DT);
			drawHorizon(az);
			drawFighters(s, alpha);
			drawTracers(s, alpha);
			drawSparks(nowMs);
			drawSight();
			drawBarrels(s);
			if (view.debugLines) drawDebug(view.debugLines);
		},
	};
	return view;
}
