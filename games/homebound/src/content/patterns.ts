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
	readonly canReattack: boolean;
	readonly canAbort: boolean;
	readonly threatCost: number;
	readonly spawn: Vec3;
	readonly spawnJitter: Vec3;
	readonly spawnVel: Vec3;
	readonly legs: readonly PatternLeg[];
}

export const PATTERN = {
	a1: 0,
	a5: 1,
	a2: 2,
	a3: 3,
	a4: 4,
	a6: 5,
} as const;

export const A1_TAIL_CHASE: AttackPattern = {
	id: "A1",
	weight: 0.6,
	canReattack: true,
	canAbort: true,
	threatCost: 1,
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
	canReattack: true,
	canAbort: true,
	threatCost: 0.8,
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

export const A2_HIGH_DIVE: AttackPattern = {
	id: "A2",
	weight: 0,
	canReattack: true,
	canAbort: true,
	threatCost: 1,
	spawn: [75, 480, 680],
	spawnJitter: [40, 35, 40],
	spawnVel: [-12, -52, -74],
	legs: [
		{
			state: "approach",
			to: [40, 310, 500],
			jitter: [24, 24, 25],
			vel: [-10, -58, -74],
		},
		{
			state: "setup",
			to: [16, 175, 390],
			jitter: [10, 12, 15],
			vel: [-6, -56, -72],
		},
		{
			state: "run",
			to: [0, 22, 140],
			jitter: [6, 8, 10],
			vel: [-4, -44, -72],
		},
		{
			state: "break",
			to: [210, -180, -90],
			jitter: [60, 50, 40],
			vel: [60, -55, -85],
		},
	],
};

export const A3_LOW_CLIMB: AttackPattern = {
	id: "A3",
	weight: 0,
	canReattack: true,
	canAbort: true,
	threatCost: 1,
	spawn: [65, -420, 680],
	spawnJitter: [40, 35, 40],
	spawnVel: [-10, 44, -68],
	legs: [
		{
			state: "approach",
			to: [35, -240, 500],
			jitter: [24, 20, 25],
			vel: [-8, 48, -68],
		},
		{
			state: "setup",
			to: [14, -140, 395],
			jitter: [10, 10, 15],
			vel: [-5, 45, -66],
		},
		{
			state: "run",
			to: [0, -16, 145],
			jitter: [6, 8, 10],
			vel: [-3, 34, -66],
		},
		{
			state: "break",
			to: [200, -190, -80],
			jitter: [60, 50, 40],
			vel: [60, -55, -85],
		},
	],
};

export const A4_HEAD_ON_EXIT: AttackPattern = {
	id: "A4",
	weight: 0,
	canReattack: false,
	canAbort: false,
	threatCost: 0.5,
	spawn: [30, 58, 70],
	spawnJitter: [25, 16, 15],
	spawnVel: [18, 12, 115],
	legs: [
		{
			state: "approach",
			to: [75, 85, 250],
			jitter: [25, 20, 20],
			vel: [22, 14, 115],
		},
		{
			state: "run",
			to: [165, 130, 560],
			jitter: [35, 30, 30],
			vel: [28, 16, 115],
		},
		{
			state: "break",
			to: [340, 220, 1050],
			jitter: [50, 40, 50],
			vel: [45, 20, 125],
		},
	],
};

export const A6_FEINT: AttackPattern = {
	id: "A6",
	weight: 0,
	canReattack: false,
	canAbort: false,
	threatCost: 0.4,
	spawn: [70, 30, 1150],
	spawnJitter: [40, 30, 40],
	spawnVel: [-10, -4, -72],
	legs: [
		{
			state: "approach",
			to: [32, 22, 760],
			jitter: [20, 20, 25],
			vel: [-8, -2, -70],
		},
		{
			state: "setup",
			to: [18, 25, 595],
			jitter: [14, 14, 15],
			vel: [10, 22, -45],
		},
		{
			state: "break",
			to: [240, 260, 420],
			jitter: [50, 40, 40],
			vel: [70, 55, -20],
		},
	],
};

export const PATTERNS: readonly AttackPattern[] = [
	A1_TAIL_CHASE,
	A5_CROSSING,
	A2_HIGH_DIVE,
	A3_LOW_CLIMB,
	A4_HEAD_ON_EXIT,
	A6_FEINT,
];
