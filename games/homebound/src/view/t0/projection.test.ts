import { describe, expect, test } from "bun:test";

import {
	aimCamera,
	cameraDepth,
	createCamera,
	projectPoint,
	projectSegment,
} from "./projection";

const FOV = (75 * Math.PI) / 180;

describe("T0 projection", () => {
	test("the boresight projects to the screen centre", () => {
		const cam = createCamera();
		aimCamera(cam, 0.2, -0.1, 1600, 900, FOV);
		const out = new Float64Array(3);
		const d = 400;
		const x = Math.sin(0.2) * Math.cos(-0.1) * d;
		const y = Math.sin(-0.1) * d;
		const z = Math.cos(0.2) * Math.cos(-0.1) * d;
		expect(projectPoint(cam, x, y, z, out)).toBe(true);
		expect(out[0]).toBeCloseTo(800, 6);
		expect(out[1]).toBeCloseTo(450, 6);
		expect(out[2]).toBeCloseTo(d, 6);
		expect(cameraDepth(cam, x, y, z)).toBeCloseTo(d, 6);
	});

	test("right is +X and up is +Y on screen", () => {
		const cam = createCamera();
		aimCamera(cam, 0, 0, 1000, 500, FOV);
		const out = new Float64Array(3);
		projectPoint(cam, 10, 10, 100, out);
		expect(out[0]).toBeGreaterThan(500);
		expect(out[1]).toBeLessThan(250);
		expect(projectPoint(cam, 0, 0, -10, out)).toBe(false);
	});

	test("a 9.9 m wingspan fills the 35 mil ring at about 283 m", () => {
		const cam = createCamera();
		aimCamera(cam, 0, 0, 1600, 900, FOV);
		const a = new Float64Array(3);
		const b = new Float64Array(3);
		projectPoint(cam, -4.95, 0, 283, a);
		projectPoint(cam, 4.95, 0, 283, b);
		const ringDiameter = 2 * cam.focal * Math.tan(0.0175);
		expect(Math.abs(b[0]! - a[0]! - ringDiameter)).toBeLessThan(0.5);
	});

	test("segments crossing the near plane are clipped, behind ones dropped", () => {
		const cam = createCamera();
		aimCamera(cam, 0, 0, 1000, 500, FOV);
		const out = new Float64Array(4);
		expect(projectSegment(cam, 0, 0, -5, 0, 0, -1, out)).toBe(false);
		expect(projectSegment(cam, 1, 0, -5, 1, 0, 10, out)).toBe(true);
		expect(Number.isFinite(out[0]!) && Number.isFinite(out[2]!)).toBe(true);
		expect(projectSegment(cam, 1, 0, 10, 1, 0, -5, out)).toBe(true);
		expect(out[0]).toBeCloseTo(500 + cam.focal / 10, 6);
		expect(projectSegment(cam, 0, 1, 20, 0, 2, 40, out)).toBe(true);
		expect(out[1]).toBeCloseTo(250 - cam.focal / 20, 6);
	});
});
