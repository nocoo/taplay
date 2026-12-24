import { DT, MIL, SIGHT, WORLD } from "../../content/tunables";
import type { EventBuffer } from "../../sim/events";
import {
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
const TRACER_STREAK_S = 0.012;
const BARREL_ALPHA = [0.22, 0.45, 0.7, 1] as const;

export const PALETTES = {
	green: { ink: "#3dff7a", bg: "#010402" },
	amber: { ink: "#ffb340", bg: "#040201" },
} as const;

export type PaletteName = keyof typeof PALETTES;

export interface SkyView {
	resize(width: number, height: number, dpr: number): void;
	consume(events: EventBuffer, nowMs: number): void;
	render(s: Snapshot, alpha: number, nowMs: number): void;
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
					hx - b.vx[i] * TRACER_STREAK_S,
					hy - b.vy[i] * TRACER_STREAK_S,
					hz - b.vz[i] * TRACER_STREAK_S,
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
			if (now - sp[o + 3] > SPARK_MS) continue;
			if (!projectPoint(cam, sp[o], sp[o + 1], sp[o + 2], p)) continue;
			const r = 3 * sp[o + 4];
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
				ctx.setLineDash([]);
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
		ctx.setLineDash([]);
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
			drawTracers(s, alpha);
			drawSparks(nowMs);
			drawSight();
			drawBarrels(s);
			if (view.debugLines) drawDebug(view.debugLines);
		},
	};
	return view;
}
