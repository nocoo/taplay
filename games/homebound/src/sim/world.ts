import { ZONE_COUNT } from "../content/fighters";
import { CAPACITY, DIRECTOR, GUN, SIM_HZ } from "../content/tunables";
import {
	defaultFlagsForMode,
	type GameMode,
	MODE,
	sanitizeFlags,
} from "./config";
import { createEventBuffer, type EventBuffer } from "./events";
import { createRngState, seedRng } from "./rng";
import { applySimTuning, createTuning, type SimTuning } from "./tuning";

export const AI = {
	approach: 0,
	setup: 1,
	run: 2,
	break: 3,
	reattack: 4,
	leave: 5,
	destroyed: 6,
} as const;

export const MOUNT_AZ = 0;
export const MOUNT_EL = 1;
export const MOUNT_AZ_VEL = 2;
export const MOUNT_EL_VEL = 3;
export const MOUNT_AZ_TARGET = 4;
export const MOUNT_EL_TARGET = 5;
export const MOUNT_PREV_AZ = 6;
export const MOUNT_PREV_EL = 7;

export const DIR_WAVE = 0;
export const DIR_PHASE = 1;
export const DIR_TIMER = 2;
export const DIR_TO_SPAWN = 3;
export const DIR_NEXT_UID = 4;
export const PHASE_BREATHER = 0;
export const PHASE_WAVE = 1;

export const OUTCOME = {
	active: 0,
	victory: 1,
	kia: 2,
} as const;

export const MIS_PHASE = 0;
export const MIS_PHASE_TICK = 1;
export const MIS_OUTCOME = 2;
export const MIS_END_TICK = 3;

export const STAT = {
	shots: 0,
	tracers: 1,
	hits: 2,
	kills: 3,
	damaged: 4,
	aborted: 5,
	spawned: 6,
	nearMisses: 7,
	waves: 8,
	killsBf109: 9,
	killsFw190: 10,
} as const;

export const HERMITE_STRIDE = 12;

export interface Guns {
	heat: Float64Array;
	cool: Float64Array;
	shots: Uint32Array;
	stage: Uint8Array;
	barrel: Uint8Array;
}

export interface Bullets {
	count: number;
	px: Float64Array;
	py: Float64Array;
	pz: Float64Array;
	qx: Float64Array;
	qy: Float64Array;
	qz: Float64Array;
	vx: Float64Array;
	vy: Float64Array;
	vz: Float64Array;
	age: Uint16Array;
	tracer: Uint8Array;
	gun: Uint8Array;
	nerveMask: Uint16Array;
}

export interface Fighters {
	alive: Uint8Array;
	uid: Uint32Array;
	type: Uint8Array;
	pattern: Uint8Array;
	mirror: Int8Array;
	state: Uint8Array;
	leg: Uint8Array;
	legTick: Uint32Array;
	legTicks: Uint32Array;
	stateTick: Uint32Array;
	hermite: Float64Array;
	px: Float64Array;
	py: Float64Array;
	pz: Float64Array;
	qx: Float64Array;
	qy: Float64Array;
	qz: Float64Array;
	vx: Float64Array;
	vy: Float64Array;
	vz: Float64Array;
	fx: Float64Array;
	fy: Float64Array;
	fz: Float64Array;
	ux: Float64Array;
	uy: Float64Array;
	uz: Float64Array;
	speed: Float64Array;
	nerve: Float64Array;
	damage: Float64Array;
	damageTotal: Float64Array;
	smoking: Uint8Array;
}

export interface WorldConfig {
	mode?: GameMode;
	flags?: number;
	tuning?: Partial<SimTuning> | ArrayLike<number>;
}

