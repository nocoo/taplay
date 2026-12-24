export const EVENT_KINDS = [
	"ShotFired",
	"BulletHit",
	"FighterDamaged",
	"FighterDestroyed",
	"FighterAborted",
	"GunHeatStage",
	"TraverseLimit",
	"PhaseChanged",
	"EnemyFiring",
	"NearMiss",
	"TailHit",
	"GunnerWounded",
	"Callout",
	"GunJammed",
	"BeltLow",
	"BeltEmpty",
] as const;

export type EventKindName = (typeof EVENT_KINDS)[number];

export const EV = {
	ShotFired: 0,
	BulletHit: 1,
	FighterDamaged: 2,
	FighterDestroyed: 3,
	FighterAborted: 4,
	GunHeatStage: 5,
	TraverseLimit: 6,
	PhaseChanged: 7,
	EnemyFiring: 8,
	NearMiss: 9,
	TailHit: 10,
	GunnerWounded: 11,
	Callout: 12,
	GunJammed: 13,
	BeltLow: 14,
	BeltEmpty: 15,
} as const satisfies Record<EventKindName, number>;

export const DESTROYED_BY_TOTAL = 4;

export function packCalloutA(speaker: number, intent: number): number {
	return ((speaker & 0xff) << 8) | (intent & 0xff);
}

export function packCalloutB(
	clock: number,
	elevation: number,
	count: number,
): number {
	return (
		((clock & 0xff) << 8) |
		(((elevation + 1) & 0x0f) << 4) |
		(Math.min(15, count) & 0x0f)
	);
}

export function unpackSpeaker(a: number): number {
	return (a >>> 8) & 0xff;
}

export function unpackIntent(a: number): number {
	return a & 0xff;
}

export function unpackClock(b: number): number {
	return (b >>> 8) & 0xff;
}

export function unpackElevation(b: number): number {
	return ((b >>> 4) & 0x0f) - 1;
}

export function unpackCount(b: number): number {
	return b & 0x0f;
}

export type GameEvent =
	| {
			kind: "ShotFired";
			tick: number;
			gun: number;
			tracer: boolean;
			x: number;
			y: number;
			z: number;
			heat: number;
	  }
	| {
			kind: "BulletHit";
			tick: number;
			fighter: number;
			zone: number;
			x: number;
			y: number;
			z: number;
			damage: number;
	  }
	| {
			kind: "FighterDamaged" | "FighterAborted" | "EnemyFiring" | "NearMiss";
			tick: number;
			fighter: number;
			x: number;
			y: number;
			z: number;
	  }
	| {
			kind: "FighterDestroyed";
			tick: number;
			fighter: number;
			zone: number;
			x: number;
			y: number;
			z: number;
	  }
	| { kind: "GunHeatStage"; tick: number; gun: number; stage: number }
	| { kind: "TraverseLimit"; tick: number; axis: number; side: number }
	| { kind: "PhaseChanged"; tick: number; phase: number }
	| {
			kind: "TailHit";
			tick: number;
			crack: number;
			fighter: number;
			x: number;
			y: number;
			z: number;
			exposure: number;
	  }
	| {
			kind: "GunnerWounded";
			tick: number;
			wound: number;
			fighter: number;
			x: number;
			y: number;
			z: number;
			exposure: number;
	  }
	| {
			kind: "Callout";
			tick: number;
			speaker: number;
			intent: number;
			clock: number;
			elevation: number;
			count: number;
	  }
	| { kind: "GunJammed"; tick: number; gun: number; jam: number }
	| { kind: "BeltLow"; tick: number; gun: number; remaining: number }
	| { kind: "BeltEmpty"; tick: number; gun: number };

export interface EventBuffer {
	readonly capacity: number;
	readonly kind: Uint8Array;
	readonly tick: Uint32Array;
	readonly a: Int32Array;
	readonly b: Int32Array;
	readonly x: Float64Array;
	readonly y: Float64Array;
	readonly z: Float64Array;
	readonly f: Float64Array;
	start: number;
	count: number;
	dropped: number;
}

export function createEventBuffer(capacity: number): EventBuffer {
	return {
		capacity,
		kind: new Uint8Array(capacity),
		tick: new Uint32Array(capacity),
		a: new Int32Array(capacity),
		b: new Int32Array(capacity),
		x: new Float64Array(capacity),
		y: new Float64Array(capacity),
		z: new Float64Array(capacity),
		f: new Float64Array(capacity),
		start: 0,
		count: 0,
		dropped: 0,
	};
}

export function emitEvent(
	buf: EventBuffer,
	kind: number,
	tick: number,
	a: number,
	b: number,
	x: number,
	y: number,
	z: number,
	f: number,
): void {
	let i: number;
	if (buf.count < buf.capacity) {
		i = (buf.start + buf.count) % buf.capacity;
		buf.count++;
	} else {
		i = buf.start;
		buf.start = (buf.start + 1) % buf.capacity;
		buf.dropped++;
	}
	buf.kind[i] = kind;
	buf.tick[i] = tick;
	buf.a[i] = a;
	buf.b[i] = b;
	buf.x[i] = x;
	buf.y[i] = y;
	buf.z[i] = z;
	buf.f[i] = f;
}

export function eventSlot(buf: EventBuffer, n: number): number {
	return (buf.start + n) % buf.capacity;
}

export function clearEvents(buf: EventBuffer): void {
	buf.start = 0;
	buf.count = 0;
}

export function readEvent(buf: EventBuffer, n: number): GameEvent {
	const i = eventSlot(buf, n);
	const tick = buf.tick[i];
	const x = buf.x[i];
	const y = buf.y[i];
	const z = buf.z[i];
	const kind = EVENT_KINDS[buf.kind[i]];
	switch (kind) {
		case "ShotFired":
			return {
				kind,
				tick,
				gun: buf.a[i],
				tracer: buf.b[i] === 1,
				x,
				y,
				z,
				heat: buf.f[i],
			};
		case "BulletHit":
			return {
				kind,
				tick,
				fighter: buf.a[i],
				zone: buf.b[i],
				x,
				y,
				z,
				damage: buf.f[i],
			};
		case "FighterDestroyed":
			return { kind, tick, fighter: buf.a[i], zone: buf.b[i], x, y, z };
		case "GunHeatStage":
			return { kind, tick, gun: buf.a[i], stage: buf.b[i] };
		case "TraverseLimit":
			return { kind, tick, axis: buf.a[i], side: buf.b[i] };
		case "PhaseChanged":
			return { kind, tick, phase: buf.a[i] };
		case "TailHit":
			return {
				kind,
				tick,
				crack: buf.a[i],
				fighter: buf.b[i],
				x,
				y,
				z,
				exposure: buf.f[i],
			};
		case "GunnerWounded":
			return {
				kind,
				tick,
				wound: buf.a[i],
				fighter: buf.b[i],
				x,
				y,
				z,
				exposure: buf.f[i],
			};
		case "Callout":
			return {
				kind,
				tick,
				speaker: unpackSpeaker(buf.a[i]),
				intent: unpackIntent(buf.a[i]),
				clock: unpackClock(buf.b[i]),
				elevation: unpackElevation(buf.b[i]),
				count: unpackCount(buf.b[i]),
			};
		case "GunJammed":
			return { kind, tick, gun: buf.a[i], jam: buf.b[i] };
		case "BeltLow":
			return { kind, tick, gun: buf.a[i], remaining: buf.b[i] };
		case "BeltEmpty":
			return { kind, tick, gun: buf.a[i] };
		default:
			return { kind, tick, fighter: buf.a[i], x, y, z };
	}
}
