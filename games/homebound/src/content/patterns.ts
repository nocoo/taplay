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
	weight: 0.55,
	spawn: [70, 10, 1300],
	spawnJitter: [50, 50, 100],
	spawnVel: [0, 0, -85],
	legs: [
		{
			state: "approach",
			to: [30, 10, 700],
			jitter: [30, 30, 30],
			vel: [0, 0, -85],
		},
		{ state: "setup", to: [8, 5, 480], jitter: [8, 12, 20], vel: [0, 0, -85] },
		{ state: "run", to: [0, 0, 130], jitter: [6, 6, 15], vel: [0, 0, -85] },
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
	weight: 0.45,
	spawn: [800, 60, 850],
	spawnJitter: [80, 60, 80],
	spawnVel: [-70, 0, -40],
	legs: [
		{
			state: "approach",
			to: [480, 40, 620],
			jitter: [40, 40, 40],
			vel: [-100, 0, -25],
		},
		{
			state: "setup",
			to: [340, 40, 540],
			jitter: [20, 30, 30],
			vel: [-110, 0, -20],
		},
		{
			state: "run",
			to: [-340, 40, 460],
			jitter: [20, 30, 30],
			vel: [-110, 0, -20],
		},
		{
			state: "break",
			to: [-650, -60, 300],
			jitter: [60, 40, 50],
			vel: [-110, -30, -60],
		},
	],
};

export const PATTERNS: readonly AttackPattern[] = [A1_TAIL_CHASE, A5_CROSSING];