export interface World {
	readonly seed: number;
	readonly mode: GameMode;
	readonly flags: number;
	tick: number;
	readonly rng: Uint32Array;
	readonly mount: Float64Array;
	readonly mountLimit: Int8Array;
	readonly guns: Guns;
	readonly bullets: Bullets;
	readonly fighters: Fighters;
	readonly director: Int32Array;
	readonly directorBudget: Float64Array;
	readonly mission: Int32Array;
	readonly stats: Uint32Array;
	readonly tuning: Float64Array;
	readonly events: EventBuffer;
	readonly hashViews: readonly Uint8Array[];
}

function f64(n: number): Float64Array {
	return new Float64Array(n);
}

export function createWorld(seed: number, config: WorldConfig = {}): World {
	const mode = config.mode ?? MODE.range;
	const flags = sanitizeFlags(
		config.flags === undefined ? defaultFlagsForMode(mode) : config.flags,
	);
	const nb = CAPACITY.bullets;
	const nf = CAPACITY.fighters;
	const rng = createRngState();
	seedRng(rng, seed >>> 0);
	const guns: Guns = {
		heat: f64(2),
		cool: f64(2),
		shots: new Uint32Array(2),
		stage: new Uint8Array(2),
		barrel: new Uint8Array(2),
	};
	const bullets: Bullets = {
		count: 0,
		px: f64(nb),
		py: f64(nb),
		pz: f64(nb),
		qx: f64(nb),
		qy: f64(nb),
		qz: f64(nb),
		vx: f64(nb),
		vy: f64(nb),
		vz: f64(nb),
		age: new Uint16Array(nb),
		tracer: new Uint8Array(nb),
		gun: new Uint8Array(nb),
		nerveMask: new Uint16Array(nb),
	};
	const fighters: Fighters = {
		alive: new Uint8Array(nf),
		uid: new Uint32Array(nf),
		type: new Uint8Array(nf),
		pattern: new Uint8Array(nf),
		mirror: new Int8Array(nf),
		state: new Uint8Array(nf),
		leg: new Uint8Array(nf),
		legTick: new Uint32Array(nf),
		legTicks: new Uint32Array(nf),
		stateTick: new Uint32Array(nf),
		hermite: f64(nf * HERMITE_STRIDE),
		px: f64(nf),
		py: f64(nf),
		pz: f64(nf),
		qx: f64(nf),
		qy: f64(nf),
		qz: f64(nf),
		vx: f64(nf),
		vy: f64(nf),
		vz: f64(nf),
		fx: f64(nf),
		fy: f64(nf),
		fz: f64(nf),
		ux: f64(nf),
		uy: f64(nf),
		uz: f64(nf),
		speed: f64(nf),
		nerve: f64(nf),
		damage: f64(nf * ZONE_COUNT),
		damageTotal: f64(nf),
		smoking: new Uint8Array(nf),
	};
	guns.cool[1] = 30 / GUN.rpm;
	const mount = f64(8);
	const mountLimit = new Int8Array(2);
	const director = new Int32Array(5);
	director[DIR_TIMER] = Math.round(DIRECTOR.firstBreatherSeconds * SIM_HZ);
	const directorBudget = f64(1);
	const mission = new Int32Array(4);
	const stats = new Uint32Array(11);
	const tuning = createTuning();
	if (config.tuning) applySimTuning(tuning, config.tuning);
	const hashViews: Uint8Array[] = [];
	for (const group of [
		{
			rng,
			mount,
			mountLimit,
			director,
			directorBudget,
			mission,
			stats,
			tuning,
		},
		guns,
		bullets,
		fighters,
	]) {
		for (const value of Object.values(group)) {
			if (ArrayBuffer.isView(value)) {
				hashViews.push(
					new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
				);
			}
		}
	}
	return {
		seed: seed >>> 0,
		mode,
		flags,
		tick: 0,
		rng,
		mount,
		mountLimit,
		guns,
		bullets,
		fighters,
		director,
		directorBudget,
		mission,
		stats,
		tuning,
		events: createEventBuffer(CAPACITY.events),
		hashViews,
	};
}
