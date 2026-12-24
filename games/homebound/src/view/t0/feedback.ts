import { GUN } from "../../content/tunables";
import {
	EVENT_KINDS,
	type EventBuffer,
	type EventKindName,
	eventSlot,
	unpackClock,
	unpackCount,
	unpackElevation,
	unpackIntent,
	unpackSpeaker,
} from "../../sim/events";
import {
	addSpark,
	ENEMY_FLASH_MS,
	formatCalloutText,
	KICK_RAD,
	pushCallout,
	RECOIL_CAP_MIL,
	type ViewFx,
} from "./fx";

export type ViewHandler = (fx: ViewFx, e: EventBuffer, i: number) => void;

export const VIEW_T0_FEEDBACK: Readonly<
	Record<EventKindName, ViewHandler | null>
> = {
	ShotFired: (fx, e, i) => {
		fx.flash[e.a[i]] = 1;
		fx.recoilMil = Math.min(fx.recoilMil + GUN.recoilMil, RECOIL_CAP_MIL);
	},
	BulletHit: (fx, e, i) => addSpark(fx, e.x[i], e.y[i], e.z[i], 1),
	FighterDamaged: (fx, e, i) => addSpark(fx, e.x[i], e.y[i], e.z[i], 2),
	FighterDestroyed: (fx, e, i) => addSpark(fx, e.x[i], e.y[i], e.z[i], 4),
	FighterAborted: null,
	GunHeatStage: (fx, e, i) => {
		fx.barrelStage[e.a[i]] = e.b[i];
	},
	TraverseLimit: (fx, e, i) => {
		const kick = -e.b[i] * KICK_RAD;
		if (e.a[i] === 0) fx.kickAz += kick;
		else fx.kickEl += kick;
	},
	PhaseChanged: null,
	EnemyFiring: (fx, e, i) => {
		const slot = e.a[i];
		if (slot >= 0 && slot < fx.enemyFlashUntil.length) {
			fx.enemyFlashUntil[slot] = fx.now + ENEMY_FLASH_MS;
		}
	},
	NearMiss: null,
	TailHit: (fx) => {
		fx.shakePx = Math.max(fx.shakePx, 2);
	},
	GunnerWounded: (fx) => {
		fx.woundFlash = 0.85;
		fx.shakePx = Math.max(fx.shakePx, 4);
	},
	Callout: (fx, e, i) => {
		const a = e.a[i];
		const b = e.b[i];
		pushCallout(
			fx,
			formatCalloutText(
				unpackSpeaker(a),
				unpackIntent(a),
				unpackClock(b),
				unpackElevation(b),
				unpackCount(b),
			),
		);
	},
	GunJammed: (fx, e, i) => {
		fx.jamAlertUntil[e.a[i]] = fx.now + 900;
	},
	BeltLow: (fx, e, i) => {
		fx.beltAlertUntil[e.a[i]] = fx.now + 700;
	},
	BeltEmpty: (fx, e, i) => {
		fx.beltAlertUntil[e.a[i]] = fx.now + 900;
	},
};

export function dispatchViewEvents(fx: ViewFx, events: EventBuffer): void {
	for (let n = 0; n < events.count; n++) {
		const i = eventSlot(events, n);
		VIEW_T0_FEEDBACK[EVENT_KINDS[events.kind[i]]]?.(fx, events, i);
	}
}
