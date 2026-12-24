import { createCommand } from "../src/sim/commands";
import { M1_DEFAULT_FLAGS, MODE } from "../src/sim/config";
import { clearEvents } from "../src/sim/events";
import { step } from "../src/sim/step";
import { createWorld, STAT } from "../src/sim/world";
import { createAimBot, EXPERT_BOT } from "../test/bots/aim-bot";
import { retainedObjectDelta, worstCaseScenario } from "./scenarios";

const STEP_P99_BUDGET_MS = 0.25;
const ALLOC_STEPS = 50_000;
const RETAINED_TOLERANCE = 64;
const SAMPLES = 20_000;

function out(line: string): void {
	process.stdout.write(`${line}\n`);
}

function summarize(samples: Float64Array): string {
	const sorted = Float64Array.from(samples).sort();
	const at = (p: number) =>
		sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
	const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
	return `p50 ${at(0.5).toFixed(4)} ms · p99 ${at(0.99).toFixed(4)} ms · p99.9 ${at(0.999).toFixed(4)} ms · max ${at(1).toFixed(4)} ms · mean ${mean.toFixed(4)} ms`;
}

function p99(samples: Float64Array): number {
	const sorted = Float64Array.from(samples).sort();
	return sorted[Math.floor(0.99 * sorted.length)] ?? 0;
}

const scenario = worstCaseScenario(7);
for (let i = 0; i < 3000; i++) {
	scenario.restore();
	step(scenario.world, scenario.cmd);
}
const worst = new Float64Array(SAMPLES);
for (let i = 0; i < SAMPLES; i++) {
	scenario.restore();
	const t0 = Bun.nanoseconds();
	step(scenario.world, scenario.cmd);
	worst[i] = (Bun.nanoseconds() - t0) / 1e6;
}

const typical = new Float64Array(120 * 360);
{
	const w = createWorld(7, { mode: MODE.mission, flags: M1_DEFAULT_FLAGS });
	const cmd = createCommand();
	const bot = createAimBot(EXPERT_BOT);
	for (let i = 0; i < typical.length; i++) {
		bot.decide(w, cmd);
		const t0 = Bun.nanoseconds();
		step(w, cmd);
		typical[i] = (Bun.nanoseconds() - t0) / 1e6;
		clearEvents(w.events);
	}
	out(
		`typical mission session: 360 s, kills ${w.stats[STAT.kills]}, shots ${w.stats[STAT.shots]}`,
	);
}

const retained = retainedObjectDelta(ALLOC_STEPS);

out(
	`homebound bench:sim · bun ${Bun.version} · ${process.platform}/${process.arch}`,
);
out(
	`worst case (16 fighters + 512 rounds + enemy fire + callouts, ${SAMPLES} steps): ${summarize(worst)}`,
);
out(`typical session (${typical.length} steps): ${summarize(typical)}`);
out(`live objects retained after ${ALLOC_STEPS} worst-case steps: ${retained}`);

const failures: string[] = [];
if (p99(worst) >= STEP_P99_BUDGET_MS) {
	failures.push(
		`worst-case p99 ${p99(worst).toFixed(4)} ms >= ${STEP_P99_BUDGET_MS} ms`,
	);
}
if (retained > RETAINED_TOLERANCE) {
	failures.push(`retained ${retained} objects > ${RETAINED_TOLERANCE}`);
}
if (failures.length > 0) {
	out(`FAIL · ${failures.join(" · ")}`);
	process.exit(1);
}
out(`PASS · step p99 < ${STEP_P99_BUDGET_MS} ms · no retained growth`);
