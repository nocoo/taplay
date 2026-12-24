export type Vec3 = readonly [number, number, number];

export type LegState = "approach" | "setup" | "run" | "break";

export interface PatternLeg {
	readonly state: LegState;
	readonly to: Vec3;
	readonly jitter: Vec3;
	readonly vel: Vec3;
}

export interface AttackPattern {
	readonly id: string;
	readonly weight: number;
	readonly spawn: Vec3;
	readonly spawnJitter: Vec3;
	readonly spawnVel: Vec3;
	readonly legs: readonly PatternLeg[];
}

export const A1_TAIL_CHASE: AttackPattern = {
	id: "A1",
	weight: 0.6,
	spawn: [60, 10, 1150],
	spawnJitter: [40, 40, 50],
	spawnVel: [0, 0, -70],
	legs: [
		{
			state: "approach",
			to: [24, 10, 620],
			jitter: [24, 24, 25],
			vel: [0, 0, -70],
		},
		{ state: "setup", to: [6, 4, 420], jitter: [8, 10, 15], vel: [0, 0, -65] },
		{ state: "run", to: [0, 0, 110], jitter: [5, 5, 10], vel: [0, 0, -65] },
		{
			state: "break",
			to: [220, -200, -120],
			jitter: [60, 50, 40],
			vel: [45, -60, -90],
		},
	],
};

export const A5_CROSSING: AttackPattern = {
	id: "A5",
	weight: 0.4,
	spawn: [640, 50, 620],
	spawnJitter: [60, 45, 50],
	spawnVel: [-65, 0, -35],
	legs: [
		{
			state: "approach",
			to: [400, 35, 440],
			jitter: [30, 30, 30],
			vel: [-70, 0, -20],
		},
		{
			state: "setup",
			to: [290, 30, 370],
			jitter: [18, 22, 20],
			vel: [-72, 0, -14],
		},
		{
			state: "run",
			to: [-290, 30, 320],
			jitter: [18, 22, 20],
			vel: [-72, 0, -14],
		},
		{
			state: "break",
			to: [-580, -50, 220],
			jitter: [50, 35, 40],
			vel: [-95, -25, -55],
		},
	],
};

export const PATTERNS: readonly AttackPattern[] = [A1_TAIL_CHASE, A5_CROSSING];
