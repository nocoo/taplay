import { ZONE_COUNT } from "../content/fighters";
import {
	CAPACITY,
	DIRECTOR,
	ENEMY_FIRE,
	GUN,
	SIM_HZ,
} from "../content/tunables";
import {
	defaultFlagsForMode,
	FLAG,
	type GameMode,
	hasFlag,
	MODE,
	sanitizeFlags,
} from "./config";
import { createEventBuffer, type EventBuffer } from "./events";
import { createRngState, nextRange, RNG, seedRng } from "./rng";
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

export const WOUND = {
	none: 0,
	light: 1,
	heavy: 2,
	kia: 3,
} as const;

export const JAM = {
	none: 0,
	feed: 1,
	ruptured: 2,
} as const;

export const RELOAD = {
	none: 0,
	feeding: 1,
	needsClose: 2,
	needsCharge: 3,
} as const;

export const CREW_COOLDOWN = 0;
export const CREW_LAST_PHASE = 1;
export const CREW_BOMBS_CALLED = 2;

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
	jams: 11,
	jamsCleared: 12,
	reloads: 13,
} as const;

export const HERMITE_STRIDE = 12;

export interface Guns {
	heat: Float64Array;
	cool: Float64Array;
	shots: Uint32Array;
	stage: Uint8Array;
	barrel: Uint8Array;
	belt: Uint16Array;
	jam: Uint8Array;
	jamStress: Float64Array;
	jamThreshold: Float64Array;
	coverOpen: Uint8Array;
	reloadStep: Uint8Array;
	jamProgress: Float64Array;
	reloadProgress: Float64Array;
	emptyWarned: Uint8Array;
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
	firing: Uint8Array;
	fireTick: Uint16Array;
	unopposedTicks: Uint16Array;
	exposureDealt: Float64Array;
	minFireRange: Float64Array;
	lastOpposedTick: Uint32Array;
	hitCockpit: Uint8Array;
	spotted: Uint8Array;
	spotReadyTick: Uint32Array;
}

export interface Gunner {
	exposure: Float64Array;
	nextTailHit: Float64Array;
	swayAz: Float64Array;
	swayEl: Float64Array;
	viewBlend: Float64Array;
	prevViewBlend: Float64Array;
	driftAz: Float64Array;
	driftEl: Float64Array;
	driftTimer: Uint16Array;
	wound: Uint8Array;
	cracks: Uint8Array;
	selectedGun: Uint8Array;
	spareCans: Uint8Array;
	prevActionR: Uint8Array;
	fireBuffer: Uint8Array;
}

export interface Incidents {
	count: Uint8Array;
	tick: Uint32Array;
	fighterType: Uint8Array;
	pattern: Uint8Array;
	clock: Uint8Array;
	elevation: Int8Array;
	minRange: Float64Array;
	fireTicks: Uint16Array;
	unopposedTicks: Uint16Array;
	exposure: Float64Array;
	woundAfter: Uint8Array;
	inCockpit: Uint8Array;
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
	readonly gunner: Gunner;
	readonly crew: Int32Array;
	readonly incidents: Incidents;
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
	const ni = CAPACITY.incidents;
	const rng = createRngState();
	seedRng(rng, seed >>> 0);
	const guns: Guns = {
		heat: f64(2),
		cool: f64(2),
		shots: new Uint32Array(2),
		stage: new Uint8Array(2),
		barrel: new Uint8Array(2),
		belt: new Uint16Array(2).fill(GUN.beltCapacity),
		jam: new Uint8Array(2),
		jamStress: f64(2),
		jamThreshold: f64(2),
		coverOpen: new Uint8Array(2),
		reloadStep: new Uint8Array(2),
		jamProgress: f64(2),
		reloadProgress: f64(2),
		emptyWarned: new Uint8Array(2),
	};
	if (hasFlag(flags, FLAG.jams)) {
		guns.jamThreshold[0] = nextRange(
			rng,
			RNG.jam,
			GUN.jamThresholdRange[0],
			GUN.jamThresholdRange[1],
		);
		guns.jamThreshold[1] = nextRange(
			rng,
			RNG.jam,
			GUN.jamThresholdRange[0],
			GUN.jamThresholdRange[1],
		);
	}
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
		firing: new Uint8Array(nf),
		fireTick: new Uint16Array(nf),
		unopposedTicks: new Uint16Array(nf),
		exposureDealt: f64(nf),
		minFireRange: f64(nf),
		lastOpposedTick: new Uint32Array(nf),
		hitCockpit: new Uint8Array(nf),
		spotted: new Uint8Array(nf),
		spotReadyTick: new Uint32Array(nf),
	};
	const gunner: Gunner = {
		exposure: f64(1),
		nextTailHit: f64(1),
		swayAz: f64(1),
		swayEl: f64(1),
		viewBlend: f64(1),
		prevViewBlend: f64(1),
		driftAz: f64(1),
		driftEl: f64(1),
		driftTimer: new Uint16Array(1),
		wound: new Uint8Array(1),
		cracks: new Uint8Array(1),
		selectedGun: new Uint8Array(1),
		spareCans: new Uint8Array(1).fill(GUN.spareCans),
		prevActionR: new Uint8Array(1),
		fireBuffer: new Uint8Array(1),
	};
	gunner.nextTailHit[0] = ENEMY_FIRE.tailHitStep;
	const crew = new Int32Array(3);
	crew[CREW_LAST_PHASE] = -1;
	const incidents: Incidents = {
		count: new Uint8Array(1),
		tick: new Uint32Array(ni),
		fighterType: new Uint8Array(ni),
		pattern: new Uint8Array(ni),
		clock: new Uint8Array(ni),
		elevation: new Int8Array(ni),
		minRange: f64(ni),
		fireTicks: new Uint16Array(ni),
		unopposedTicks: new Uint16Array(ni),
		exposure: f64(ni),
		woundAfter: new Uint8Array(ni),
		inCockpit: new Uint8Array(ni),
	};
	guns.cool[1] = 30 / GUN.rpm;
	const mount = f64(8);
	const mountLimit = new Int8Array(2);
	const director = new Int32Array(5);
	director[DIR_TIMER] = Math.round(DIRECTOR.firstBreatherSeconds * SIM_HZ);
	const directorBudget = f64(1);
	const mission = new Int32Array(4);
	const stats = new Uint32Array(14);
	const tuning = createTuning();
	if (config.tuning) applySimTuning(tuning, config.tuning);
	const hashViews: Uint8Array[] = [];
	for (const group of [
		{
			rng,
			mount,
			mountLimit,
			crew,
			director,
			directorBudget,
			mission,
			stats,
			tuning,
		},
		guns,
		bullets,
		fighters,
		gunner,
		incidents,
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
		gunner,
		crew,
		incidents,
		director,
		directorBudget,
		mission,
		stats,
		tuning,
		events: createEventBuffer(CAPACITY.events),
		hashViews,
	};
}
