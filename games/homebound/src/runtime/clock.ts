import { SIM_HZ } from "../content/tunables";

export const STEP_MS = 1000 / SIM_HZ;
export const MAX_STEPS_PER_FRAME = 5;
export const MAX_FRAME_MS = 250;

export interface FrameClock {
	acc: number;
	last: number;
}

export function createFrameClock(now: number): FrameClock {
	return { acc: 0, last: now };
}

export function resetFrameClock(clock: FrameClock, now: number): void {
	clock.acc = 0;
	clock.last = now;
}

export function planSteps(clock: FrameClock, now: number): number {
	const elapsed = Math.min(Math.max(now - clock.last, 0), MAX_FRAME_MS);
	clock.last = now;
	clock.acc += elapsed;
	const steps = Math.floor(clock.acc / STEP_MS);
	if (steps > MAX_STEPS_PER_FRAME) {
		clock.acc %= STEP_MS;
		return MAX_STEPS_PER_FRAME;
	}
	clock.acc -= steps * STEP_MS;
	return steps;
}

export function frameAlpha(clock: FrameClock): number {
	return clock.acc / STEP_MS;
}
