import {
	EVENT_KINDS,
	type EventBuffer,
	type EventKindName,
	eventSlot,
} from "../../sim/events";

export interface AudioPort {
	at(tick: number): number;
	gunShot(gun: number, when: number): void;
	bulletHit(x: number, y: number, z: number, when: number): void;
	engineSputter(fighter: number, when: number): void;
	explosion(x: number, y: number, z: number, when: number): void;
	gunTimbre(gun: number, stage: number): void;
	traverseStop(when: number): void;
	phaseChanged(phase: number): void;
	enemyCannon(x: number, y: number, z: number, when: number): void;
	nearMiss(x: number, y: number, z: number, when: number): void;
	tailHit(when: number): void;
	gunnerWounded(wound: number, when: number): void;
	callout(when: number): void;
	gunJammed(gun: number, when: number): void;
	beltLow(gun: number, when: number): void;
	beltEmpty(gun: number, when: number): void;
}

export type AudioHandler = (port: AudioPort, e: EventBuffer, i: number) => void;

export const AUDIO_T0_FEEDBACK: Readonly<
	Record<EventKindName, AudioHandler | null>
> = {
	ShotFired: (port, e, i) => port.gunShot(e.a[i], port.at(e.tick[i])),
	BulletHit: (port, e, i) =>
		port.bulletHit(e.x[i], e.y[i], e.z[i], port.at(e.tick[i])),
	FighterDamaged: (port, e, i) =>
		port.engineSputter(e.a[i], port.at(e.tick[i])),
	FighterDestroyed: (port, e, i) =>
		port.explosion(e.x[i], e.y[i], e.z[i], port.at(e.tick[i])),
	FighterAborted: null,
	GunHeatStage: (port, e, i) => port.gunTimbre(e.a[i], e.b[i]),
	TraverseLimit: (port, e, i) => port.traverseStop(port.at(e.tick[i])),
	PhaseChanged: (port, e, i) => port.phaseChanged(e.a[i]),
	EnemyFiring: (port, e, i) =>
		port.enemyCannon(e.x[i], e.y[i], e.z[i], port.at(e.tick[i])),
	NearMiss: (port, e, i) =>
		port.nearMiss(e.x[i], e.y[i], e.z[i], port.at(e.tick[i])),
	TailHit: (port, e, i) => port.tailHit(port.at(e.tick[i])),
	GunnerWounded: (port, e, i) => port.gunnerWounded(e.a[i], port.at(e.tick[i])),
	Callout: (port, e, i) => port.callout(port.at(e.tick[i])),
	GunJammed: (port, e, i) => port.gunJammed(e.a[i], port.at(e.tick[i])),
	BeltLow: (port, e, i) => port.beltLow(e.a[i], port.at(e.tick[i])),
	BeltEmpty: (port, e, i) => port.beltEmpty(e.a[i], port.at(e.tick[i])),
};

export function dispatchAudioEvents(
	port: AudioPort,
	events: EventBuffer,
): void {
	for (let n = 0; n < events.count; n++) {
		const i = eventSlot(events, n);
		AUDIO_T0_FEEDBACK[EVENT_KINDS[events.kind[i]]]?.(port, events, i);
	}
}
