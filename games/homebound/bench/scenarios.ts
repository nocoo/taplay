import { heapStats } from "bun:jsc";

import { PATTERN } from "../src/content/patterns";
import { CAPACITY, GUN, MISSION_PHASE } from "../src/content/tunables";
import { type Command, createCommand } from "../src/sim/commands";
import { ALL_M1_FLAGS, MODE } from "../src/sim/config";
import { clearEvents } from "../src/sim/events";
import { step } from "../src/sim/step";
import { spawnBullet } from "../src/sim/systems/ballistics";
import { spawnFighter, updateFighters } from "../src/sim/systems/fighters-ai";
import {
	CREW_COOLDOWN,
	CREW_LAST_PHASE,
	createWorld,
	MIS_PHASE,
	WOUND,
	type World,
} from "../src/sim/world";

export interface Scenario {
	world: World;
	cmd: Command;
	restore(): void;
}

const WORST_PATTERNS = [PATTERN.a1, PATTERN.a2, PATTERN.a3, PATTERN.a5];

export function worstCaseScenario(seed: number): Scenario {
	const w = createWorld(seed, { mode: MODE.mission, flags: ALL_M1_FLAGS });
	w.mission[MIS_PHASE] = MISSION_PHASE.egress;
	w.crew[CREW_LAST_PHASE] = MISSION_PHASE.egress;
	for (let i = 0; i < CAPACITY.fighters; i++) {
		spawnFighter(
			w,
			i % 2,
			WORST_PATTERNS[i % WORST_PATTERNS.length] ?? PATTERN.a1,
			i % 4 < 2 ? 1 : -1,
		);
	}
	for (let t = 0; t < 120 * 7; t++) updateFighters(w);
	const f = w.fighters;
	f.nerve.fill(1000);
	f.spotted.fill(1);
	f.spotReadyTick.fill(0);
	w.crew[CREW_COOLDOWN] = 0;
	w.gunner.wound[0] = WOUND.light;
	// Keep exposure below KIA during multi-step retention checks while exercising TailHit + EnemyFiring.
	w.gunner.exposure[0] = -100;
	w.gunner.nextTailHit[0] = -99.95;
	let k = 0;
	while (w.bullets.count < CAPACITY.bullets) {
		const target = k % CAPACITY.fighters;
		const x = f.px[target];
		const y = f.py[target];
		const z = f.pz[target];
		const range = Math.sqrt(x * x + y * y + z * z);
		const back = 10 + (k % 23) * 9;
		const s = Math.max(0.05, (range - back) / range);
		const miss = ((k % 7) - 3) * 2.5;
		const dx = x + miss;
		const dy = y - miss * 0.5;
		const dn = Math.sqrt(dx * dx + dy * dy + z * z);
		const mv = GUN.muzzleVelocity * 0.9;
		spawnBullet(
			w,
			k % 2,
			k % 5 === 0,
			x * s,
			y * s,
			z * s,
			(dx / dn) * mv,
			(dy / dn) * mv,
			(z / dn) * mv,
			0,
		);
		k++;
	}
	const template = w.hashViews.map((view) => view.slice());
	const tick = w.tick;
	const count = w.bullets.count;
	const cmd = createCommand();
	cmd.fire = true;
	return {
		world: w,
		cmd,
		restore() {
			for (let i = 0; i < template.length; i++) {
				w.hashViews[i]?.set(template[i] ?? new Uint8Array(0));
			}
			w.tick = tick;
			w.bullets.count = count;
			clearEvents(w.events);
		},
	};
}

export function retainedObjectDelta(steps: number): number {
	const scenario = worstCaseScenario(9);
	for (let i = 0; i < 2000; i++) {
		step(scenario.world, scenario.cmd);
		clearEvents(scenario.world.events);
		if (i % 200 === 199) scenario.restore();
	}
	Bun.gc(true);
	const before = heapStats().objectCount;
	for (let i = 0; i < steps; i++) {
		step(scenario.world, scenario.cmd);
		clearEvents(scenario.world.events);
		if (i % 200 === 199) scenario.restore();
	}
	Bun.gc(true);
	return heapStats().objectCount - before;
}
