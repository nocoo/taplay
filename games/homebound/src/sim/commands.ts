export const AIM_UNIT = 1e-6;

export const CMD = {
	fire: 1 << 0,
	lookDown: 1 << 1,
	chargeLeft: 1 << 2,
	chargeRight: 1 << 3,
	actionR: 1 << 4,
} as const;

export interface Command {
	aimDx: number;
	aimDy: number;
	fire: boolean;
	lookDown: boolean;
	chargeLeft: boolean;
	chargeRight: boolean;
	actionR: boolean;
}

export function createCommand(): Command {
	return {
		aimDx: 0,
		aimDy: 0,
		fire: false,
		lookDown: false,
		chargeLeft: false,
		chargeRight: false,
		actionR: false,
	};
}

export function packButtons(cmd: Command): number {
	return (
		(cmd.fire ? CMD.fire : 0) |
		(cmd.lookDown ? CMD.lookDown : 0) |
		(cmd.chargeLeft ? CMD.chargeLeft : 0) |
		(cmd.chargeRight ? CMD.chargeRight : 0) |
		(cmd.actionR ? CMD.actionR : 0)
	);
}

export function unpackButtons(bits: number, out: Command): void {
	out.fire = (bits & CMD.fire) !== 0;
	out.lookDown = (bits & CMD.lookDown) !== 0;
	out.chargeLeft = (bits & CMD.chargeLeft) !== 0;
	out.chargeRight = (bits & CMD.chargeRight) !== 0;
	out.actionR = (bits & CMD.actionR) !== 0;
}
