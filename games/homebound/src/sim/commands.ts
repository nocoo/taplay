export const AIM_UNIT = 1e-6;

export interface Command {
	aimDx: number;
	aimDy: number;
	fire: boolean;
}

export function createCommand(): Command {
	return { aimDx: 0, aimDy: 0, fire: false };
}
